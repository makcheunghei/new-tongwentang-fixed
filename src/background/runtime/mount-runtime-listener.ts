import { browser } from '../../service/browser';
import type { BgReqAction } from '../../service/runtime/background';
import { handleBgReqAction } from '../../service/runtime/background';
import { isBackgroundMessage } from '../../service/runtime/message-target';
import { convertClipboard } from '../clipboard';
import { getConverter } from '../converter';
import { bgLog } from '../logger';
import { bgGetPref } from '../state/storage';
import { updatePreference } from '../state/update-preference';
import { getTargetByFilter } from './handle-get-filter-target';
import { getTarget } from './handle-get-target';

// The map only references strings already needed by this request. Don't keep
// page or editable text in the background after returning the response.
const convertTexts = (texts: string[], convert: (text: string) => string): string[] => {
  if (texts.length < 2) return texts.map(convert);
  const results = new Map<string, string>();
  return texts.map(text => {
    // For short labels the direct dictionary lookup is cheaper than hashing.
    if (typeof text !== 'string' || text.length < 12) return convert(text);
    const cached = results.get(text);
    if (cached !== undefined) return cached;
    const result = convert(text);
    if (results.size < 2048) results.set(text, result);
    return result;
  });
};

/**
 * background message handler
 */
export function mountRuntimeListener() {
  browser.runtime.onMessage.addListener((message: unknown, sender: browser.Runtime.MessageSender) => {
    if (!isBackgroundMessage(message)) return undefined;

    const action = message as BgReqAction;
    bgLog('[BG_RECEIVE_REQ] req:', action, 'sender:', sender);

    if (action.type === 'NodesText' || action.type === 'Convert') {
      const { target, mode } = action.payload;
      const ready =
        mode === 'automatic'
          ? bgGetPref().then(pref =>
              pref.general.autoVocabulary === true ? getConverter(target) : getConverter(target, 'preserve'),
            )
          : getConverter(target);
      return ready.then(converter => {
        const method = mode === 'char' ? converter.char : converter.phrase;
        return action.type === 'NodesText'
          ? handleBgReqAction(
              action,
              convertTexts(action.payload.texts, text => method(target, text)),
            )
          : handleBgReqAction(action, method(target, action.payload.text));
      });
    }

    return bgGetPref().then(pref => {
      switch (action.type) {
        case 'UpdatePreference':
          return handleBgReqAction(action, updatePreference(action.payload));
        case 'FilterTarget':
          return handleBgReqAction(action, getTargetByFilter(pref, sender.url ?? ''));
        case 'GetTarget':
          return handleBgReqAction(action, getTarget(pref, sender, action.payload.zhType));
        case 'ConvertClipboard':
          return handleBgReqAction(action, convertClipboard(action.payload));
        case 'SpaMode':
          return handleBgReqAction(action, pref.general.spaMode);
        case 'Log':
          bgLog(...action.payload);
          return handleBgReqAction(action, undefined);
      }
    });
  });
}
