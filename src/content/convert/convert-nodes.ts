import { LangType } from 'tongwen-core/dictionaries';
import type { ParsedResult } from 'tongwen-core/walker';
import { dispatchBgAction } from '../../service/runtime/background';
import { ZhType } from '../../service/tabs/tabs.constant';
import { isNodeSkipped } from '../mutation-observer/contest';
import { rememberConversion } from '../mutation-observer/note-reversions';
import type { MutationBatch } from '../mutation-observer/queue-policy';
import type { CtState } from '../state';
import { collectNodes } from './collect-nodes';
import { updateLangAttr } from './update-lang-attr';
import { updateNodes } from './update-nodes';

type SConvertNode = (
  state: CtState,
  target: LangType,
  nodes: Node[] | MutationBatch,
  mode?: 'automatic' | 'phrase',
) => Promise<void>;

const slotOf = (parsed: ParsedResult): string => (parsed.type === 'TEXT' ? 'TEXT' : parsed.attr);

export const convertNode: SConvertNode = async (state, target, nodes, mode = 'automatic') => {
  return (state.converting = state.converting
    .catch(() => undefined)
    .then(async () => {
      const now = Date.now();
      const parsedNodes = collectNodes(state, nodes).filter(
        parsed => !isNodeSkipped(state.conversionSlots.get(parsed.node)?.get(slotOf(parsed))?.contest, now),
      );

      if (parsedNodes.length === 0) return;

      state.isUpdating = true;
      try {
        // Share work only within this request. The next request may use a new
        // dictionary, even for the same target and source string.
        const indices = new Map<string, number>();
        for (const { text } of parsedNodes) {
          if (!indices.has(text)) indices.set(text, indices.size);
        }
        const texts = await dispatchBgAction({
          type: 'NodesText',
          payload: { target, mode, texts: [...indices.keys()] },
        });
        updateNodes(parsedNodes, texts, indices, (parsed, converted) => {
          rememberConversion(state, parsed.node, slotOf(parsed), parsed.text, converted);
        });
        if (state.updateLangAttr && (!state.mutationObserver || state.langTarget !== target)) {
          document.querySelectorAll<HTMLElement>('[lang|="zh"]').forEach(element => {
            updateLangAttr(element, target);
          });
          state.langTarget = target;
        }

        switch (target) {
          case LangType.s2t:
            state.zhType = ZhType.hant;
            break;
          case LangType.t2s:
            state.zhType = ZhType.hans;
            break;
          default:
            state.zhType = ZhType.und;
        }
      } finally {
        state.isUpdating = false;
        state.afterDomUpdate?.();
      }
    }));
};
