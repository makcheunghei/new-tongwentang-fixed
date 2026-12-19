import { convertNode } from '../convert';
import { getAutomaticTarget } from '../services';
import type { CtState } from '../state';
import type { MutationBatch } from './queue-policy';

export type ExhaustMutations = (s: CtState, m: MutationBatch) => void;
export const exhaustMutations: ExhaustMutations = (state, mutations) => {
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
      return convertNode(state, target, mutations);
    })
    .catch(console.error);
};
