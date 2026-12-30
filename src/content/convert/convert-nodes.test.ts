import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LangType } from 'tongwen-core/dictionaries';
import { getDefaultPref } from '../../preference/default';
import { getTargetByAutoConvert } from '../../background/runtime/handle-get-auto-convert';
import type { BgReqAction } from '../../service/runtime/background';
import { ZhType } from '../../service/tabs/tabs.constant';

const { dispatchBgAction, getStorage } = vi.hoisted(() => ({ dispatchBgAction: vi.fn(), getStorage: vi.fn() }));
vi.mock('../../service/runtime/background', () => ({ dispatchBgAction }));
vi.mock('../../service/storage/storage', () => ({ getStorage }));

import { createCtState, type CtState } from '../state';
import { getAutomaticTarget } from '../services/get-target';
import { mountMutationObserver } from '../mutation-observer';
import { convertNode } from './convert-nodes';
import { scheduleSettleRescans } from './rescan-document';

const convert = (text: string, target: LangType) =>
  target === LangType.s2t
    ? text.replaceAll('简', '簡').replaceAll('体', '體')
    : text.replaceAll('簡', '简').replaceAll('體', '体');
let pref = getDefaultPref();
let state: CtState;
const sentTexts = (): string[][] =>
  dispatchBgAction.mock.calls.filter(([action]) => action.type === 'NodesText').map(([action]) => action.payload.texts);
const flush = async (ms = 600) => {
  await vi.advanceTimersByTimeAsync(ms);
  await state.converting;
};

beforeEach(async () => {
  vi.useFakeTimers();
  pref = getDefaultPref();
  document.documentElement.lang = 'zh-CN';
  document.body.innerHTML = '<p title="简体">简体</p>';
  Object.defineProperty(document, 'hidden', { configurable: true, value: false });
  getStorage.mockResolvedValue(pref);
  dispatchBgAction.mockReset();
  dispatchBgAction.mockImplementation(async (action: BgReqAction) => {
    if (action.type === 'SpaMode') return true;
    if (action.type === 'GetTarget') return getTargetByAutoConvert(pref, action.payload.zhType);
    if (action.type === 'NodesText') return action.payload.texts.map(t => convert(t, action.payload.target));
    return undefined;
  });
  state = await createCtState();
  pref.general.autoConvert = LangType.s2t;
  vi.spyOn(document, 'addEventListener');
});
afterEach(() => {
  state.mutationObserver?.disconnect();
  for (const [type, listener] of vi.mocked(document.addEventListener).mock.calls) {
    if (type === 'visibilitychange') document.removeEventListener(type, listener);
  }
  vi.restoreAllMocks();
  vi.clearAllTimers();
  vi.useRealTimers();
});

