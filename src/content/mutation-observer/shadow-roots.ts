/**
 * Finds open shadow roots in the supplied DOM subtree.
 *
 * `TreeWalker` does not enter shadow roots automatically, so each discovered
 * root is processed as a separate traversal boundary.
 */
export const findOpenShadowRoots = (node: Node): ShadowRoot[] => {
  const roots: ShadowRoot[] = [];
  const collect = (current: Node) => {
    const walker = document.createTreeWalker(current, NodeFilter.SHOW_ELEMENT);
    let element = walker.nextNode();
    while (element) {
      if (element instanceof Element && element.shadowRoot) roots.push(element.shadowRoot);
      element = walker.nextNode();
    }
  };

  if (node instanceof Element && node.shadowRoot) roots.push(node.shadowRoot);
  collect(node);
  for (const root of roots) collect(root);
  return roots;
};
