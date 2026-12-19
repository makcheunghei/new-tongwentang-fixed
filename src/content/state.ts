import type { LangType } from 'tongwen-core/dictionaries';
import { TARGET_NODE_ATTRIBUTES } from 'tongwen-core/walker';
import type { ConversionMemory } from './mutation-observer/note-reversions';
import type { MutationQueue } from './mutation-observer/queue-policy';
import { getStorage } from '../service/storage/storage';
import type { ZhType } from '../service/tabs/tabs.constant';
import { getDetectLanguage } from './services';

export interface CtState extends MutationQueue {
  zhType: ZhType;
  detectedZhType: ZhType;
  updateLangAttr: boolean;
  langTarget?: LangType;
  debugMode: boolean;
  timeoutId: number | undefined;
  firstMutationAt: number | undefined;
  mutationOpt: MutationObserverInit;
  mutationObserver?: MutationObserver;
  observedRoots: Set<Node>;
  isUpdating: boolean;
  converting: Promise<void>;
  conversionSlots: WeakMap<Node, Map<string, ConversionMemory>>;
  afterDomUpdate?: () => void;
}

export const pruneObservedRoots = (state: CtState): void => {
  let changed = false;

  for (const root of state.observedRoots) {
    if (root !== document && !root.isConnected) {
      state.observedRoots.delete(root);
      changed = true;
    }
  }

  if (changed && state.mutationObserver) {
    state.mutationObserver.disconnect();
    state.observedRoots.forEach(root => state.mutationObserver?.observe(root, state.mutationOpt));
  }
};

export const observeRoot = (state: CtState, root: Node): void => {
  if (!state.mutationObserver || state.observedRoots.has(root)) return;
  state.observedRoots.add(root);
  state.mutationObserver.observe(root, state.mutationOpt);
};

export async function createCtState(): Promise<CtState> {
  const [zhType, { general }] = await Promise.all([getDetectLanguage(), getStorage('general')]);
  const { updateLangAttr, debugMode } = general;
  return {
    zhType,
    detectedZhType: zhType,
    updateLangAttr,
    debugMode,
    timeoutId: undefined,
    firstMutationAt: undefined,
    mutationOpt: {
      childList: true,
      attributes: true,
      characterData: true,
      subtree: true,
      attributeFilter: updateLangAttr ? [...TARGET_NODE_ATTRIBUTES, 'lang'] : [...TARGET_NODE_ATTRIBUTES],
    },
    observedRoots: new Set<Node>(),
    mutations: new Map(),
    pendingFullRescan: false,
    missedDuringUpdate: false,
    isUpdating: false,
    converting: Promise.resolve(undefined),
    conversionSlots: new WeakMap(),
  };
}
