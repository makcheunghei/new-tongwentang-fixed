import type { Converter } from 'tongwen-core';
import { LangType, type DicObj } from 'tongwen-core/dictionaries';
import type { PrefWord } from '../../preference/types/v2';
import { browser } from '../../service/browser';
import { bgGetPref } from '../state/storage';
import { compileDictionary, convert } from './dictionary';

const dictCache = new Map<string, Promise<DicObj>>();

const getDict = (dir: LangType, type: 'char' | 'phrase'): Promise<DicObj> => {
  const path = `dictionaries/${dir}-${type}.min.json`;
  const cached = dictCache.get(path);
  if (cached) return cached;

  const request = fetch(browser.runtime.getURL(path))
    .then(response => {
      if (!response.ok) throw new Error(`Unable to load dictionary ${path}: HTTP ${response.status}`);
      return response.json() as Promise<DicObj>;
    })
    .catch(error => {
      dictCache.delete(path);
      throw error;
    });
  dictCache.set(path, request);
  return request;
};

const createCache = () => {
  const dictionaries: Partial<Record<LangType, ReturnType<typeof compileDictionary>>> = {};
  const pending = new Map<LangType | undefined, Promise<Converter>>();
  const converter: Converter = {
    char: (target, text) => convert(dictionaries[target]!, text, false),
    phrase: (target, text) => convert(dictionaries[target]!, text, true),
    set(src) {
      dictionaries.s2t = compileDictionary(src.s2t);
      dictionaries.t2s = compileDictionary(src.t2s);
    },
  };
  return { dictionaries, pending, converter };
};

type Vocabulary = 'standard' | 'preserve';

const createRevision = () => {
  let word: Promise<PrefWord> | undefined;
  const getWord = () =>
    (word ??= bgGetPref().then(
      pref => pref.word,
      error => {
        word = undefined;
        throw error;
      },
    ));
  return { standard: createCache(), preserve: createCache(), getWord };
};

let revision = createRevision();

export const resetConverter = (): void => {
  revision = createRevision();
};

// Keep contextual spellings such as 头发 → 頭髮 only when each position
// represents the same character in simplified form. 固件 → 韌體 fails this test.
const spellingOnly = (source: DicObj, simplified: DicObj): DicObj =>
  Object.fromEntries(
    Object.entries(source).filter(([key, value]) => {
      if (key.length !== value.length) return false;
      for (let i = 0; i < key.length; i++) {
        if ((simplified[key[i]] ?? key[i]) !== (simplified[value[i]] ?? value[i])) return false;
      }
      return true;
    }),
  );

const loadSources = async (target: LangType, word: PrefWord, vocabulary: Vocabulary): Promise<DicObj[]> => {
  const enabled = word.default[target];
  // Both files can contain single-code-unit keys, even in char mode.
  const [chars, phrases, simplified] = await Promise.all([
    enabled.char ? getDict(target, 'char') : {},
    enabled.phrase ? getDict(target, 'phrase') : {},
    vocabulary === 'preserve' ? getDict(LangType.t2s, 'char') : undefined,
  ]);
  const custom = word.custom[target];
  return simplified
    ? [chars, spellingOnly(phrases, simplified), spellingOnly(custom, simplified)]
    : [chars, phrases, custom];
};

const prepare = (current: typeof revision, vocabulary: Vocabulary, target?: LangType): Promise<Converter> => {
  const cache = current[vocabulary];
  const ready =
    target === undefined
      ? Promise.all([getConverter(LangType.s2t, vocabulary), getConverter(LangType.t2s, vocabulary)])
      : current
          .getWord()
          .then(word => (current === revision ? loadSources(target, word, vocabulary) : undefined))
          .then(sources => {
            if (sources && current === revision) cache.dictionaries[target] = compileDictionary(sources);
          });

  // A preference change can overtake a fetch. Neither a stale result nor a
  // failure from the retired revision should escape or evict the new request.
  return ready.then(
    () => (current === revision ? cache.converter : getConverter(target, vocabulary)),
    error => {
      if (current !== revision) return getConverter(target, vocabulary);
      cache.pending.delete(target);
      throw error;
    },
  );
};

// A specified target only prepares that direction. Clipboard callers omit it
// and retain the original two-direction Converter interface.
type PreparedConverter<T extends LangType> = Pick<Converter, 'set'> &
  Record<'char' | 'phrase', (target: T, text: string) => string>;

export const getConverter = <T extends LangType = LangType>(
  target?: T,
  vocabulary: Vocabulary = 'standard',
): Promise<PreparedConverter<T>> => {
  if (target !== undefined && target !== LangType.s2t && target !== LangType.t2s) {
    return Promise.reject(new TypeError('Unknown conversion target'));
  }
  const cached = revision[vocabulary].pending.get(target);
  if (cached) return cached;
  const request = prepare(revision, vocabulary, target);
  revision[vocabulary].pending.set(target, request);
  return request;
};
