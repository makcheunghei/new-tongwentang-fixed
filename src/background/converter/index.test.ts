// @vitest-environment node
import { LangType } from 'tongwen-core/dictionaries';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getDefaultPref } from '../../preference/default';

const { bgGetPref } = vi.hoisted(() => ({ bgGetPref: vi.fn() }));
vi.mock('../state/storage', () => ({ bgGetPref }));
vi.mock('../../service/browser', () => ({ browser: { runtime: { getURL: (path: string) => path } } }));

const files = {
  'dictionaries/s2t-char.min.json': { 软: '軟', 硬: '硬' },
  'dictionaries/s2t-phrase.min.json': { 软件: '軟體', 软: '柔' },
  'dictionaries/t2s-char.min.json': { 軟: '软' },
  'dictionaries/t2s-phrase.min.json': { 軟體: '软件' },
};
const fetchFile = vi.fn(async (path: keyof typeof files) => Response.json(files[path]));
const { s2t, t2s } = LangType;
let pref: ReturnType<typeof getDefaultPref>;

beforeEach(() => {
  vi.resetModules();
  pref = getDefaultPref();
  bgGetPref.mockReset().mockResolvedValue(pref);
  vi.stubGlobal('fetch', fetchFile.mockReset());
});

afterEach(() => vi.unstubAllGlobals());

describe('converter loading', () => {
  it('shares concurrent requests and prepares only the requested directions', async () => {
    const { getConverter } = await import('.');
    const first = await Promise.all(Array.from({ length: 20 }, () => getConverter(s2t)));
    expect(first.every(item => item === first[0])).toBe(true);
    expect(first[0].char(s2t, '软件')).toBe('柔件');
    expect(first[0].phrase(s2t, '软件')).toBe('軟體');
    expect(fetchFile.mock.calls.flat().sort()).toEqual(Object.keys(files).slice(0, 2));

    const [both, reverse] = await Promise.all([getConverter(), getConverter(t2s)]);
    expect(both.phrase(s2t, '软件')).toBe('軟體');
    expect(reverse.phrase(t2s, '軟體')).toBe('软件');
    expect(both.char(t2s, '軟體')).toBe('软體');
    expect(fetchFile.mock.calls.flat().sort()).toEqual(Object.keys(files));
    expect(bgGetPref).toHaveBeenCalledOnce();
    both.set({ s2t: [{ 软件: '更新' }], t2s: [] });
    expect(both.phrase(s2t, '软件')).toBe('更新');
    expect(both.char(t2s, '軟體')).toBe('軟體');
  });

  it('retries a failed preference read and refuses unknown dictionary directions', async () => {
    const { getConverter } = await import('.');
    await expect(getConverter('other' as LangType)).rejects.toThrow(TypeError);
    bgGetPref.mockRejectedValueOnce(new Error('storage'));
    await expect(getConverter()).rejects.toThrow('storage');
    expect(fetchFile).not.toHaveBeenCalled();
    expect((await getConverter()).phrase(t2s, '軟體')).toBe('软件');
    expect(bgGetPref).toHaveBeenCalledTimes(2);
  });

  it('reuses loaded files across changes without leaking custom entries or disabled defaults', async () => {
    const { getConverter, resetConverter } = await import('.');
    pref.word.custom.s2t = { 软件: '自訂', 软: '字' };
    const initial = await getConverter(s2t);
    expect(initial.phrase(s2t, '软件')).toBe('自訂');
    expect(initial.char(s2t, '软件')).toBe('字件');

    pref.word.custom.s2t = {};
    pref.word.default.s2t.phrase = false;
    resetConverter();
    expect((await getConverter(s2t)).phrase(s2t, '软件')).toBe('軟件');
    pref.word.default.s2t.char = false;
    pref.word.custom.s2t = { 件: '件二' };
    resetConverter();
    expect((await getConverter(s2t)).phrase(s2t, '软件')).toBe('软件二');
    expect(fetchFile).toHaveBeenCalledTimes(2);
  });

  it('evicts failed HTTP and JSON requests without discarding successful downloads', async () => {
    const { getConverter } = await import('.');
    fetchFile.mockResolvedValueOnce(new Response(null, { status: 503 }));
    await expect(getConverter(s2t)).rejects.toThrow(/s2t-char.*503/);
    fetchFile.mockResolvedValueOnce(new Response('{'));
    await expect(getConverter(s2t)).rejects.toThrow(SyntaxError);
    expect((await getConverter(s2t)).phrase(s2t, '软件')).toBe('軟體');
    expect(fetchFile.mock.calls.filter(([path]) => path.includes('phrase'))).toHaveLength(1);
    expect(fetchFile).toHaveBeenCalledTimes(4);
  });

  it.each([200, 503])('rejoins the current revision after a stale HTTP %i response', async status => {
    const { getConverter, resetConverter } = await import('.');
    let release!: (response: Response) => void;
    const pending = new Promise<Response>(resolve => (release = resolve));
    const started = new Promise<void>(resolve => {
      fetchFile.mockImplementationOnce(() => {
        resolve();
        return pending;
      });
    });
    const stale = getConverter(s2t);
    await started;
    pref.word = {
      default: { ...pref.word.default, s2t: { char: false, phrase: false } },
      custom: { ...pref.word.custom, s2t: { 软件: '新版' } },
    };
    resetConverter();
    const current = await getConverter(s2t);
    release(Response.json({ 软: '舊' }, { status }));
    expect(await stale).toBe(current);
    expect((await getConverter(s2t)).phrase(s2t, '软件')).toBe('新版');
    expect(fetchFile).toHaveBeenCalledTimes(2);
  });
});
