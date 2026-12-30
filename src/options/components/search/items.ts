import { LangType } from 'tongwen-core/dictionaries';
import type { BrowserCapabilities } from '../../../service/browser/capabilities';
import { i18n } from '../../../service/i18n/i18n';
import { optionsCopy } from '../../copy';
import { PageType, type PageState } from '../../hooks/page';

export const normalize = (text: string) => text.trim().normalize('NFKC').toLowerCase();

export function searchItems(capabilities: BrowserCapabilities) {
  const items: { page: PageState; group: string; label: string; text: string }[] = [];
  const copy = optionsCopy();
  const addToGroup = (type: PageType, name: string) => {
    const group = i18n.getMessage(name);
    return (key: string, target = key, keywords = '', tab?: LangType) => {
      const label = i18n.getMessage(key);
      items.push({ page: { type, target, tab }, group, label, text: normalize([group, label, keywords].join(' ')) });
    };
  };

  const general = addToGroup(PageType.general, 'MSG_GENERAL');
  general('MSG_AUTO_CONVERT', 'AutoConvert', [copy.mode, i18n.getMessage('UI_AUTOMATION')].join(' '));
  general('MSG_AUTO_VOCABULARY');
  general('MSG_DETECT_FALLBACK');
  if (capabilities.toolbarClick) general('MSG_BROWSER_ACTION', 'BrowserAction');
  general('MSG_DEFAULT_CONVERT', 'DefaultLanguage');
  general('MSG_DYNAMIC_CONVERT', 'MSG_DYNAMIC_CONVERT', i18n.getMessage('UI_PAGE_BEHAVIOR'));
  general('MSG_UPDATE_LANG');
  general('MSG_DEBUG_MODE', 'MSG_DEBUG_MODE', i18n.getMessage('UI_ADVANCED'));

  if (capabilities.contextMenus) {
    const menu = addToGroup(PageType.menu, 'MSG_MENU');
    for (const key of ['MSG_ENABLE_MENU', 'MSG_WEBPAGE_S2T', 'MSG_WEBPAGE_T2S', 'MSG_TEXTAREA_S2T', 'MSG_TEXTAREA_T2S'])
      menu(key);
  }

  const rules = addToGroup(PageType.filter, 'MSG_DOMAIN_RULE');
  rules('MSG_ENABLE_DOMAIN_RULE');
  rules('MSG_URL_REGEX', 'rule-search', [copy.rules, copy.findRule].join(' '));
  rules('MSG_LANG_CHT', 'cht-tags', i18n.getMessage('MSG_LANG_RULE'));
  rules('MSG_LANG_CHS', 'chs-tags', i18n.getMessage('MSG_LANG_RULE'));

  const words = addToGroup(PageType.word, 'MSG_WORD');
  for (const key of ['MSG_DEFAULT_S2T_CHAR', 'MSG_DEFAULT_S2T_WORD', 'MSG_DEFAULT_T2S_CHAR', 'MSG_DEFAULT_T2S_WORD'])
    words(key);
  const dictionary = [copy.dictionary, copy.findWord].join(' ');
  words('MSG_CUSTOM_S2T', 'word-search', dictionary, LangType.s2t);
  words('MSG_CUSTOM_T2S', 'word-search', dictionary, LangType.t2s);

  const about = addToGroup(PageType.about, 'MSG_ABOUT');
  for (const key of ['MSG_REPOSITORY', 'MSG_ISSUE_REPORT', 'MSG_CHANGELOG', 'MSG_LICENSE']) about(key);
  for (const key of ['MSG_IMPORT', 'MSG_EXPORT', 'MSG_RESET', 'MSG_RESET_ALL'])
    about(key, key, i18n.getMessage('MSG_MAINTAIN_PREF'));

  return items;
}
