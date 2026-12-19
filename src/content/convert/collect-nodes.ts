import {
  acceptNodeConfig,
  acceptNodeWith,
  hasTargetContent,
  isEditableElement,
  isRejectNode,
  type ParsedResult,
  TARGET_NODE_TYPE,
} from 'tongwen-core/walker';
import { removeCoveredNodes, type MutationBatch } from '../mutation-observer/queue-policy';
import { findOpenShadowRoots } from '../mutation-observer/shadow-roots';
import { observeRoot, type CtState } from '../state';
import { targetLanguage } from './update-lang-attr';

export const collectNodes = (state: CtState, nodes: Node[] | MutationBatch): ParsedResult[] => {
  const batch: MutationBatch = Array.isArray(nodes) ? new Map(nodes.map(node => [node, 'subtree'])) : nodes;
  const parsed: ParsedResult[] = [];
  const roots = new Set<Node>();
  const addShadow = (root: ShadowRoot) => {
    observeRoot(state, root);
    roots.add(root);
  };

  removeCoveredNodes(batch);
  for (const [node, change] of batch) {
    if (!node.isConnected) continue;
    if (change === 'subtree') {
      roots.add(node);
    } else if (node instanceof Element && !isRejectNode(node)) {
      // Attribute changes don't invalidate the element's contents or its other attributes.
      for (const attr of change) {
        const text = node.getAttribute(attr);
        if (text !== null && hasTargetContent(text)) parsed.push({ type: 'ELEMENT', node, attr, text });
      }
      if (node.shadowRoot && !state.observedRoots.has(node.shadowRoot)) addShadow(node.shadowRoot);
    }
  }

  // Use the core walker's acceptance rules. Discover open roots during the same
  // pass, including hosts inside subtrees excluded from text conversion.
  const accept = acceptNodeWith(parsed, acceptNodeConfig);
  const lang = state.langTarget && targetLanguage(state.langTarget);
  const acceptNode = (node: Node): number => {
    const result = accept(node);
    if (node instanceof Element) {
      // An inserted branch with no new language tags needs no document-wide
      // language query. Check it here while already visiting its elements.
      if (
        state.langTarget &&
        node instanceof HTMLElement &&
        node.lang &&
        node.lang !== lang &&
        node.matches('[lang|="zh"]') &&
        node.getRootNode() === document
      ) {
        state.langTarget = undefined;
      }
      if (node.shadowRoot) addShadow(node.shadowRoot);
      if (result === NodeFilter.FILTER_REJECT && node.firstElementChild) {
        if (state.langTarget && node.querySelector('[lang|="zh"]')) state.langTarget = undefined;
        findOpenShadowRoots(node).forEach(addShadow);
      }
    }
    return result;
  };

  // Set iteration also visits the shadow roots discovered during the walk.
  for (const root of roots) {
    if (root.nodeType === Node.TEXT_NODE && root.parentElement) {
      if (isRejectNode(root.parentElement) || isEditableElement(root.parentElement)) continue;
    }
    if (acceptNode(root) === NodeFilter.FILTER_REJECT || !root.firstChild) continue;
    const walker = document.createTreeWalker(root, TARGET_NODE_TYPE, { acceptNode });
    while (walker.nextNode()) {
      // acceptNode collects the results.
    }
  }
  return parsed;
};
