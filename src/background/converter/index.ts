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

const createRevision = () => {
  const dictionaries: Partial<Record<LangType, ReturnType<typeof compileDictionary>>> = {};
  const pending = new Map<LangType | undefined, Promise<Converter>>();
  let word: Promise<PrefWord> | undefined;
  const getWord = () =>
    (word ??= bgGetPref().then(
      pref => pref.word,
      error => {
        word = undefined;
        throw error;
      },
    ));
  const converter: Converter = {
    char: (target, text) => convert(dictionaries[target]!, text, false),
    phrase: (target, text) => convert(dictionaries[target]!, text, true),
    set(src) {
      dictionaries.s2t = compileDictionary(src.s2t);
      dictionaries.t2s = compileDictionary(src.t2s);
    },
  };
  return { dictionaries, pending, converter, getWord };
};

let revision = createRevision();

export const resetConverter = (): void => {
  revision = createRevision();
};

const loadSources = (target: LangType, word: PrefWord): Promise<DicObj[]> => {
  const enabled = word.default[target];
  // Both files can contain single-code-unit keys, even in char mode.
  return Promise.all([
    enabled.char ? getDict(target, 'char') : {},
    enabled.phrase ? getDict(target, 'phrase') : {},
    word.custom[target],
  ]);
};

const prepare = (current: typeof revision, target?: LangType): Promise<Converter> => {
  const ready =
    target === undefined
      ? Promise.all([getConverter(LangType.s2t), getConverter(LangType.t2s)])
      : current
          .getWord()
          .then(word => (current === revision ? loadSources(target, word) : undefined))
          .then(sources => {
            if (sources && current === revision) current.dictionaries[target] = compileDictionary(sources);
          });

  // A preference change can overtake a fetch. Neither a stale result nor a
  // failure from the retired revision should escape or evict the new request.
  return ready.then(
    () => (current === revision ? current.converter : getConverter(target)),
    error => {
      if (current !== revision) return getConverter(target);
      current.pending.delete(target);
      throw error;
    },
  );
};

// A specified target only prepares that direction. Clipboard callers omit it
// and retain the original two-direction Converter interface.
type PreparedConverter<T extends LangType> = Pick<Converter, 'set'> &
  Record<'char' | 'phrase', (target: T, text: string) => string>;

export const getConverter = <T extends LangType = LangType>(target?: T): Promise<PreparedConverter<T>> => {
  if (target !== undefined && target !== LangType.s2t && target !== LangType.t2s) {
    return Promise.reject(new TypeError('Unknown conversion target'));
  }
  const cached = revision.pending.get(target);
  if (cached) return cached;
  const request = prepare(revision, target);
  revision.pending.set(target, request);
  return request;
};
