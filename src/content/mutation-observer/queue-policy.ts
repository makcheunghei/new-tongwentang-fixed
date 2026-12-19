import { parseMutation } from './parse-mutation';

export const MAX_QUEUED_MUTATIONS = 5000;

// Keep the live node, never the MutationRecord (which may retain a removed subtree).
// A newly inserted subtree also covers any later changes to its own attributes.
export type MutationBatch = Map<Node, 'subtree' | Set<string>>;

export interface MutationQueue {
  mutations: MutationBatch;
  pendingFullRescan: boolean;
  missedDuringUpdate: boolean;
}

export type QueueAction = 'none' | 'flush' | 'rescan';

const parentOf = (node: Node): Node | null =>
  node instanceof ShadowRoot && node.mode === 'open' ? node.host : node.parentNode;

const coveredByAncestor = (batch: MutationBatch, node: Node): boolean => {
  for (let parent = parentOf(node); parent; parent = parentOf(parent)) {
    if (batch.get(parent) === 'subtree') return true;
  }
  return false;
};

export const removeCoveredNodes = (batch: MutationBatch): void => {
  if (batch.size < 2) return;
  for (const node of batch.keys()) {
    if (coveredByAncestor(batch, node)) batch.delete(node);
  }
};

export const enqueueMutations = (
  queue: MutationQueue,
  incoming: readonly MutationRecord[],
  options: { hidden: boolean; updating: boolean },
): QueueAction => {
  if (options.hidden || queue.pendingFullRescan) {
    queue.mutations.clear();
    queue.pendingFullRescan = true;
    return options.hidden || options.updating ? 'none' : 'rescan';
  }

  let changed = false;
  for (const mutation of incoming) {
    for (const node of parseMutation(mutation)) {
      if (node.nodeType !== Node.ELEMENT_NODE && node.nodeType !== Node.TEXT_NODE) continue;
      if (mutation.type === 'attributes' && mutation.attributeName) {
        const attrs = queue.mutations.get(node) ?? new Set<string>();
        if (attrs !== 'subtree') attrs.add(mutation.attributeName);
        queue.mutations.set(node, attrs);
      } else {
        queue.mutations.set(node, 'subtree');
      }
      changed = true;
      if (queue.mutations.size > MAX_QUEUED_MUTATIONS) {
        if (coveredByAncestor(queue.mutations, node)) {
          queue.mutations.delete(node);
          continue;
        }
        removeCoveredNodes(queue.mutations);
        if (queue.mutations.size <= MAX_QUEUED_MUTATIONS) continue;
        queue.mutations.clear();
        queue.pendingFullRescan = true;
        return options.updating ? 'none' : 'rescan';
      }
    }
  }

  if (!changed) return 'none';
  if (!options.updating) return 'flush';
  queue.missedDuringUpdate = true;
  return 'none';
};

export const finishConversion = (queue: MutationQueue): QueueAction => {
  const missed = queue.missedDuringUpdate;
  queue.missedDuringUpdate = false;
  if (queue.pendingFullRescan) return 'rescan';
  return missed && queue.mutations.size > 0 ? 'flush' : 'none';
};

export const takeBatch = (queue: MutationQueue, limit: number): MutationBatch => {
  // Don't split a subtree and its descendants across two background requests.
  if (queue.mutations.size > limit) removeCoveredNodes(queue.mutations);
  if (queue.mutations.size <= limit) {
    const batch = queue.mutations;
    queue.mutations = new Map();
    return batch;
  }
  const batch: MutationBatch = new Map();
  for (const [node, change] of queue.mutations) {
    batch.set(node, change);
    queue.mutations.delete(node);
    if (batch.size === limit) break;
  }
  return batch;
};
