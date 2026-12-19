import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../service/storage/storage', () => ({
  getStorage: vi.fn(async () => ({
    filter: {
      enabled: false,
      rules: [],
      chtTags: ['zh-hant', 'zh-tw', 'zh-hk', 'zh-mo'],
      chsTags: ['zh', 'zh-cn', 'zh-hans', 'zh-sg'],
    },
  })),
}));
import type { PrefFilter } from '../../preference/types/v2';
import { TEXT_SAMPLE_LIMIT } from '../../preference/zh-sample';
import { ZhType } from '../../service/tabs/tabs.constant';
import { getDetectLanguage } from './get-detect-lang';

const createFilter = (chtTags: string[], chsTags: string[]): PrefFilter => ({
  enabled: false,
  rules: [],
  chtTags,
  chsTags,
});

describe('getDetectLanguage', () => {
  beforeEach(() => {
    document.documentElement.lang = '';
    document.head.innerHTML = '';
    document.body.textContent = '';
  });

  it('detects Simplified Chinese from the document language', async () => {
    document.documentElement.lang = 'zh-CN';
    await expect(getDetectLanguage()).resolves.toBe(ZhType.hans);
  });

  it('detects Traditional Chinese from an extended language tag', async () => {
    document.documentElement.lang = 'zh-Hant-TW';
    await expect(getDetectLanguage()).resolves.toBe(ZhType.hant);
  });

  it('supports custom language tags', async () => {
    document.documentElement.lang = 'ja-JP';
    await expect(getDetectLanguage(createFilter(['ja'], []))).resolves.toBe(ZhType.hant);
  });

  it('falls back to the content-language metadata tag', async () => {
    document.head.innerHTML = '<meta http-equiv="content-language" content="zh-HK">';
    await expect(getDetectLanguage()).resolves.toBe(ZhType.hant);
  });

  it('returns und when no reliable language hint exists', async () => {
    await expect(getDetectLanguage()).resolves.toBe(ZhType.und);
  });

  it('samples page text when the language tag is missing or generic', async () => {
    document.body.textContent = '这是一个简体中文测试页面，电脑网络显示汉字转换。';
    await expect(getDetectLanguage()).resolves.toBe(ZhType.hans);

    document.documentElement.lang = 'zh';
    document.body.textContent = '這是一個簡體中文測試頁面，電腦網絡顯示漢字轉換。';
    await expect(getDetectLanguage()).resolves.toBe(ZhType.hant);
  });

  it('does not sample an explicit non-Chinese language tag', async () => {
    document.documentElement.lang = 'en';
    document.body.textContent = '这是一个简体中文测试页面，电脑网络显示汉字转换。';
    await expect(getDetectLanguage()).resolves.toBe(ZhType.und);
  });

  it('stops reading text at the language sample boundary, even across elements', async () => {
    document.body.innerHTML =
      '<span>简</span><!--体--><span>' + 'a'.repeat(TEXT_SAMPLE_LIMIT - 3) + '体</span><b>测</b><i>试</i>';
    const beyond = vi.spyOn(document.querySelector('i')!.firstChild!, 'nodeValue', 'get');
    await expect(getDetectLanguage()).resolves.toBe(ZhType.hans);
    expect(beyond).not.toHaveBeenCalled();
    beyond.mockRestore();
    document.querySelector('b')!.textContent = 'a测';
    await expect(getDetectLanguage()).resolves.toBe(ZhType.und);
  });
});
