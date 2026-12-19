import { browser } from '../service/browser';

const zhTW = {
  page: '轉換目前網頁',
  s2t: '轉為繁體',
  t2s: '轉為簡體',
  auto: '自動判斷方向',
  defaults: '網頁預設值',
  autoConvert: '自動轉換',
  off: '關閉',
  alwaysTraditional: '一律轉繁體',
  alwaysSimplified: '一律轉簡體',
  detectTraditional: '偵測後轉繁體',
  detectSimplified: '偵測後轉簡體',
  dynamic: '轉換動態內容',
  settings: '設定與詞庫',
  converting: '正在轉換…',
  traditional: '已轉為繁體。',
  simplified: '已轉為簡體。',
  noTab: '請先在 Safari 開啟網頁。',
  conversionError: '無法轉換。請允許此延伸功能存取目前網站，再重新整理網頁。Safari 系統頁面不支援轉換。',
  settingsError: '無法開啟設定。請在 Safari 重新開啟延伸功能。',
  loadError: '無法讀取設定。請重新開啟面板。',
  saved: '已儲存，下次載入網頁時生效。',
  saveError: '無法儲存設定，請再試一次。',
};

type Messages = typeof zhTW;

const translations = {
  'zh-TW': zhTW,
  'zh-HK': {
    ...zhTW,
    defaults: '網頁預設',
    conversionError: '無法轉換。請先允許此擴充功能存取目前網站，再重新載入網頁。Safari 系統頁面不支援轉換。',
    settingsError: '無法開啟設定。請在 Safari 重新開啟擴充功能。',
  },
  'zh-CN': {
    page: '转换当前网页',
    s2t: '转为繁体',
    t2s: '转为简体',
    auto: '自动判断方向',
    defaults: '网页默认设置',
    autoConvert: '自动转换',
    off: '关闭',
    alwaysTraditional: '始终转为繁体',
    alwaysSimplified: '始终转为简体',
    detectTraditional: '检测后转为繁体',
    detectSimplified: '检测后转为简体',
    dynamic: '转换动态内容',
    settings: '设置与词库',
    converting: '正在转换…',
    traditional: '已转为繁体。',
    simplified: '已转为简体。',
    noTab: '请先在 Safari 中打开网页。',
    conversionError: '无法转换。请允许此扩展访问当前网站，然后刷新网页。Safari 系统页面不支持转换。',
    settingsError: '无法打开设置。请在 Safari 中重新打开扩展。',
    loadError: '无法读取默认设置。请重新打开面板。',
    saved: '已保存，下次加载网页时生效。',
    saveError: '无法保存设置，请重试。',
  },
  en: {
    page: 'Convert this page',
    s2t: 'Traditional',
    t2s: 'Simplified',
    auto: 'Auto-detect direction',
    defaults: 'Defaults for new pages',
    autoConvert: 'Auto-convert',
    off: 'Off',
    alwaysTraditional: 'To Traditional',
    alwaysSimplified: 'To Simplified',
    detectTraditional: 'Detect → Traditional',
    detectSimplified: 'Detect → Simplified',
    dynamic: 'Convert dynamic content',
    settings: 'Settings & dictionaries',
    converting: 'Converting…',
    traditional: 'Converted to Traditional Chinese.',
    simplified: 'Converted to Simplified Chinese.',
    noTab: 'Open a webpage in Safari first.',
    conversionError:
      'Allow this extension to access the site, then reload the page. Safari system pages can’t be converted.',
    settingsError: 'Can’t open settings. Reopen the extension in Safari.',
    loadError: 'Can’t load your defaults. Reopen this panel.',
    saved: 'Saved. Changes apply on the next page load.',
    saveError: 'Can’t save settings. Please try again.',
  },
} satisfies Record<string, Messages>;

const getLocale = (): keyof typeof translations => {
  let language: string | undefined;
  try {
    language = browser.i18n?.getUILanguage?.();
  } catch {
    // Some Safari versions only expose the browser's preferred languages.
  }
  for (const candidate of [language, ...navigator.languages, navigator.language]) {
    const parts = candidate?.toLowerCase().split(/[-_]/);
    if (parts?.[0] === 'en') return 'en';
    if (parts?.[0] !== 'zh') continue;
    if (parts.includes('hans')) return 'zh-CN';
    if (parts.includes('hk') || parts.includes('mo')) return 'zh-HK';
    if (!parts.includes('hant') && (parts.includes('cn') || parts.includes('sg'))) return 'zh-CN';
    return 'zh-TW';
  }
  return 'en';
};

export const localizePopup = (): Messages => {
  const locale = getLocale();
  const messages = translations[locale];
  document.documentElement.lang = locale;
  document.querySelectorAll<HTMLElement>('[data-i18n]').forEach(element => {
    element.textContent = messages[element.dataset.i18n as keyof Messages];
  });
  return messages;
};