describe('conversion lifecycle', () => {
  it.each(['ds2t', 'dt2s'] as const)('keeps converting late content in %s detection mode', async mode => {
    pref.general.autoConvert = mode;
    const source = mode === 'ds2t' ? '简体' : '簡體';
    const target = mode === 'ds2t' ? LangType.s2t : LangType.t2s;
    state.detectedZhType = mode === 'ds2t' ? ZhType.hans : ZhType.hant;
    document.body.textContent = source;
    await convertNode(state, (await getAutomaticTarget(state))!, [document]);
    const late = document.createElement('p');
    late.textContent = source;
    document.body.append(late);
    expect(await getAutomaticTarget(state)).toBe(target);
    await convertNode(state, (await getAutomaticTarget(state))!, [document]);
    expect(late.textContent).toBe(convert(source, target));
  });

  it('uses automatic conversion for initial, dynamic and settled text, preserving manual mode', async () => {
    await mountMutationObserver(state);
    await convertNode(state, LangType.s2t, [document]);
    scheduleSettleRescans(state);
    document.body.append('固件与软件');
    await flush();
    await flush(3000);
    const modes = () =>
      dispatchBgAction.mock.calls.filter(([a]) => a.type === 'NodesText').map(([a]) => a.payload.mode);
    expect(modes()).toEqual(['automatic', 'automatic', 'automatic', 'automatic']);
    await convertNode(state, LangType.s2t, [document], 'phrase');
    expect(modes().at(-1)).toBe('phrase');
  });

  it('does not overwrite newer text or attributes while a reply is pending', async () => {
    let resolve!: (texts: string[]) => void;
    dispatchBgAction.mockImplementationOnce(
      () =>
        new Promise<string[]>(r => {
          resolve = r;
        }),
    );
    const pending = convertNode(state, LangType.s2t, [document]);
    await vi.waitFor(() => expect(dispatchBgAction).toHaveBeenCalled());
    const p = document.querySelector('p')!;
    p.firstChild!.nodeValue = 'new content';
    p.title = 'new title';
    const action = dispatchBgAction.mock.calls[0][0] as Extract<BgReqAction, { type: 'NodesText' }>;
    resolve(action.payload.texts.map(t => convert(t, LangType.s2t)));
    await pending;
    expect(p.textContent).toBe('new content');
    expect(p.title).toBe('new title');
    expect(state.conversionSlots.has(p)).toBe(false);
  });

  it('keeps website updates during the background round trip and ignores its own writes', async () => {
    pref.general.autoConvert = LangType.s2t;
    await mountMutationObserver(state);
    let resolve!: (texts: string[]) => void;
    const defaultHandler = dispatchBgAction.getMockImplementation()!;
    dispatchBgAction.mockClear();
    dispatchBgAction.mockImplementationOnce(
      () =>
        new Promise<string[]>(r => {
          resolve = r;
        }),
    );
    const pending = convertNode(state, LangType.s2t, [document]);
    await vi.waitFor(() => expect(dispatchBgAction).toHaveBeenCalled());
    expect(state.isUpdating).toBe(true);
    const late = document.createElement('p');
    late.textContent = '简体';
    document.body.append(late);
    await Promise.resolve();
    expect(state.missedDuringUpdate).toBe(true);
    const action = dispatchBgAction.mock.calls[0][0] as Extract<BgReqAction, { type: 'NodesText' }>;
    dispatchBgAction.mockImplementation(defaultHandler);
    resolve(action.payload.texts.map(t => convert(t, LangType.s2t)));
    await pending;
    await vi.advanceTimersByTimeAsync(600);
    await state.converting;
    expect(late.textContent).toBe('簡體');
    expect(state.mutations.size).toBe(0);
    const calls = dispatchBgAction.mock.calls.filter(([a]) => a.type === 'NodesText').length;
    await vi.advanceTimersByTimeAsync(2500);
    expect(dispatchBgAction.mock.calls.filter(([a]) => a.type === 'NodesText')).toHaveLength(calls);
  });

  it('leaves detached nodes untouched', async () => {
    const text = document.createTextNode('简体');
    await convertNode(state, LangType.s2t, [text]);
    expect(text.nodeValue).toBe('简体');
    expect(sentTexts()).toEqual([]);
  });
});

