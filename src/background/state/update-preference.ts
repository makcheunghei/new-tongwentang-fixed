import { browser } from '../../service/browser';
import { getDefaultPref } from '../../preference/default';
import type { PreferenceUpdate } from '../../service/storage/preference-update';
import { serializeStorageMutation } from '../../service/storage/mutation-queue';
import { getStorage, writeStorage as setStorage } from '../../service/storage/storage';

const isJsonObject = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

// Storage can reorder object keys. Array positions still determine rule priority.
const equalJson = (left: unknown, right: unknown): boolean => {
  if (left === right) return true;
  if (Array.isArray(left)) {
    return Array.isArray(right) && left.length === right.length && left.every((item, i) => equalJson(item, right[i]));
  }
  if (!isJsonObject(left) || !isJsonObject(right)) return false;
  const keys = Object.keys(left);
  return (
    keys.length === Object.keys(right).length &&
    keys.every(key => Object.prototype.hasOwnProperty.call(right, key) && equalJson(left[key], right[key]))
  );
};

export const updatePreference = (update: PreferenceUpdate): Promise<boolean> =>
  serializeStorageMutation(async () => {
    const pref = await getStorage();
    switch (update.section) {
      case 'replace':
        await setStorage(update.value);
        break;
      case 'reset':
        await browser.storage.local.clear();
        await setStorage(update.value ?? getDefaultPref());
        break;
      case 'general':
        await setStorage({ general: { ...pref.general, ...update.patch } });
        break;
      case 'menu':
        await setStorage({ menu: { ...pref.menu, enabled: update.enabled } });
        break;
      case 'menuItem': {
        const group = pref.menu.group;
        await setStorage({
          menu: {
            ...pref.menu,
            group: { ...group, [update.group]: { ...group[update.group], [update.target]: update.enabled } },
          },
        });
        break;
      }
      case 'filter':
        if (!equalJson(pref.filter, update.base)) return false;
        await setStorage({ filter: update.value });
        break;
    }
    return true;
  });
