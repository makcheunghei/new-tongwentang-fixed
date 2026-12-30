import type { LangType } from 'tongwen-core/dictionaries';
import type { MaybeTransTarget } from '../../preference/types/types';
import type { FilterTarget } from '../../preference/types/v2';
import type { PreferenceUpdate } from '../storage/preference-update';
import { browser } from '../browser';
import type { ZhType } from '../tabs/tabs.constant';
import type { ReqAction, ReqActionDispatcher, ReqActionHandler, TActionMap, TActionPayload } from './action';

export type TextConversionMode = 'char' | 'phrase';

export type BgActionMap = TActionMap<{
  UpdatePreference: TActionPayload<PreferenceUpdate, boolean>;
  Convert: TActionPayload<{ target: LangType; text: string; mode?: TextConversionMode }, string>;
  NodesText: TActionPayload<{ target: LangType; texts: string[]; mode?: TextConversionMode | 'automatic' }, string[]>;
  FilterTarget: TActionPayload<void, FilterTarget | undefined>;
  ConvertClipboard: TActionPayload<LangType, void>;
  GetTarget: TActionPayload<{ zhType: ZhType }, MaybeTransTarget>;
  SpaMode: TActionPayload<void, boolean>;
  Log: TActionPayload<unknown[], void>;
}>;

export type BgReqAction = ReqAction<BgActionMap>;

export const handleBgReqAction: ReqActionHandler<BgActionMap> = async (_, repP) => repP;

export const dispatchBgAction: ReqActionDispatcher<BgActionMap> = async action => {
  return browser.runtime.sendMessage(action);
};
