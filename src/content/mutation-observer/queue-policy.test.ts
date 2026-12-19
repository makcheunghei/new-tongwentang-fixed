import { describe, expect, it } from 'vitest';
import {
  MAX_QUEUED_MUTATIONS,
  enqueueMutations,
  finishConversion,
  takeBatch,
  type MutationQueue,
} from './queue-policy';

const empty = (): MutationQueue => ({ mutations: new Map(), pendingFullRescan: false, missedDuringUpdate: false });
const edit = (target: Text) => ({ type: 'characterData', target }) as unknown as MutationRecord;
const visible = { hidden: false, updating: false };

describe('enqueueMutations', () => {
  it('keeps mutations that arrive during conversion and flushes them afterwards', () => {
    const queue = empty();
    const late = document.createTextNode('late');
    expect(enqueueMutations(queue, [edit(late)], { hidden: false, updating: true })).toBe('none');
    expect(queue.missedDuringUpdate).toBe(true);
    expect(finishConversion(queue)).toBe('flush');
    expect(queue.missedDuringUpdate).toBe(false);
    expect([...queue.mutations.keys()]).toEqual([late]);
  });

  it.each([true, false])('reserves a full rescan for distinct targets (updating %s)', updating => {
    const queue = empty();
    const incoming = Array.from({ length: MAX_QUEUED_MUTATIONS + 1 }, () => edit(document.createTextNode('文字')));
    expect(enqueueMutations(queue, incoming, { hidden: false, updating })).toBe(updating ? 'none' : 'rescan');
    expect(queue.mutations.size).toBe(0);
    expect(queue.pendingFullRescan).toBe(true);
    if (updating) expect(finishConversion(queue)).toBe('rescan');
  });

  it('coalesces targets across callbacks and drains bounded batches in order', () => {
    const queue = empty();
    const a = document.createTextNode('甲');
    const b = document.createTextNode('乙');
    const c = document.createTextNode('丙');
    expect(enqueueMutations(queue, Array(MAX_QUEUED_MUTATIONS).fill(edit(a)), visible)).toBe('flush');
    expect(enqueueMutations(queue, [edit(b), edit(a), edit(c)], visible)).toBe('flush');
    expect(queue.pendingFullRescan).toBe(false);
    expect([...takeBatch(queue, 2).keys()]).toEqual([a, b]);
    expect([...takeBatch(queue, 2).keys()]).toEqual([c]);
    expect(queue.mutations.size).toBe(0);
  });

  it('keeps a host and its open shadow subtree together across a flush boundary', () => {
    const queue = empty();
    const host = document.createElement('div');
    const root = host.attachShadow({ mode: 'open' });
    root.textContent = '简体';
    const light = document.createElement('p');
    host.append(light);
    queue.mutations.set(root.firstChild!, 'subtree');
    queue.mutations.set(light, new Set(['title']));
    queue.mutations.set(host, 'subtree');
    expect([...takeBatch(queue, 1).keys()]).toEqual([host]);
    expect(queue.mutations.size).toBe(0);
  });

  it('does not scan while the document is hidden', () => {
    const queue = empty();
    expect(enqueueMutations(queue, [edit(document.createTextNode('change'))], { hidden: true, updating: false })).toBe(
      'none',
    );
    expect(queue.mutations.size).toBe(0);
    expect(queue.pendingFullRescan).toBe(true);
  });
});
