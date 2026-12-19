import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LangType } from 'tongwen-core/dictionaries';
import { ZhType } from '../service/tabs/tabs.constant';

const { query, openOptionsPage, create, sendToTab, sendToBackground, getStorage, getUILanguage } = vi.hoisted(() => ({
  query: vi.fn(),
  openOptionsPage: vi.fn(),
  create: vi.fn(),
  sendToTab: vi.fn(),
  sendToBackground: vi.fn(),
  getStorage: vi.fn(),
  getUILanguage: vi.fn(),
}));
vi.mock('webextension-polyfill', () => ({
  default: {
    tabs: { query, create, sendMessage: sendToTab },
    runtime: {
      openOptionsPage,
      getURL: (file: string) => `safari-web-extension://test/${file}`,
      sendMessage: sendToBackground,
    },
    storage: { local: { get: getStorage } },
    i18n: { getUILanguage },
  },
}));

const html = readFileSync('src/popup/index.html', 'utf8');
const element = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const key = (options: KeyboardEventInit, target = document.body) =>
  target.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, altKey: true, ...options }));

beforeEach(() => {
  vi.resetModules();
  vi.resetAllMocks();
  document.body.replaceWith(new DOMParser().parseFromString(html, 'text/html').body);
  query.mockResolvedValue([{ id: 7 }]);
  getUILanguage.mockReturnValue('zh-Hant-HK');
  getStorage.mockResolvedValue({ general: { defaultTarget: LangType.t2s, autoConvert: 'ds2t', spaMode: true } });
  sendToBackground.mockResolvedValue(true);
});

describe('Safari page actions', () => {
  beforeEach(async () => {
    await import('./main');
  });

  it.each(['s2t', 't2s'] as const)('converts the active page to %s in all frames', async target => {
    element(`#${target}`).click();
    expect(query).toHaveBeenCalledWith({ active: true, currentWindow: true });
    await vi.waitFor(() => expect(sendToTab).toHaveBeenCalledWith(7, { type: 'Webpage', payload: target }, undefined));
    expect(element('#status').textContent).toBe(target === 's2t' ? '已轉為繁體。' : '已轉為簡體。');
  });

  it.each([
    [ZhType.hans, LangType.s2t],
    [ZhType.hant, LangType.t2s],
    [ZhType.und, LangType.t2s],
  ])('asks only the main frame about %s and uses the saved fallback if unknown', async (kind, direction) => {
    sendToTab.mockResolvedValueOnce(kind);
    element('#auto').click();
    await vi.waitFor(() => expect(sendToTab).toHaveBeenCalledTimes(2));
    expect(sendToTab).toHaveBeenNthCalledWith(1, 7, { type: 'ZhType', payload: undefined }, { frameId: 0 });
    expect(sendToTab).toHaveBeenNthCalledWith(2, 7, { type: 'Webpage', payload: direction }, undefined);
  });

  it('blocks overlapping shortcuts and restores the controls after a permission failure', async () => {
    sendToTab.mockRejectedValueOnce(new Error('Receiving end does not exist'));
    const button = element<HTMLButtonElement>('#s2t');
    button.focus();
    button.click();
    expect(element('#status').textContent).toContain('正在轉換');
    expect(element<HTMLButtonElement>('#auto').disabled).toBe(true);
    key({ key: '2' });
    await vi.waitFor(() => expect(element('#status').textContent).toContain('允許'));
    expect(query).toHaveBeenCalledTimes(1);
    expect(button.disabled).toBe(false);
    expect(document.activeElement).toBe(button);
  });

  it('does not dispatch when Safari has no active tab', async () => {
    query.mockResolvedValueOnce([]);
    element('#auto').click();
    await vi.waitFor(() => expect(element('#status').textContent).toContain('開啟網頁'));
    expect(sendToTab).not.toHaveBeenCalled();
  });

  it('recognises Option with the physical number keys and leaves editing and other shortcuts alone', async () => {
    for (const flags of [
      { ctrlKey: true },
      { metaKey: true },
      { altKey: false },
      { shiftKey: true },
      { repeat: true },
      { isComposing: true },
    ]) {
      expect(key({ key: '1', ...flags })).toBe(true);
    }
    expect(key({ key: '1' }, element('select'))).toBe(true);
    expect(key({ key: '2' }, element('input'))).toBe(true);
    expect(query).not.toHaveBeenCalled();
    expect(key({ key: '¡', code: 'Digit1' })).toBe(false);
    await vi.waitFor(() => expect(sendToTab).toHaveBeenCalledWith(7, { type: 'Webpage', payload: 's2t' }, undefined));
  });

  it('includes buttons and the switch in the default WebKit Tab order', () => {
    const stops = document.querySelectorAll('select, button[tabindex="0"], input[tabindex="0"]');
    expect(Array.from(stops, item => item.id)).toEqual(['s2t', 't2s', 'auto', 'auto-convert', 'spa-mode', 'settings']);
  });

  it('opens settings in a tab if the options API is unavailable, and reports a failed fallback', async () => {
    openOptionsPage.mockImplementation(() => {
      throw new Error('unsupported');
    });
    create.mockRejectedValueOnce(new Error('blocked'));
    element('#settings').click();
    await vi.waitFor(() => expect(element('#status').textContent).toContain('無法開啟設定'));
    expect(create).toHaveBeenCalledWith({ url: 'safari-web-extension://test/options.html' });
  });
});

