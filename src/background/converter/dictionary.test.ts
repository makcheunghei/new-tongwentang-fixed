import { createConverterMap } from 'tongwen-core';
import { LangType, type DicObj } from 'tongwen-core/dictionaries';
import { describe, expect, it } from 'vitest';
import s2tChar from '../../../node_modules/tongwen-dict/dist/s2t-char.min.json';
import s2tPhrase from '../../../node_modules/tongwen-dict/dist/s2t-phrase.min.json';
import t2sChar from '../../../node_modules/tongwen-dict/dist/t2s-char.min.json';
import t2sPhrase from '../../../node_modules/tongwen-dict/dist/t2s-phrase.min.json';
import { compileDictionary, convert } from './dictionary';

const sources = { s2t: [s2tChar, s2tPhrase], t2s: [t2sChar, t2sPhrase] };
const reference = createConverterMap(sources);

describe('dictionary compatibility with tongwen-core', () => {
  it.each([LangType.s2t, LangType.t2s])('matches every %s key individually and in context', target => {
    const dictionary = compileDictionary(sources[target]);
    const keys = sources[target].flatMap(source => Object.keys(source));
    const texts = keys.flatMap(key => [key, `前😀${key}後${key.slice(0, -1)}`]);
    for (const mode of ['char', 'phrase'] as const) {
      expect(texts.map(text => convert(dictionary, text, mode === 'phrase'))).toEqual(
        texts.map(text => reference[mode](target, text)),
      );
    }
  });

  it('applies overrides to identical keys and still picks the longest match', () => {
    const dictionary = compileDictionary([
      { 甲: '字', 甲乙: '詞', 甲乙丙丁: '最長' },
      { 甲: '第二', 甲乙: '第二詞', 甲乙戊: '旁支' },
      { 甲: '自訂', 甲乙: '短', 甲乙丙: '中' },
    ]);
    expect(convert(dictionary, '甲乙丙丁甲乙丙甲乙戊甲乙甲', true)).toBe('最長中旁支短自訂');
    expect(convert(dictionary, '甲乙丙', false)).toBe('自訂乙丙');
    expect(convert(dictionary, '甲乙己甲己', true)).toBe('短己自訂己');
  });

  it('disambiguates many same-length keys with a common prefix and falls back on misses', () => {
    const defaults = Object.fromEntries(Array.from({ length: 1000 }, (_, i) => [`詞條${1000 + i}`, String(i)]));
    const dictionary = compileDictionary([
      { ...defaults, 詞條: '短', 詞條1500號: '長' },
      { 詞條1000: '', 詞條1500: '中', 詞條1999: '末' },
    ]);
    expect(convert(dictionary, '詞條1500號詞條1500詞條1999詞條1000詞條1174詞條9999', true)).toBe('長中末174短9999');
  });

  it('preserves UTF-16 matching, whitespace, ASCII keys, and empty replacements', () => {
    const custom: DicObj = {
      '': 'unused',
      甲: '',
      乙丙: '',
      '😀': '笑',
      '𠀀甲': '字',
      '😀丙': '長',
      a: 'A',
      '\t ': '間距',
      USB: '自訂',
      constructor: '建構',
      ['__proto__']: 'ignored',
      '\uffff\uffff': '末',
    };
    const list = [{ 甲: '甲一', 乙丙: '丙二' }, custom];
    const original = createConverterMap({ s2t: list, t2s: [] });
    const dictionary = compileDictionary(list);
    const texts = [
      '',
      '\t \n\u3000',
      '\t 甲乙丙甲 ',
      '𠀀甲😀丙😀\ud800乙\udc00',
      'a'.repeat(128) + 'USB',
      'constructor__proto__',
      '\uffff\uffff',
    ];
    for (const mode of ['char', 'phrase'] as const) {
      expect(texts.map(text => convert(dictionary, text, mode === 'phrase'))).toEqual(
        texts.map(text => original[mode](LangType.s2t, text)),
      );
    }
  });
});
