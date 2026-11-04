import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createConverterMap } from 'tongwen-core';
import { LangType } from 'tongwen-core/dictionaries';
import s2tChar from '../../../node_modules/tongwen-dict/dist/s2t-char.min.json';
import s2tPhrase from '../../../node_modules/tongwen-dict/dist/s2t-phrase.min.json';
import t2sChar from '../../../node_modules/tongwen-dict/dist/t2s-char.min.json';
import t2sPhrase from '../../../node_modules/tongwen-dict/dist/t2s-phrase.min.json';
import { mountRuntimeListener } from '../../background/runtime/mount-runtime-listener';
import { getDefaultPref } from '../../preference/default';
import type { browser } from '../../service/browser';
import { dispatchBgAction, type BgReqAction } from '../../service/runtime/background';
import { handleTextarea } from './handle-textarea';

type MessageListener = (message: unknown, sender: browser.Runtime.MessageSender) => Promise<unknown> | undefined;
const { addListener, sendMessage } = vi.hoisted(() => ({
  addListener: vi.fn<(listener: MessageListener) => void>(),
  sendMessage: vi.fn<(message: BgReqAction) => Promise<unknown>>(),
}));
const converter = createConverterMap({
  s2t: [s2tChar, s2tPhrase],
  t2s: [t2sChar, t2sPhrase],
});

vi.mock('../../service/browser', () => ({
  browser: { runtime: { onMessage: { addListener }, sendMessage } },
}));
vi.mock('../../background/converter', () => ({ getConverter: async () => converter }));
vi.mock('../../background/state/storage', () => ({ bgGetPref: async () => getDefaultPref() }));
vi.mock('../../background/state/update-preference', () => ({ updatePreference: vi.fn() }));
vi.mock('../../background/logger', () => ({ bgLog: vi.fn() }));
vi.mock('../../background/clipboard', () => ({ convertClipboard: vi.fn() }));

beforeEach(() => {
  document.body.innerHTML = '';
  window.getSelection()?.removeAllRanges();
  addListener.mockClear();
  sendMessage.mockReset();
  mountRuntimeListener();
  const listener = addListener.mock.calls[0][0];
  sendMessage.mockImplementation(async message => listener(message, {}));
});

describe('editable text conversion with the default dictionaries', () => {
  it.each(['textarea', 'input'] as const)('simplifies %s characters without replacing vocabulary', async tag => {
    const control = document.createElement(tag);
    document.body.append(control);
    control.value = '滑鼠與記憶體';
    control.focus();

    await handleTextarea(LangType.t2s);

    expect(control.value).toBe('滑鼠与记忆体');
  });

  it('simplifies all editable text nodes while preserving formatting and vocabulary', async () => {
    document.body.innerHTML = '<div contenteditable="true" tabindex="0"><b>滑鼠</b><i>與記憶體</i></div>';
    const editor = document.querySelector('div')!;
    // jsdom does not implement isContentEditable.
    Object.defineProperty(editor, 'isContentEditable', { value: true });
    editor.focus();

    await handleTextarea(LangType.t2s);

    expect(editor.innerHTML).toBe('<b>滑鼠</b><i>与记忆体</i>');
  });

  it('simplifies only the selected editable text without replacing vocabulary', async () => {
    document.body.innerHTML = '<div contenteditable="true" tabindex="0"><b>記憶體</b><i>與軟體</i></div>';
    const editor = document.querySelector('div')!;
    Object.defineProperty(editor, 'isContentEditable', { value: true });
    editor.focus();
    const range = document.createRange();
    range.selectNodeContents(editor.querySelector('b')!);
    const selection = window.getSelection()!;
    selection.removeAllRanges();
    selection.addRange(range);

    await handleTextarea(LangType.t2s);

    expect(editor.textContent).toBe('记忆体與軟體');
    expect(editor.querySelector('i')?.textContent).toBe('與軟體');
  });

  it('keeps simplified-to-traditional vocabulary conversion for editable text', async () => {
    const control = document.createElement('textarea');
    document.body.append(control);
    control.value = '鼠标与内存';
    control.focus();

    await handleTextarea(LangType.s2t);

    expect(control.value).toBe('滑鼠與記憶體');
  });

  it('keeps vocabulary conversion for ordinary single-text requests', async () => {
    await expect(
      dispatchBgAction({ type: 'Convert', payload: { target: LangType.t2s, text: '滑鼠與記憶體' } }),
    ).resolves.toBe('鼠标与内存');
  });

  it('keeps vocabulary conversion for ordinary webpage text requests', async () => {
    await expect(
      dispatchBgAction({ type: 'NodesText', payload: { target: LangType.t2s, texts: ['滑鼠', '記憶體'] } }),
    ).resolves.toEqual(['鼠标', '内存']);
  });
});
