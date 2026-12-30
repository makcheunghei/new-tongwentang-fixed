import { LangType } from 'tongwen-core/dictionaries';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { BgReqAction } from '../../service/runtime/background';
import { getDefaultPref } from '../../preference/default';
import { bgGetPref } from '../state/storage';
import { mountRuntimeListener } from './mount-runtime-listener';

type Listener = (action: BgReqAction, sender: object) => Promise<unknown>;
const { addListener, getConverter, char, phrase } = vi.hoisted(() => {
  const char = vi.fn((_target: LangType, text: string) => text);
  const phrase = vi.fn((_target: LangType, text: string) => (text.startsWith('刪除') ? '' : text + '!'));
  return {
    addListener: vi.fn<(listener: Listener) => void>(),
    getConverter: vi.fn(async () => ({ char, phrase })),
    char,
    phrase,
  };
});

vi.mock('../../service/browser', () => ({ browser: { runtime: { onMessage: { addListener } } } }));
vi.mock('../converter', () => ({ getConverter }));
vi.mock('../state/storage', () => ({ bgGetPref: vi.fn() }));
vi.mock('../state/update-preference', () => ({ updatePreference: vi.fn() }));
vi.mock('../logger', () => ({ bgLog: vi.fn() }));
vi.mock('../clipboard', () => ({ convertClipboard: vi.fn() }));

let listener: Listener;
beforeEach(() => {
  vi.clearAllMocks();
  mountRuntimeListener();
  listener = addListener.mock.calls[0][0];
});

describe('background conversion messages', () => {
  it('reuses results within one batch, including empty results, and preserves the original order', async () => {
    const target = LangType.s2t;
    const first = '第一段文字會在頁面重複出現';
    const remove = '刪除這段文字並傳回空字串';
    const texts = [first, remove, '短詞', first, remove];
    const message = { type: 'NodesText', payload: { target, texts } } as const;
    const expected = [first + '!', '', '短詞!', first + '!', ''];
    await expect(listener(message, {})).resolves.toEqual(expected);
    expect(getConverter).toHaveBeenCalledWith(target);
    expect(phrase).toHaveBeenCalledTimes(3);
    await expect(listener(message, {})).resolves.toEqual(expected);
    expect(phrase).toHaveBeenCalledTimes(6);
    expect(texts[0]).toBe(first);
  });

  it('uses the current opt-in for automatic pages and never for manual actions', async () => {
    const pref = getDefaultPref();
    vi.mocked(bgGetPref).mockResolvedValue(pref);
    const target = LangType.s2t;
    const payload = { target, texts: ['固件与软件'] };
    const auto = { type: 'NodesText', payload: { ...payload, mode: 'automatic' } } as const;
    await listener(auto, {});
    pref.general.autoVocabulary = true;
    await listener(auto, {});
    pref.general.autoVocabulary = false;
    await listener(auto, {});
    await listener({ type: 'NodesText', payload: { ...payload, mode: 'phrase' } }, {});
    expect(getConverter.mock.calls).toEqual([[target, 'preserve'], [target], [target, 'preserve'], [target]]);
  });

  it('passes direction and mode independently for concurrent single and batch actions', async () => {
    const text = '請檢查滑鼠與記憶體的設定值';
    const target = LangType.t2s;
    const requests = [
      listener({ type: 'Convert', payload: { target, text } }, {}),
      listener({ type: 'Convert', payload: { target, text, mode: 'char' } }, {}),
      listener({ type: 'NodesText', payload: { target, texts: [text, text], mode: 'char' } }, {}),
      listener({ type: 'NodesText', payload: { target: LangType.s2t, texts: [] } }, {}),
    ];
    await expect(Promise.all(requests)).resolves.toEqual([text + '!', text, [text, text], []]);
    expect(phrase).toHaveBeenCalledExactlyOnceWith(target, text);
    expect(char).toHaveBeenCalledTimes(2);
    expect(char).toHaveBeenCalledWith(target, text);
  });
});
