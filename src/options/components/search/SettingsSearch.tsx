import { useEffect, useMemo, useRef, useState, type Dispatch } from 'react';
import type { BrowserCapabilities } from '../../../service/browser/capabilities';
import { optionsCopy } from '../../copy';
import type { PageAction } from '../../hooks/page';
import { normalize, searchItems } from './items';
import { SearchField } from './SearchField';

export type SearchNavigation = { capabilities: BrowserCapabilities; setPage: Dispatch<PageAction> };

export function SettingsSearch({ capabilities, setPage }: SearchNavigation) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [focused, setFocused] = useState(false);
  const items = useMemo(() => searchItems(capabilities), [capabilities]);
  const term = normalize(query);
  const results = term ? items.filter(item => item.text.includes(term)) : [];
  const open = focused && !!term;
  const selected = open && results[active] ? `result-${active}` : undefined;
  const copy = optionsCopy();

  const change = (value: string) => {
    setQuery(value);
    setActive(0);
  };
  const jump = (index: number) => {
    change('');
    setPage(results[index].page);
  };

  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.isComposing ||
        event.altKey ||
        event.shiftKey ||
        document.querySelector('dialog[open]')
      )
        return;
      const slash = event.key === '/' && !event.metaKey && !event.ctrlKey;
      const commandK = (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k';
      if (
        !commandK &&
        (!slash ||
          (event.target instanceof HTMLElement && event.target.matches('input, select, textarea, [contenteditable]')))
      )
        return;
      event.preventDefault();
      inputRef.current?.focus();
      inputRef.current?.select();
    };
    document.addEventListener('keydown', shortcut);
    return () => document.removeEventListener('keydown', shortcut);
  }, []);

  useEffect(() => {
    if (selected) document.getElementById(selected)?.scrollIntoView({ block: 'nearest' });
  }, [selected]);

  return (
    <div
      className="settings-search"
      onFocus={() => setFocused(true)}
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
      }}
    >
      <SearchField
        ref={inputRef}
        role="combobox"
        label={copy.search}
        aria-keyshortcuts="/ Control+k Meta+k"
        aria-autocomplete="list"
        aria-controls="settings-results"
        aria-expanded={open}
        aria-activedescendant={selected}
        value={query}
        onChange={change}
        onKeyDown={event => {
          if (!results.length) return;
          if (event.key === 'Enter') {
            event.preventDefault();
            jump(active);
          } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            const step = event.key === 'ArrowDown' ? 1 : -1;
            setActive((active + step + results.length) % results.length);
          }
        }}
      />
      <div className="search-results" hidden={!open}>
        <ul id="settings-results" role="listbox" aria-label={copy.search}>
          {results.map(({ page, group, label }, index) => (
            <li
              role="option"
              id={`result-${index}`}
              key={page.target + ':' + label}
              aria-selected={active === index}
              onMouseDown={event => event.preventDefault()}
              onClick={() => jump(index)}
            >
              <span>{label}</span>
              <small>{group}</small>
            </li>
          ))}
        </ul>
        {!results.length && (
          <p role="status" className="empty-state">
            {copy.none}
          </p>
        )}
      </div>
    </div>
  );
}
