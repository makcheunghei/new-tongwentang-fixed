import { dispatchBgAction } from '../../service/runtime/background';
import { targetLanguage } from '../convert/update-lang-attr';
import type { CtState } from '../state';
import { observeRoot, pruneObservedRoots } from '../state';
import { exhaustMutations } from './exhaust-mutations';
import { isPageMutation, type ConversionMemory } from './note-reversions';
import { enqueueMutations, finishConversion, takeBatch, type QueueAction } from './queue-policy';
import { findOpenShadowRoots } from './shadow-roots';

const MIN_BATCH_INTERVAL_MS = 100;
const MAX_MUTATIONS_PER_FLUSH = 2_500;

const createScheduler = (state: CtState) => {
  let timer: number | undefined;
  let nextBatchAt = 0;
  let inFlight = false;

  const pause = () => {
    if (timer != null) window.clearTimeout(timer);
    timer = undefined;
    nextBatchAt = 0;
    state.mutations.clear();
    state.pendingFullRescan = true;
    state.langTarget = undefined;
  };

  const schedule = () => {
    if (inFlight || timer != null || (!state.pendingFullRescan && !state.mutations.size)) return;
    if (document.hidden) return pause();
    // Start on the next task after idle. During a stream, new mutations join
    // the pending batch without pushing its deadline further into the future.
    timer = window.setTimeout(flush, Math.max(0, nextBatchAt - performance.now()));
  };

  const flush = async () => {
    timer = undefined;
    if (document.hidden) return pause();
    if (state.isUpdating) {
      state.missedDuringUpdate = true;
      return;
    }
    const fullScan = state.pendingFullRescan;
    state.pendingFullRescan = false;
    const batch = takeBatch(state, MAX_MUTATIONS_PER_FLUSH);
    if (!fullScan && !batch.size) return;

    // Serialize the target lookup too, including when a slow reply outlasts
    // the batch interval. New edits accumulate in the next bounded queue.
    inFlight = true;
    nextBatchAt = performance.now() + MIN_BATCH_INTERVAL_MS;
    try {
      await exhaustMutations(state, fullScan ? 'document' : batch);
    } finally {
      inFlight = false;
      schedule();
    }
  };

  return { schedule, pause };
};

const queueMutations = (state: CtState, mutations: MutationRecord[]): QueueAction => {
  const seen = new Set<ConversionMemory>();
  const now = Date.now();
  let removed = false;
  mutations = mutations.filter(mutation => {
    if (mutation.type === 'childList') {
      if (!removed && state.observedRoots.size > 1) {
        mutation.removedNodes.forEach(node => {
          if (node instanceof Element) removed = true;
        });
      }
      return mutation.addedNodes.length > 0;
    }
    if (mutation.attributeName === 'lang') {
      // An external language change invalidates the next conversion, but does
      // not schedule a text conversion on its own.
      if (state.langTarget && (mutation.target as Element).getAttribute('lang') !== targetLanguage(state.langTarget)) {
        state.langTarget = undefined;
      }
      return false;
    }
    return isPageMutation(state, mutation, seen, now);
  });
  if (removed) pruneObservedRoots(state);
  if (mutations.length === 0) return 'none';
  return enqueueMutations(state, mutations, {
    hidden: document.hidden,
    updating: state.isUpdating,
  });
};

const observeKnownRoots = (state: CtState) => {
  const observer = state.mutationObserver;
  if (!observer) return;

  for (const root of state.observedRoots) {
    if (root === document || root.isConnected) {
      observer.observe(root, state.mutationOpt);
    } else {
      state.observedRoots.delete(root);
    }
  }
};

const mountVisibilityListener = (state: CtState, scheduler: ReturnType<typeof createScheduler>) => {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      scheduler.pause();
      state.mutationObserver?.disconnect();
      return;
    }

    observeKnownRoots(state);
    if (state.pendingFullRescan) {
      state.langTarget = undefined;
      scheduler.schedule();
    }
  });
};

export const mountMutationObserver = async (state: CtState): Promise<void> => {
  const isSpa = await dispatchBgAction({ type: 'SpaMode', payload: undefined });
  if (!isSpa) return;

  const scheduler = createScheduler(state);
  state.requestFullRescan = () => {
    state.pendingFullRescan = true;
    state.mutations.clear();
    scheduler.schedule();
  };
  state.afterDomUpdate = () => {
    if (finishConversion(state) !== 'none') scheduler.schedule();
  };
  state.mutationObserver = new MutationObserver(mutations => {
    if (queueMutations(state, mutations) !== 'none') scheduler.schedule();
  });
  observeRoot(state, document);
  findOpenShadowRoots(document).forEach(root => observeRoot(state, root));
  mountVisibilityListener(state, scheduler);
};
