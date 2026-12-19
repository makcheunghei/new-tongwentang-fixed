import type { CtState } from '../state';
import { noteReversion, type ContestRecord } from './contest';

export interface ConversionMemory {
  source: string;
  converted: string;
  contest?: ContestRecord;
}

export const rememberConversion = (
  state: CtState,
  node: Node,
  slot: string,
  source: string,
  converted: string,
): void => {
  const slots = state.conversionSlots.get(node) ?? new Map<string, ConversionMemory>();
  const existing = slots.get(slot);
  slots.set(slot, { source, converted, contest: existing?.contest });
  state.conversionSlots.set(node, slots);
};

// All records for one slot in a callback see the same current DOM value.
// Count a website reverting a value once, even if it wrote it repeatedly.
export const isPageMutation = (
  state: CtState,
  mutation: MutationRecord,
  seen: Set<ConversionMemory>,
  now: number,
): boolean => {
  const slot = mutation.type === 'characterData' ? 'TEXT' : mutation.attributeName;
  if (!slot) return true;
  const memory = state.conversionSlots.get(mutation.target)?.get(slot);
  if (!memory) return true;
  if (seen.has(memory)) return false;
  seen.add(memory);
  const value = slot === 'TEXT' ? mutation.target.nodeValue : (mutation.target as Element).getAttribute(slot);
  if (value === memory.converted) return false;
  if (value === memory.source) memory.contest = noteReversion(memory.contest, now);
  return true;
};
