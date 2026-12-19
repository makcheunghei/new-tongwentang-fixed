import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getDefaultPref } from '../../preference/default';
import type { Pref } from '../../preference/types/lastest';
import { LangType } from 'tongwen-core/dictionaries';
const { getStorage, writeStorage } = vi.hoisted(() => ({ getStorage: vi.fn(), writeStorage: vi.fn() }));
vi.mock('../../service/storage/storage', () => ({ getStorage, writeStorage }));
vi.mock('../../service/browser', () => ({ browser: { storage: { local: { clear: vi.fn() } } } }));
import { updatePreference } from './update-preference';
import { addFilterRule } from '../../service/storage/local';
let pref: Pref;
beforeEach(() => {
  pref = getDefaultPref();
  getStorage.mockImplementation(async () => structuredClone(pref));
  writeStorage.mockReset();
  writeStorage.mockImplementation(async (patch: Partial<Pref>) => {
    Object.assign(pref, patch);
  });
});

describe('serialized preference writes', () => {
  it('preserves concurrent changes to different general fields', async () => {
    await Promise.all([
      updatePreference({ section: 'general', patch: { debugMode: true } }),
      updatePreference({ section: 'general', patch: { updateLangAttr: true } }),
    ]);
    expect(pref.general).toMatchObject({ debugMode: true, updateLangAttr: true });
  });
  it('preserves concurrent menu item changes', async () => {
    await Promise.all([
      updatePreference({ section: 'menuItem', group: 'webpage', target: 's2t', enabled: false }),
      updatePreference({ section: 'menuItem', group: 'textarea', target: 't2s', enabled: false }),
    ]);
    expect(pref.menu.group.webpage.s2t).toBe(false);
    expect(pref.menu.group.textarea.t2s).toBe(false);
  });
  it('rejects a stale filter save after a context-menu rule was added', async () => {
    const base = structuredClone(pref.filter);
    const rule = { id: 'new', pattern: 'example.com', target: LangType.s2t, regexp: null };
    const [, saved] = await Promise.all([
      addFilterRule(rule),
      updatePreference({ section: 'filter', base, value: { ...base, enabled: false } }),
    ]);
    expect(saved).toBe(false);
    expect(pref.filter.rules).toEqual([rule]);
    expect(writeStorage).toHaveBeenCalledTimes(1);
  });
  it('saves a filter against an unchanged baseline', async () => {
    const base = structuredClone(pref.filter);
    expect(await updatePreference({ section: 'filter', base, value: { ...base, enabled: false } })).toBe(true);
    expect(pref.filter.enabled).toBe(false);
  });
  it('continues accepting writes after a failed write', async () => {
    writeStorage.mockRejectedValueOnce(new Error('quota'));
    await expect(updatePreference({ section: 'general', patch: { debugMode: true } })).rejects.toThrow('quota');
    await expect(updatePreference({ section: 'general', patch: { updateLangAttr: true } })).resolves.toBe(true);
  });
});

describe('filter save conflicts', () => {
  const ruleA = { id: 'first-rule', pattern: 'a.test', target: LangType.s2t, regexp: null };
  const ruleB = { id: 'second-rule', pattern: 'b.test', target: LangType.t2s, regexp: null };

  it('saves A and then adds B on the same page when storage returns reordered keys', async () => {
    const base = structuredClone(pref.filter);
    const first = { ...base, rules: [ruleA] };
    await expect(updatePreference({ section: 'filter', base, value: first })).resolves.toBe(true);

    // Chromium returns the stored object in a different key order. The page
    // keeps its last submitted value as the baseline and prepends new rules.
    const { chsTags, chtTags, enabled, rules } = pref.filter;
    pref.filter = {
      chsTags,
      chtTags,
      enabled,
      rules: rules.map(({ id, pattern, regexp, target }) => ({ id, pattern, regexp, target })),
    };
    const second = { ...first, rules: [ruleB, ...first.rules] };
    await expect(updatePreference({ section: 'filter', base: first, value: second })).resolves.toBe(true);
    expect(writeStorage).toHaveBeenCalledTimes(2);
    expect(pref.filter).toEqual(second);
  });

  it('ignores key order inside rule objects even when the outer keys are unchanged', async () => {
    pref.filter.rules = [ruleA, ruleB];
    const base = structuredClone(pref.filter);
    const { id, pattern, regexp, target } = ruleB;
    base.rules[1] = { target, regexp, pattern, id };
    const value = { ...base, enabled: !base.enabled };
    await expect(updatePreference({ section: 'filter', base, value })).resolves.toBe(true);
    expect(writeStorage).toHaveBeenCalledExactlyOnceWith({ filter: value });
  });

  it.each(['rules', 'chtTags', 'chsTags'] as const)('rejects a change in %s order without writing', async key => {
    pref.filter.rules = [ruleA, ruleB];
    const base = structuredClone(pref.filter);
    pref.filter[key].reverse();
    const stored = structuredClone(pref.filter);
    const value = { ...base, enabled: !base.enabled };
    await expect(updatePreference({ section: 'filter', base, value })).resolves.toBe(false);
    expect(writeStorage).not.toHaveBeenCalled();
    expect(pref.filter).toEqual(stored);
  });

  it('keeps the first page’s changed target when a second page saves a stale baseline', async () => {
    pref.filter.rules = [ruleA];
    const base = structuredClone(pref.filter);
    const first = { ...base, rules: [{ ...ruleA, target: LangType.t2s }] };
    const second = { ...base, rules: [ruleB, ruleA] };
    const saved = await Promise.all([
      updatePreference({ section: 'filter', base, value: first }),
      updatePreference({ section: 'filter', base, value: second }),
    ]);
    expect(saved).toEqual([true, false]);
    expect(writeStorage).toHaveBeenCalledExactlyOnceWith({ filter: first });
    expect(pref.filter).toEqual(first);
  });
});
