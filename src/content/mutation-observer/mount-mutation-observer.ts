import { dispatchBgAction } from '../../service/runtime/background';
import { rescanDocument } from '../convert/rescan-document';
import { targetLanguage } from '../convert/update-lang-attr';
import type { CtState } from '../state';
import { observeRoot, pruneObservedRoots } from '../state';
import { exhaustMutations } from './exhaust-mutations';
import { isPageMutation, type ConversionMemory } from './note-reversions';
import { enqueueMutations, finishConversion, takeBatch, type QueueAction } from './queue-policy';
import { findOpenShadowRoots } from './shadow-roots';

const DEBOUNCE_MS = 500;
const MAX_WAIT_MS = 2_000;
const MAX_MUTATIONS_PER_FLUSH = 2_500;

const clearScheduledFlush = (state: CtState) => {
  if (state.timeoutId != null) {
    clearTimeout(state.timeoutId);
    state.timeoutId = undefined;
  }
};

const clearQueue = (state: CtState) => {
  state.mutations.clear();
  state.firstMutationAt = undefined;
  clearScheduledFlush(state);
};

const runQueueAction = (state: CtState, action: QueueAction) => {
  if (action === 'none') return;

  if (document.hidden || action === 'rescan') {
    clearQueue(state);
    state.pendingFullRescan = document.hidden;
    if (!document.hidden) rescanDocument(state);
    return;
  }

  scheduleFlush(state);
};

const flushMutations = (state: CtState) => {
  clearScheduledFlush(state);

  if (state.isUpdating) {
    state.missedDuringUpdate = true;
    return;
  }

  if (document.hidden) {
    state.pendingFullRescan = true;
    clearQueue(state);
    return;
  }

  const mutations = takeBatch(state, MAX_MUTATIONS_PER_FLUSH);
  if (state.mutations.size === 0) state.firstMutationAt = undefined;
  if (mutations.size > 0) exhaustMutations(state, mutations);
  if (state.mutations.size > 0) scheduleFlush(state);
};

const scheduleFlush = (state: CtState) => {
  const now = Date.now();
  state.firstMutationAt ??= now;
  const remainingMaxWait = Math.max(0, MAX_WAIT_MS - (now - state.firstMutationAt));
  const delay = Math.min(DEBOUNCE_MS, remainingMaxWait);

  clearScheduledFlush(state);
  state.timeoutId = window.setTimeout(() => flushMutations(state), delay);
};

const queueMutations = (state: CtState, mutations: MutationRecord[]) => {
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
  if (mutations.length === 0) return;
  const action = enqueueMutations(state, mutations, {
    hidden: document.hidden,
    updating: state.isUpdating,
  });
  runQueueAction(state, action);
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

const mountVisibilityListener = (state: CtState) => {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      state.pendingFullRescan = true;
      state.langTarget = undefined;
      clearQueue(state);
      state.mutationObserver?.disconnect();
      return;
    }

    observeKnownRoots(state);
    if (state.pendingFullRescan) {
      state.langTarget = undefined;
      state.pendingFullRescan = false;
      rescanDocument(state);
    }
  });
};

export const mountMutationObserver = async (state: CtState): Promise<void> => {
  const isSpa = await dispatchBgAction({ type: 'SpaMode', payload: undefined });
  if (!isSpa) return;

  state.afterDomUpdate = () => runQueueAction(state, finishConversion(state));
  state.mutationObserver = new MutationObserver(mutations => queueMutations(state, mutations));
  observeRoot(state, document);
  findOpenShadowRoots(document).forEach(root => observeRoot(state, root));
  mountVisibilityListener(state);
};