describe('Quick settings', () => {
  it('loads both controls and sends only the changed field to the existing background queue', async () => {
    await import('./main');
    const mode = element<HTMLSelectElement>('#auto-convert');
    const dynamic = element<HTMLInputElement>('#spa-mode');
    expect(getStorage).toHaveBeenCalledWith('general');
    expect(mode.value).toBe('ds2t');
    expect(dynamic.checked).toBe(true);
    expect(Array.from(mode.options, option => option.value)).toEqual(['disabled', 's2t', 't2s', 'ds2t', 'dt2s']);
    mode.value = 'dt2s';
    mode.dispatchEvent(new Event('change'));
    expect(element<HTMLFieldSetElement>('fieldset').disabled).toBe(true);
    dynamic.click();
    await vi.waitFor(() => expect(element('#preference-status').textContent).toContain('下次載入'));
    expect(element('#selected-mode').textContent).toBe('偵測後轉簡體');
    dynamic.click();
    expect(sendToBackground.mock.calls).toEqual([
      [{ type: 'UpdatePreference', payload: { section: 'general', patch: { autoConvert: 'dt2s' } } }],
      [{ type: 'UpdatePreference', payload: { section: 'general', patch: { spaMode: false } } }],
    ]);
    expect(sendToTab).not.toHaveBeenCalled();
  });

  it('reverts a rejected write without discarding a previous successful change', async () => {
    await import('./main');
    const dynamic = element<HTMLInputElement>('#spa-mode');
    const mode = element<HTMLSelectElement>('#auto-convert');
    dynamic.click();
    await vi.waitFor(() => expect(element('#preference-status').textContent).toContain('已儲存'));
    sendToBackground.mockRejectedValueOnce(new Error('unavailable'));
    mode.value = 'disabled';
    mode.dispatchEvent(new Event('change'));
    await vi.waitFor(() => expect(element('#preference-status').textContent).toContain('無法儲存'));
    expect(dynamic.checked).toBe(false);
    expect(mode.value).toBe('ds2t');
    expect(element('#selected-mode').textContent).toBe('偵測後轉繁體');
    expect(element<HTMLFieldSetElement>('fieldset').disabled).toBe(false);
  });

  it('leaves conversion available when preferences cannot be read', async () => {
    getStorage.mockRejectedValueOnce(new Error('unavailable'));
    await import('./main');
    expect(element<HTMLFieldSetElement>('fieldset').disabled).toBe(true);
    expect(element('#preference-status').textContent).toContain('無法讀取');
    sendToTab.mockResolvedValueOnce(ZhType.hans);
    element('#auto').click();
    await vi.waitFor(() => expect(element('#status').textContent).toBe('已轉為繁體。'));
    expect(sendToBackground).not.toHaveBeenCalled();
  });
});

describe('Popup language', () => {
  it.each([
    ['zh-Hant-HK', 'zh-HK', '網頁預設', '已轉為簡體。'],
    ['zh_TW', 'zh-TW', '網頁預設值', '已轉為簡體。'],
    ['zh-Hans-CN', 'zh-CN', '网页默认设置', '已转为简体。'],
    ['en-US', 'en', 'Defaults for new pages', 'Converted to Simplified Chinese.'],
  ])('localizes labels and live results for %s', async (locale, lang, heading, success) => {
    getUILanguage.mockReturnValue(locale);
    await import('./main');
    expect(document.documentElement.lang).toBe(lang);
    expect(element('#defaults').textContent).toBe(heading);
    document.querySelectorAll('[data-i18n]').forEach(label => expect(label.textContent?.trim()).toBeTruthy());
    element('#t2s').click();
    await vi.waitFor(() => expect(element('#status').textContent).toBe(success));
  });
});