describe('incremental conversion', () => {
  it('walks overlapping insertions once and shares equal strings across text and attribute slots', async () => {
    await mountMutationObserver(state);
    const walker = vi.spyOn(document, 'createTreeWalker');
    const section = document.createElement('section');
    document.body.append(section);
    for (let i = 0; i < 100; ++i) {
      const p = document.createElement('p');
      section.append(p);
      p.title = '简体';
      p.append('简体', '简体二');
    }
    await flush();
    expect(walker).toHaveBeenCalledTimes(1);
    expect(sentTexts()).toEqual([['简体', '简体二']]);
    expect(section.querySelectorAll('[title="簡體"]')).toHaveLength(100);
    expect(section.textContent).toBe('簡體簡體二'.repeat(100));
    expect(state.mutations.size).toBe(0);
  });

  it('converts only changed attributes, independent of unchanged siblings and descendants', async () => {
    document.body.innerHTML = '<section aria-label="简体">' + '<p title="简体">简体</p>'.repeat(100) + '</section>';
    const section = document.querySelector('section')!;
    await mountMutationObserver(state);
    await convertNode(state, LangType.s2t, [document]);
    dispatchBgAction.mockClear();
    const walker = vi.spyOn(document, 'createTreeWalker');
    section.title = '简体一';
    section.title = '简体二';
    section.setAttribute('alt', '简体三');
    await flush();
    expect(walker).not.toHaveBeenCalled();
    expect(sentTexts()).toEqual([['简体二', '简体三']]);
    expect(section.title).toBe('簡體二');
    expect(section.getAttribute('alt')).toBe('簡體三');
    expect(section.getAttribute('aria-label')).toBe('簡體');
    expect(section.textContent).toBe('簡體'.repeat(100));
  });

  it('does not turn thousands of edits to one text into a full scan', async () => {
    await mountMutationObserver(state);
    const node = document.querySelector('p')!.firstChild!;
    const walker = vi.spyOn(document, 'createTreeWalker');
    for (let i = 0; i < 5200; ++i) node.nodeValue = '简体' + i;
    await flush();
    expect(walker).not.toHaveBeenCalled();
    expect(sentTexts()).toEqual([['简体5199']]);
    expect(node.nodeValue).toBe('簡體5199');
  });

  it('ignores edits in scripts and text controls while converting their visible placeholders', async () => {
    document.body.innerHTML = '<script type="application/json">原文</script><textarea>原文</textarea>';
    const textarea = document.querySelector('textarea')!;
    const script = document.querySelector('script')!;
    await mountMutationObserver(state);
    script.firstChild!.nodeValue = '简体一';
    textarea.firstChild!.nodeValue = '简体二';
    textarea.placeholder = '简体三';
    await flush();
    expect(sentTexts()).toEqual([['简体三']]);
    expect(script.textContent).toBe('简体一');
    expect(textarea.value).toBe('简体二');
    expect(textarea.placeholder).toBe('簡體三');
  });

  it('uses the live dictionary and direction on each new request', async () => {
    await convertNode(state, LangType.s2t, [document]);
    await convertNode(state, LangType.t2s, [document]);
    dispatchBgAction.mockResolvedValueOnce(['新詞']);
    await convertNode(state, LangType.s2t, [document]);
    expect(sentTexts()).toEqual([['简体'], ['簡體'], ['简体']]);
    expect(document.querySelector('p')!.title).toBe('新詞');
    expect(document.body.textContent).toBe('新詞');
  });

  it('checks each destination when a shared reply arrives and recovers from a failed request', async () => {
    const p = document.querySelector('p')!;
    const removed = p.cloneNode(true) as HTMLElement;
    document.body.append(removed);
    dispatchBgAction.mockRejectedValueOnce(new Error('unavailable'));
    await expect(convertNode(state, LangType.s2t, [document])).rejects.toThrow('unavailable');
    expect(state.isUpdating).toBe(false);
    let resolve!: (texts: string[]) => void;
    dispatchBgAction.mockImplementationOnce(
      () =>
        new Promise<string[]>(r => {
          resolve = r;
        }),
    );
    const pending = convertNode(state, LangType.s2t, [document]);
    await vi.waitFor(() => expect(sentTexts()).toHaveLength(2));
    p.title = '網站更新';
    removed.remove();
    resolve(['簡體']);
    await pending;
    expect(p.title).toBe('網站更新');
    expect(p.textContent).toBe('簡體');
    expect(removed.title).toBe('简体');
    expect(removed.textContent).toBe('简体');
    expect(state.conversionSlots.has(p)).toBe(false);
    expect(state.conversionSlots.has(removed.firstChild!)).toBe(false);
  });

  it('counts reversions per slot and per callback and resumes after the contest timeout', async () => {
    const p = document.querySelector('p')!;
    await mountMutationObserver(state);
    await convertNode(state, LangType.s2t, [document]);
    p.title = '简体';
    p.title = '简体';
    await flush();
    expect(p.title).toBe('簡體');
    p.title = '简体';
    p.setAttribute('aria-label', '简体');
    await flush();
    expect(p.title).toBe('简体');
    expect(p.getAttribute('aria-label')).toBe('簡體');
    expect(p.textContent).toBe('簡體');
    await flush(30_000);
    p.title = '简体';
    await flush();
    expect(p.title).toBe('簡體');
  });

  it('observes nested open roots added after mount and releases their hosts after removal', async () => {
    await mountMutationObserver(state);
    const host = document.createElement('section');
    const outer = host.attachShadow({ mode: 'open' });
    const nested = document.createElement('div');
    outer.append(nested);
    const inner = nested.attachShadow({ mode: 'open' });
    inner.textContent = '简体';
    const closedHost = document.createElement('section');
    const closed = closedHost.attachShadow({ mode: 'closed' });
    closed.textContent = '简体';
    document.body.append(host, closedHost);
    await flush();
    expect(inner.textContent).toBe('簡體');
    expect(closed.textContent).toBe('简体');
    expect(state.observedRoots.size).toBe(3);
    inner.firstChild!.nodeValue = '简体二';
    await flush();
    expect(inner.textContent).toBe('簡體二');
    host.remove();
    await flush();
    expect(state.observedRoots.size).toBe(1);
    expect(sentTexts()).toEqual([['简体'], ['简体二']]);
  });

  it('catches attachShadow on an existing host at settle time and rescans once when visible', async () => {
    await mountMutationObserver(state);
    await convertNode(state, LangType.s2t, [document]);
    scheduleSettleRescans(state);
    const root = document.querySelector('p')!.attachShadow({ mode: 'open' });
    root.textContent = '简体一';
    await flush(1100);
    expect(root.textContent).toBe('簡體一');
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    document.dispatchEvent(new Event('visibilitychange'));
    root.textContent = '简体二';
    await flush(2200);
    expect(root.textContent).toBe('简体二');
    expect(sentTexts()).toHaveLength(2);
    Object.defineProperty(document, 'hidden', { configurable: true, value: false });
    document.dispatchEvent(new Event('visibilitychange'));
    await flush();
    expect(root.textContent).toBe('簡體二');
    expect(sentTexts()).toHaveLength(3);
  });

  it('defers a pending automatic target reply if the tab has become hidden', async () => {
    await mountMutationObserver(state);
    let resolve!: (target: LangType) => void;
    dispatchBgAction.mockImplementationOnce(
      () =>
        new Promise<LangType>(r => {
          resolve = r;
        }),
    );
    document.querySelector('p')!.firstChild!.nodeValue = '简体一';
    await flush();
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    document.dispatchEvent(new Event('visibilitychange'));
    resolve(LangType.s2t);
    await flush();
    expect(sentTexts()).toEqual([]);
    Object.defineProperty(document, 'hidden', { configurable: true, value: false });
    document.dispatchEvent(new Event('visibilitychange'));
    await flush();
    expect(document.querySelector('p')!.textContent).toBe('簡體一');
    expect(sentTexts()).toHaveLength(1);
  });

  it('refreshes language tags after site edits without querying all tags on each text change', async () => {
    pref.general.updateLangAttr = true;
    state = await createCtState();
    await mountMutationObserver(state);
    const query = vi.spyOn(document, 'querySelectorAll');
    await convertNode(state, LangType.s2t, [document]);
    expect(document.documentElement.lang).toBe('zh-Hant');
    document.querySelector('p')!.firstChild!.nodeValue = '简体一';
    await flush();
    const p = document.createElement('p');
    p.textContent = '简体二';
    document.body.append(p);
    await flush();
    expect(query).toHaveBeenCalledTimes(1);
    const section = document.createElement('section');
    section.lang = 'zh-CN';
    section.textContent = '简体三';
    document.body.append(section);
    await flush();
    expect(section.lang).toBe('zh-Hant');
    document.documentElement.lang = 'zh-CN';
    p.firstChild!.nodeValue = '简体四';
    await flush();
    expect(document.documentElement.lang).toBe('zh-Hant');
    expect(sentTexts()).toEqual([['简体'], ['简体一'], ['简体二'], ['简体三'], ['简体四']]);
  });
});

