import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { LangType } from 'tongwen-core/dictionaries';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getDefaultPref } from '../preference/default';
import { optionsCopy } from './copy';
import { searchItems } from './components/search/items';
import { PageType } from './hooks/page';
import { Settings } from './Settings';

const { getStorage, setStorage, updatePreference } = vi.hoisted(() => ({
  getStorage: vi.fn(),
  setStorage: vi.fn(),
  updatePreference: vi.fn(),
}));
vi.mock('webextension-polyfill', () => ({ default: { i18n: { getUILanguage: () => 'en' } } }));
vi.mock('../service/storage/storage', () => ({ getStorage, setStorage, listenStorage: () => () => {} }));
vi.mock('../service/storage/preference-update', () => ({ updatePreference }));

const capabilities = { contextMenus: true, toolbarClick: true, commands: true, clipboard: true, badge: true };
let root: Root;
let container: HTMLElement;
const input = (selector: string) => container.querySelector<HTMLInputElement>(selector)!;
const search = () => input('[role="combobox"]');
const click = async (selector: string) => act(async () => container.querySelector<HTMLElement>(selector)!.click());
const fill = async (field: HTMLInputElement, value: string) =>
  act(async () => {
    field.focus();
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(field, value);
    field.dispatchEvent(new Event('input', { bubbles: true }));
  });
const press = async (key: string, options?: KeyboardEventInit) =>
  act(async () => {
    document.activeElement!.dispatchEvent(
      new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...options }),
    );
    await vi.dynamicImportSettled();
  });
const jump = async (text: string) => {
  await fill(search(), text);
  await press('Enter');
};

// Simulate the list growing above a focused field after the storage read.
const pendingRuleJump = async (id = 'chs-tags', query = 'Simplified Chinese tags') => {
  const pref = getDefaultPref();
  pref.filter.rules = ['one.test', 'two.test'].map(pattern => ({
    id: pattern,
    pattern,
    target: LangType.s2t,
    regexp: null,
  }));
  let release!: () => void;
  const pending = new Promise<void>(resolve => {
    release = resolve;
  });
  getStorage.mockImplementation(async (key: string) => {
    if (key === 'filter') await pending;
    return pref;
  });
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    const moved = this.id === id && container.querySelector('#rule-search-list .record-row');
    return new DOMRect(0, moved ? 592 : 321, 250, 44);
  });
  await jump(query);
  const field = input('#' + id);
  expect(document.activeElement).toBe(field);
  expect(container.querySelector('#rule-search-list')?.children.length).toBe(0);
  const scroll = vi.fn();
  Object.defineProperty(field, 'scrollIntoView', { configurable: true, value: scroll });
  const focus = vi.spyOn(field, 'focus');
  const complete = async () => {
    await act(async () => release());
    expect(container.querySelectorAll('#rule-search-list .record-row')).toHaveLength(2);
  };
  return { field, scroll, focus, complete };
};

