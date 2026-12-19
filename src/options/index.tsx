import { createRoot } from 'react-dom/client';
import { browser } from '../service/browser';
import { getBrowserCapabilities } from '../service/browser/capabilities';
import { i18n } from '../service/i18n/i18n';
import { Settings } from './Settings';

document.documentElement.lang = browser.i18n.getUILanguage?.() || navigator.language;
document.title = i18n.getMessage('MSG_EXT_NAME');

void getBrowserCapabilities().then(capabilities => {
  createRoot(document.querySelector('#app')!).render(<Settings capabilities={capabilities} />);
});
