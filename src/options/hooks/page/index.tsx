import { createContext, useReducer, type Dispatch } from 'react';
import type { LangType } from 'tongwen-core/dictionaries';

export enum PageType {
  general = 'GENERAL',
  menu = 'MENU',
  filter = 'FILTER',
  word = 'WORD',
  about = 'ABOUT',
}

export interface PageState {
  type: PageType;
  target?: string;
  tab?: LangType;
}

export type PageAction = PageState;
export const NavigationContext = createContext<{ page: PageState; setPage: Dispatch<PageAction> } | null>(null);

interface NavigationState {
  page: PageState;
  visited: PageType[];
}

// Keep visited editors mounted so jumping to a result cannot discard a draft.
export const usePage = () =>
  useReducer(
    ({ visited }: NavigationState, action: PageAction): NavigationState => ({
      page: { ...action },
      visited: visited.includes(action.type) ? visited : [...visited, action.type],
    }),
    { page: { type: PageType.general }, visited: [PageType.general] },
  );
