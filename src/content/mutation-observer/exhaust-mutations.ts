import { convertNode } from '../convert';
import { getAutomaticTarget } from '../services';
import type { CtState } from '../state';
import type { MutationBatch } from './queue-policy';

export const exhaustMutations = (state: CtState, batch: MutationBatch | 'document'): Promise<void> =>
  getAutomaticTarget(state)
    .then(target => {
      if (document.hidden) {
        state.pendingFullRescan = true;
        return;
      }
      if (target == null) {
        state.langTarget = undefined;
        return;
      }
      // A settle timer or overflow during the lookup can reuse this reply.
      // A full pass will read the current DOM, including the queued changes.
      if (batch === 'document' || state.pendingFullRescan) {
        state.pendingFullRescan = false;
        state.mutations.clear();
        return convertNode(state, target, [document]);
      }
      return convertNode(state, target, batch);
    })
    .catch(console.error);
