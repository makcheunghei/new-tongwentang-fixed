import { useRef, type ComponentProps } from 'react';
import { optionsCopy } from '../../copy';

type SearchProps = Omit<ComponentProps<'input'>, 'onChange' | 'value'> & {
  label: string;
  value: string;
  onChange: (query: string) => void;
};

export function SearchField({ label, value, onChange, onKeyDown, ...props }: SearchProps) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const clear = () => {
    onChange('');
    wrapperRef.current?.querySelector('input')?.focus();
  };
  return (
    <div className="search-field" ref={wrapperRef}>
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        aria-hidden="true"
      >
        <circle cx="10.5" cy="10.5" r="6.5" />
        <path d="m16 16 5 5" />
      </svg>
      <input
        type="search"
        autoComplete="off"
        spellCheck={false}
        placeholder={label}
        aria-label={label}
        value={value}
        onChange={event => onChange(event.currentTarget.value)}
        onKeyDown={event => {
          if (event.nativeEvent.isComposing || event.keyCode === 229) return;
          if (event.key === 'Escape' && value) {
            event.preventDefault();
            clear();
          } else onKeyDown?.(event);
        }}
        {...props}
      />
      {value ? (
        <button type="button" className="search-clear" aria-label={optionsCopy().clear} onClick={clear}>
          ×
        </button>
      ) : props['aria-keyshortcuts'] ? (
        <kbd aria-hidden="true">/</kbd>
      ) : null}
    </div>
  );
}
