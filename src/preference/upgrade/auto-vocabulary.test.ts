import { describe, expect, it } from 'vitest';
import { BrowserType } from '../../service/types';
import { getDefaultPref } from '../default';
import type { PrefGeneral } from '../types/v2';
import { safeUpgradePref, validatePref } from '.';

describe('automatic vocabulary preference', () => {
  it('accepts older settings without a reset or an import repair prompt', () => {
    const legacy = getDefaultPref();
    expect(legacy.general.autoVocabulary).toBe(false);
    delete (legacy.general as Partial<PrefGeneral>).autoVocabulary;
    legacy.general.autoConvert = 'ds2t';
    legacy.filter.rules = [{ id: 'example-rule', pattern: 'example.org', target: 'disabled', regexp: null }];
    legacy.word.custom.s2t = { 固件: '韌體' };
    const holder = validatePref(BrowserType.GC)(legacy);
    expect(holder.invalid).toBeFalsy();
    expect(safeUpgradePref(BrowserType.GC, holder.value())).toEqual({
      ...legacy,
      general: { ...legacy.general, autoVocabulary: false },
    });
  });

  it('retains an explicit opt-in after export, import and restart', () => {
    const pref = getDefaultPref();
    pref.general.autoVocabulary = true;
    const holder = validatePref(BrowserType.GC)(JSON.parse(JSON.stringify(pref)));
    expect(safeUpgradePref(BrowserType.GC, holder.value())).toEqual(pref);
  });
});
