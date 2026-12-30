import { BrowserType } from '../../service/types';
import { v1SchemaFx, v1SchemaGc } from '../schema/v1';
import { v2Schema } from '../schema/v2';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const validatePref = (code: BrowserType) => (pref: Record<string, any>) => {
  switch (true) {
    case code === BrowserType.FX && pref.version === 1:
      return v1SchemaFx(pref);
    case code === BrowserType.GC && Number.parseInt(pref.version) === 1:
      return v1SchemaGc(pref);
    default:
      // A missing opt-in is normal for earlier v2 exports and installations.
      if (pref.version === 2 && pref.general && pref.general.autoVocabulary === undefined) {
        return v2Schema({ ...pref, general: { ...pref.general, autoVocabulary: false } });
      }
      return v2Schema(pref);
  }
};