describe('visible page scheduling', () => {
  it('handles an idle edit on the next task and groups callbacks in the same turn', async () => {
    await mountMutationObserver(state);
    const p = document.querySelector('p')!;
    p.title = '简体一';
    await Promise.resolve();
    p.firstChild!.nodeValue = '简体二';
    await Promise.resolve();
    expect(sentTexts()).toEqual([]);
    await flush(1);
    expect(sentTexts()).toEqual([['简体一', '简体二']]);
    expect(p.title).toBe('簡體一');
    expect(p.textContent).toBe('簡體二');
    await flush(250);
    p.title = '简体三';
    await flush(1);
    expect(p.title).toBe('簡體三');
    expect(sentTexts()).toHaveLength(2);
  });

  it('makes progress across sustained edits without a request per edit and drains the last partial batch', async () => {
    await mountMutationObserver(state);
    const p = document.querySelector('p')!;
    const rows: Text[] = [];
    for (let i = 0; i < 45; ++i) {
      const row = document.createTextNode('简体' + i);
      rows.push(row);
      document.body.append(row);
      p.title = row.data;
      await flush(10);
      if ((i + 1) % 10 === 0) {
        // Every interval must advance through the backlog, even without a quiet period.
        expect(row.data).toBe('簡體' + i);
      }
    }
    await flush(100);
    expect(rows.map(row => row.data)).toEqual(rows.map((_, i) => '簡體' + i));
    expect(p.title).toBe('簡體44');
    expect(sentTexts()).toHaveLength(6);
    expect(sentTexts().flat()).toHaveLength(45);
    expect(state.mutations.size).toBe(0);
    await flush(500);
    expect(sentTexts()).toHaveLength(6);
  });

  it('allows only one lookup and conversion at a time, then immediately resumes overdue work', async () => {
    await mountMutationObserver(state);
    dispatchBgAction.mockClear();
    let targetReply!: (target: LangType) => void;
    let textReply!: (texts: string[]) => void;
    const target = new Promise<LangType>(resolve => {
      targetReply = resolve;
    });
    const texts = new Promise<string[]>(resolve => {
      textReply = resolve;
    });
    dispatchBgAction.mockReturnValueOnce(target).mockReturnValueOnce(texts);
    const p = document.querySelector('p')!;
    p.title = '简体一';
    await vi.advanceTimersByTimeAsync(10);
    p.firstChild!.nodeValue = '简体二';
    await vi.advanceTimersByTimeAsync(300);
    expect(dispatchBgAction.mock.calls.map(([a]) => a.type)).toEqual(['GetTarget']);
    targetReply(LangType.s2t);
    await vi.advanceTimersByTimeAsync(1);
    expect(sentTexts()).toEqual([['简体一']]);
    p.title = '简体三';
    await vi.advanceTimersByTimeAsync(300);
    expect(dispatchBgAction).toHaveBeenCalledTimes(2);
    textReply(['簡體一']);
    await flush(2);
    expect(dispatchBgAction.mock.calls.map(([a]) => a.type)).toEqual([
      'GetTarget',
      'NodesText',
      'GetTarget',
      'NodesText',
    ]);
    expect(p.title).toBe('簡體三');
    expect(p.textContent).toBe('簡體二');
  });

  it('cancels a waiting batch when hidden and resumes with just one full scan', async () => {
    await mountMutationObserver(state);
    const p = document.querySelector('p')!;
    p.title = '简体一';
    await flush(5);
    expect(sentTexts()).toHaveLength(1);
    p.title = '简体二';
    await flush(10);
    expect(state.mutations.size).toBe(1);
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    document.dispatchEvent(new Event('visibilitychange'));
    p.title = '简体三';
    p.firstChild!.nodeValue = '简体四';
    await flush(500);
    expect(sentTexts()).toHaveLength(1);
    expect(state.mutations.size).toBe(0);
    Object.defineProperty(document, 'hidden', { configurable: true, value: false });
    document.dispatchEvent(new Event('visibilitychange'));
    await flush(1);
    expect(p.title).toBe('簡體三');
    expect(p.textContent).toBe('簡體四');
    await flush(500);
    expect(sentTexts()).toHaveLength(2);
  });

  it('keeps the hidden settle fallback when SPA mode is off', async () => {
    dispatchBgAction.mockResolvedValueOnce(false);
    await mountMutationObserver(state);
    expect(state.mutationObserver).toBeUndefined();
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    scheduleSettleRescans(state);
    await flush(3200);
    expect(sentTexts()).toEqual([]);
    Object.defineProperty(document, 'hidden', { configurable: true, value: false });
    document.dispatchEvent(new Event('visibilitychange'));
    await flush(10);
    expect(document.body.textContent).toBe('簡體');
    expect(sentTexts()).toHaveLength(1);
  });

  it('shares a pending lookup with a settle scan and includes new content without a second request', async () => {
    await mountMutationObserver(state);
    scheduleSettleRescans(state);
    dispatchBgAction.mockClear();
    let reply!: (target: LangType) => void;
    dispatchBgAction.mockReturnValueOnce(
      new Promise<LangType>(resolve => {
        reply = resolve;
      }),
    );
    document.querySelector('p')!.title = '简体一';
    await vi.advanceTimersByTimeAsync(1100);
    document.body.append('简体二');
    await vi.advanceTimersByTimeAsync(200);
    expect(dispatchBgAction).toHaveBeenCalledTimes(1);
    reply(LangType.s2t);
    await flush(300);
    expect(sentTexts()).toEqual([['简体一', '简体', '简体二']]);
    expect(document.body.textContent).toBe('簡體簡體二');
    expect(state.mutations.size).toBe(0);
    expect(state.pendingFullRescan).toBe(false);
  });
});
