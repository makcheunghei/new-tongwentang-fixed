import { LangType } from 'tongwen-core/dictionaries';
import type { AutoConvertOpt, PrefGeneral } from '../preference/types/v2';
import { browser } from '../service/browser';
import { dispatchCtAction } from '../service/runtime/content';
import { updatePreference } from '../service/storage/preference-update';
import { getStorage } from '../service/storage/storage';
import { ZhType } from '../service/tabs/tabs.constant';
import { localizePopup } from './messages';

const messages = localizePopup();
const status = document.querySelector<HTMLElement>('#status')!;
const buttons = Array.from(document.querySelectorAll<HTMLButtonElement>('.actions button'));

const report = (region: HTMLElement, text: string, error = false) => {
  region.toggleAttribute('data-error', error);
  region.textContent = text;
};

// Disabling a native control can move focus to the body. Respect focus moved by the user.
const restoreFocus = (control: Element | null) => {
  if (document.activeElement === document.body && control instanceof HTMLElement) control.focus();
};

const detectDirection = async (tabId: number): Promise<LangType> => {
  const kind = await dispatchCtAction({ type: 'ZhType', payload: undefined }, tabId, 0);
  if (kind === ZhType.hans) return LangType.s2t;
  if (kind === ZhType.hant) return LangType.t2s;
  return (await getStorage('general')).general.defaultTarget;
};

const run = async (target: LangType | 'auto'): Promise<void> => {
  const focused = document.activeElement;
  buttons.forEach(button => {
    button.disabled = true;
  });
  report(status, messages.converting);
  try {
    const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
    if (tab?.id == null) return report(status, messages.noTab, true);
    const direction = target === 'auto' ? await detectDirection(tab.id) : target;
    await dispatchCtAction({ type: 'Webpage', payload: direction }, tab.id);
    report(status, direction === LangType.s2t ? messages.traditional : messages.simplified);
  } catch {
    report(status, messages.conversionError, true);
  } finally {
    buttons.forEach(button => {
      button.disabled = false;
    });
    restoreFocus(focused);
  }
};

const openSettings = async () => {
  try {
    await browser.runtime.openOptionsPage();
  } catch {
    try {
      await browser.tabs.create({ url: browser.runtime.getURL('options.html') });
    } catch {
      report(status, messages.settingsError, true);
    }
  }
};

const mountQuickSettings = async () => {
  const fields = document.querySelector('fieldset')!;
  const mode = document.querySelector<HTMLSelectElement>('#auto-convert')!;
  const selected = document.querySelector<HTMLElement>('#selected-mode')!;
  const dynamic = document.querySelector<HTMLInputElement>('#spa-mode')!;
  const feedback = document.querySelector<HTMLElement>('#preference-status')!;
  let saved: Pick<PrefGeneral, 'autoConvert' | 'spaMode'>;
  const showSelection = () => {
    selected.textContent = mode.selectedOptions[0]?.textContent ?? '';
  };
  const render = () => {
    mode.value = saved.autoConvert;
    showSelection();
    dynamic.checked = saved.spaMode;
  };
  try {
    const { general } = await getStorage('general');
    saved = general;
    render();
    if (!mode.value || typeof saved.spaMode !== 'boolean') throw new Error('MISSING_PREFERENCES');
    fields.disabled = false;
  } catch {
    report(feedback, messages.loadError, true);
    return;
  }

  const save = async (patch: Partial<typeof saved>) => {
    const focused = document.activeElement;
    fields.disabled = true;
    report(feedback, '');
    try {
      if (!(await updatePreference({ section: 'general', patch }))) throw new Error('SAVE_FAILED');
      saved = { ...saved, ...patch };
      report(feedback, messages.saved);
    } catch {
      render();
      report(feedback, messages.saveError, true);
    } finally {
      fields.disabled = false;
      restoreFocus(focused);
    }
  };
  mode.addEventListener('change', () => {
    showSelection();
    void save({ autoConvert: mode.value as AutoConvertOpt });
  });
  dynamic.addEventListener('change', () => void save({ spaMode: dynamic.checked }));
};

document.querySelector('#s2t')!.addEventListener('click', () => void run(LangType.s2t));
document.querySelector('#t2s')!.addEventListener('click', () => void run(LangType.t2s));
document.querySelector('#auto')!.addEventListener('click', () => void run('auto'));
document.querySelector('#settings')!.addEventListener('click', () => void openSettings());

document.body.addEventListener('keydown', event => {
  if (
    event.defaultPrevented ||
    event.isComposing ||
    event.repeat ||
    !event.altKey ||
    event.ctrlKey ||
    event.metaKey ||
    event.shiftKey
  )
    return;
  if (
    event.target instanceof HTMLElement &&
    (event.target.isContentEditable || event.target.closest('input, select, textarea'))
  )
    return;
  // On Apple keyboards Option can change event.key to a symbol, e.g. ¡ for Option+1.
  const digit = /^Digit([1-3])$/.exec(event.code)?.[1] ?? event.key;
  const button = buttons.find(item => item.getAttribute('aria-keyshortcuts') === `Alt+${digit}`);
  if (!button) return;
  event.preventDefault();
  button.click();
});

void mountQuickSettings();
