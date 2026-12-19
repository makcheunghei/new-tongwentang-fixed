import type { DicObj } from 'tongwen-core/dictionaries';

interface Phrase {
  key: string;
  value: string;
  variants?: Map<string, string>;
}

interface Dictionary {
  codes: Uint32Array;
  single: (string | undefined)[];
  pairs: Map<number, Phrase[]>;
  hasAsciiKey: boolean;
}

// A slot addresses one of up to 65,536 replacements (0 means no match).
// One extra bit lets us skip the pair lookup for most characters.
const PHRASE_START = 1 << 17;
const SINGLE_MASK = PHRASE_START - 1;
const nonAscii = /[\u0080-\uffff]/;

// tongwen-core groups by UTF-16 length, even for astral characters. Pack the
// two code units into one key so a lookup doesn't allocate a substring.
const pair = (first: number, second: number) => (first << 16) | second;

// Keep one candidate per length. Only collisions need an additional map,
// even if thousands of custom phrases start with the same two characters.
const addPhrase = (pairs: Dictionary['pairs'], key: string, value: string) => {
  const index = pair(key.charCodeAt(0), key.charCodeAt(1));
  const bucket = pairs.get(index);
  if (!bucket) {
    pairs.set(index, [{ key, value }]);
    return;
  }
  const existing = bucket.find(phrase => phrase.key.length === key.length);
  if (!existing) bucket.push({ key, value });
  else if (existing.key !== key) {
    const variants = (existing.variants ??= new Map([[existing.key, existing.value]]));
    if (!variants.has(key)) variants.set(key, value);
  }
};

export const compileDictionary = (sources: DicObj[]): Dictionary => {
  const codes = new Uint32Array(0x10000);
  const single: (string | undefined)[] = [undefined];
  const pairs = new Map<number, Phrase[]>();
  let hasAsciiKey = false;

  // Visit overrides first. A custom entry wins for the same key, but a longer
  // built-in phrase still wins over a shorter custom one.
  for (let i = sources.length - 1; i >= 0; i--) {
    const source = sources[i];
    for (const key of Object.keys(source)) {
      // Neither key survives the original plain-object merge and lookup.
      if (!key || key === '__proto__') continue;
      const first = key.charCodeAt(0);
      if (first < 128 && !nonAscii.test(key)) hasAsciiKey = true;
      if (key.length === 1) {
        if (!(codes[first] & SINGLE_MASK)) {
          codes[first] |= single.length;
          single.push(source[key] || undefined);
        }
      } else {
        codes[first] |= PHRASE_START;
        addPhrase(pairs, key, source[key]);
      }
    }
  }

  for (const bucket of pairs.values()) {
    if (bucket.length > 1) bucket.sort((a, b) => b.key.length - a.key.length);
  }
  return { codes, single, pairs, hasAsciiKey };
};

export const convert = (dictionary: Dictionary, text: string, phrases: boolean): string => {
  if (typeof text !== 'string' || !text.trim()) return '';
  const { codes, single, pairs, hasAsciiKey } = dictionary;
  if (text.length === 1) return single[codes[text.charCodeAt(0)] & SINGLE_MASK] ?? text;
  if (!hasAsciiKey && text.length >= 64 && !nonAscii.test(text)) return text;

  let result = '';
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const first = text.charCodeAt(i);
    const code = codes[first];
    if (!code) continue;
    let value = single[code & SINGLE_MASK];
    let length = 1;
    if (phrases && code & PHRASE_START && i + 1 < text.length) {
      const bucket = pairs.get(pair(first, text.charCodeAt(i + 1)));
      if (bucket) {
        for (let j = 0; j < bucket.length; j++) {
          const phrase = bucket[j];
          const size = phrase.key.length;
          if (i + size > text.length) continue;
          if (phrase.variants) {
            const match = phrase.variants.get(text.slice(i, i + size));
            if (match === undefined) continue;
            value = match;
          } else {
            if (size > 2 && !text.startsWith(phrase.key, i)) continue;
            value = phrase.value;
          }
          length = size;
          break;
        }
      }
    }
    // Preserve the original string for misses, and copy unchanged runs once.
    // Empty phrase replacements consume their key. Empty single ones fall back.
    if (value === undefined) continue;
    if (i > start) result += text.slice(start, i);
    result += value;
    i += length - 1;
    start = i + 1;
  }
  return start === 0 ? text : result + text.slice(start);
};
