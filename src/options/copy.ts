const messages = {
  en: {
    search: 'Search settings',
    mode: 'Conversion mode',
    dictionary: 'Dictionary',
    clear: 'Clear search',
    none: 'No matches. Try another search.',
    rules: 'Website rules',
    findRule: 'Find a site or direction',
    findWord: 'Find a source or replacement',
    matches: 'Matches',
    pending: 'Unsaved changes',
    menuHelp: 'Choose the commands shown when you right-click. Changes save automatically.',
  },
  zh_CN: {
    search: '搜索设置',
    mode: '转换方式',
    dictionary: '词库',
    clear: '清除搜索',
    none: '没有匹配结果，请尝试其他关键词。',
    rules: '网站规则',
    findRule: '搜索域名、正则表达式或转换方向',
    findWord: '搜索原文或替换文字',
    matches: '匹配项',
    pending: '更改尚未保存',
    menuHelp: '选择要在右键菜单中显示的命令。更改会自动保存。',
  },
  zh_HK: {
    search: '搜尋設定',
    clear: '清除搜尋',
    none: '找不到相符項目，請試試其他關鍵字。',
    mode: '轉換方式',
    dictionary: '詞庫',
    rules: '網站規則',
    findRule: '搜尋網域、正規表示式或轉換方向',
    findWord: '搜尋原文或替換文字',
    matches: '相符項目',
    pending: '變更尚未儲存',
    menuHelp: '選擇右鍵選單顯示的指令。變更會即時儲存。',
  },
  zh_TW: {
    search: '搜尋設定',
    clear: '清除搜尋',
    none: '找不到相符的項目，請嘗試其他關鍵字。',
    mode: '轉換方式',
    dictionary: '詞庫',
    rules: '網站規則',
    findRule: '搜尋網域、正規表示式或轉換方向',
    findWord: '搜尋原文或取代文字',
    matches: '相符項目',
    pending: '變更尚未儲存',
    menuHelp: '選擇要在右鍵選單中顯示的指令。變更會自動儲存。',
  },
};

export function optionsCopy(language = document.documentElement.lang || navigator.language) {
  const [lang, ...parts] = language.toLowerCase().split(/[-_]/);
  if (lang !== 'zh') return messages.en;
  if (parts.some(part => ['cn', 'sg', 'hans'].includes(part))) return messages.zh_CN;
  if (parts.some(part => ['hk', 'mo'].includes(part))) return messages.zh_HK;
  return messages.zh_TW;
}