describe('settings search', () => {
  beforeEach(async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { configurable: true, value: vi.fn() });
    const pref = getDefaultPref();
    pref.filter.rules = [
      { id: 'one', pattern: 'example.org', target: LangType.s2t, regexp: null },
      { id: 'two', pattern: 'news.test', target: LangType.t2s, regexp: null },
      { id: 'three', pattern: '/blog/i', target: 'disabled', regexp: null },
    ];
    pref.word.custom = { s2t: { 鼠标: '滑鼠', 硬盘: '硬碟' }, t2s: { 滑鼠: '鼠标' } };
    getStorage.mockResolvedValue(pref);
    updatePreference.mockResolvedValue(true);
    setStorage.mockResolvedValue(undefined);
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
    await act(async () => root.render(createElement(Settings, { capabilities })));
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView');
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  it('only enables automatic vocabulary changes after an explicit click', async () => {
    await jump('replace vocabulary');
    const toggle = input('#MSG_AUTO_VOCABULARY');
    expect(document.activeElement).toBe(toggle);
    expect(toggle.checked).toBe(false);
    expect(updatePreference).not.toHaveBeenCalled();
    await click('#MSG_AUTO_VOCABULARY');
    expect(updatePreference).toHaveBeenCalledExactlyOnceWith({ section: 'general', patch: { autoVocabulary: true } });
  });

  it('opens advanced settings and focuses the selected control without changing its value', async () => {
    await press('/');
    expect(document.activeElement).toBe(search());
    await fill(search(), '  dEbUg  ');
    expect(search().getAttribute('aria-expanded')).toBe('true');
    await press('Enter', { isComposing: true });
    expect(document.activeElement).toBe(search());
    await press('Enter');
    expect(container.querySelector('details')?.open).toBe(true);
    expect(document.activeElement).toBe(input('#MSG_DEBUG_MODE'));
    expect(input('#MSG_DEBUG_MODE').checked).toBe(false);
    expect(search().value).toBe('');
    expect(updatePreference).not.toHaveBeenCalled();
  });

  it('navigates results with arrow keys, clears with Escape or button and only focuses destructive actions', async () => {
    await fill(search(), 'missing');
    expect(container.querySelector('.search-results')?.textContent).toContain(optionsCopy().none);
    await press('Escape');
    expect(search().value).toBe('');
    await fill(search(), 'reset');
    await click('.search-clear');
    expect(document.activeElement).toBe(search());
    expect(search().value).toBe('');
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    await fill(search(), 'reset');
    await press('ArrowDown');
    expect(search().getAttribute('aria-activedescendant')).toBe('result-1');
    await press('Enter');
    expect(document.activeElement).toBe(input('#MSG_RESET_ALL'));
    expect(confirm).not.toHaveBeenCalled();
    expect(updatePreference).not.toHaveBeenCalled();
  });

  it('keeps absolute rule priority and the complete draft across searches, jumps and a manual save', async () => {
    await jump('Website rules');
    const field = input('#rule-search');
    expect(document.activeElement).toBe(field);
    await fill(field, 'ＮＥＷＳ');
    expect(container.querySelectorAll('#rule-search-list li')).toHaveLength(1);
    expect(container.querySelector('.badge')?.textContent).toContain('2 ·');
    await press('Enter');
    expect(document.activeElement).toBe(container.querySelector('.record-row'));
    await click('#rule-search-list button:first-child');
    expect(container.querySelector('.badge')?.textContent).toContain('1 ·');
    expect(container.querySelector<HTMLButtonElement>('#rule-search-list button:first-child')?.disabled).toBe(true);
    await jump('debug');
    await jump('Language Rules');
    expect(document.activeElement).toBe(input('#cht-tags'));
    await fill(input('#cht-tags'), 'zh-TW, zh-HK');
    expect(updatePreference).not.toHaveBeenCalled();
    await click('.rule-controls .btn-primary');
    expect(updatePreference).toHaveBeenCalledOnce();
    const { section, base, value } = updatePreference.mock.calls[0][0];
    expect(section).toBe('filter');
    expect(value.rules).toEqual([base.rules[1], base.rules[0], base.rules[2]]);
    expect(value.chtTags).toEqual(['zh-tw', 'zh-hk']);
    await fill(field, 'disabled');
    expect(container.querySelector('#rule-search-list strong')?.textContent).toBe('/blog/i');
    await click('.list-search .search-clear');
    expect(container.querySelectorAll('#rule-search-list li')).toHaveLength(3);
  });

  it('searches both halves of custom entries and preserves other words and the opposite direction on save', async () => {
    await jump('Custom Simplified');
    const field = input('#word-search');
    expect(document.activeElement).toBe(field);
    await fill(field, '硬碟');
    expect(container.querySelector('#word-search-list')?.textContent).toContain('硬盘');
    await fill(field, '硬盘');
    expect(container.querySelector('#word-search-list')?.textContent).not.toContain('滑鼠');
    await click('#word-search-list .btn-error');
    expect(container.querySelector('#word-search-list')?.textContent).toContain(optionsCopy().none);
    expect(setStorage).not.toHaveBeenCalled();
    await jump('Custom Traditional');
    expect(input('#word-search').value).toBe('');
    expect(container.querySelector('#word-search-list')?.textContent).toContain('滑鼠');
    await jump('debug');
    await jump('Default Simplified');
    expect(document.activeElement).toBe(input('#MSG_DEFAULT_S2T_CHAR'));
    await click('.settings-page .btn-primary');
    expect(setStorage).toHaveBeenCalledOnce();
    expect(setStorage.mock.calls[0][0].word.custom).toEqual({ s2t: { 鼠标: '滑鼠' }, t2s: { 滑鼠: '鼠标' } });
  });

  it('retains edits after a failed save and reports a conflicting rule update once', async () => {
    await jump('Language Rules');
    await fill(input('#cht-tags'), 'zh-HK');
    updatePreference.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(false);
    await click('.rule-controls .btn-primary');
    expect(container.querySelector('.rule-controls [role="status"]')?.textContent).toContain('Unable to save');
    expect(input('#cht-tags').value).toBe('zh-HK');
    await click('.rule-controls .btn-primary');
    expect(container.querySelector('[role="alert"]')?.textContent).toContain('Settings changed elsewhere');
    expect(container.querySelector('.rule-controls [role="status"]')?.textContent).toBe('');
    expect(input('#cht-tags').value).toBe('zh-HK');
    expect(updatePreference.mock.calls[1][0]).toEqual(updatePreference.mock.calls[0][0]);
  });

  it('does not mark an edit made during a save as persisted', async () => {
    await jump('Website rules');
    let resolveSave!: (value: boolean) => void;
    updatePreference.mockReturnValueOnce(
      new Promise<boolean>(resolve => {
        resolveSave = resolve;
      }),
    );
    await fill(input('#cht-tags'), 'zh-tw');
    await click('.rule-controls .btn-primary');
    expect(container.querySelector<HTMLButtonElement>('.rule-controls .btn-primary')?.disabled).toBe(true);
    await fill(input('#cht-tags'), 'zh-hk');
    await act(async () => resolveSave(true));
    expect(input('#cht-tags').value).toBe('zh-hk');
    expect(container.querySelector('.rule-controls [role="status"]')?.textContent).toBe(optionsCopy().pending);
    await click('.rule-controls .btn-primary');
    const { base, value } = updatePreference.mock.calls[1][0];
    expect(base.chtTags).toEqual(['zh-tw']);
    expect(value.chtTags).toEqual(['zh-hk']);
  });

  it.each([
    ['chs-tags', 'Simplified Chinese tags'],
    ['cht-tags', 'Traditional Chinese tags'],
  ])('keeps a first jump to %s in view when saved rules arrive, without refocusing', async (id, query) => {
    const { field, focus, scroll, complete } = await pendingRuleJump(id, query);
    window.dispatchEvent(new Event('scroll')); // Deferred event from the initial jump.
    await complete();
    expect(document.activeElement).toBe(field);
    expect(focus).not.toHaveBeenCalled();
    expect(scroll).toHaveBeenCalledExactlyOnceWith({ block: 'nearest' });
    await fill(field, 'zh-hk');
    expect(scroll).toHaveBeenCalledOnce();
  });

  it.each(['focus', 'page', 'scroll', 'wheel', 'touchmove'])('abandons a pending jump after user %s', async action => {
    const { focus, scroll, complete } = await pendingRuleJump();
    if (action === 'focus') await act(async () => input('#rule-search').focus());
    else if (action === 'page') await jump('debug');
    else if (action === 'scroll') {
      vi.stubGlobal('scrollY', 120);
      window.dispatchEvent(new Event('scroll'));
      vi.stubGlobal('scrollY', 0);
    } else window.dispatchEvent(new Event(action));

    const active = document.activeElement;
    await complete();
    expect(document.activeElement).toBe(active);
    expect(focus).not.toHaveBeenCalled();
    expect(scroll).not.toHaveBeenCalled();
  });
});

describe('localized search and platform capabilities', () => {
  it('uses English and the three bundled Chinese variants including script/region tags', () => {
    expect(optionsCopy('en-US').search).toBe('Search settings');
    expect(optionsCopy('zh_CN').search).toBe('搜索设置');
    expect(optionsCopy('zh-Hans').search).toBe('搜索设置');
    expect(optionsCopy('zh-Hant-HK').findWord).toBe('搜尋原文或替換文字');
    expect(optionsCopy('zh-TW').findWord).toBe('搜尋原文或取代文字');
  });

  it('omits unavailable context menus and toolbar click settings from results', () => {
    const mobile = searchItems({ ...capabilities, contextMenus: false, toolbarClick: false });
    expect(mobile.some(({ page }) => page.type === PageType.menu || page.target === 'BrowserAction')).toBe(false);
    const desktop = searchItems(capabilities);
    expect(desktop.some(({ page }) => page.type === PageType.menu)).toBe(true);
    expect(desktop.some(({ page }) => page.target === 'BrowserAction')).toBe(true);
  });
});
