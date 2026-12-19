import { optionsCopy } from '../../copy';
import { SearchField } from './SearchField';

interface ListSearchProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  count: number;
  total: number;
}

export function ListSearch({ id, label, value, onChange, count, total }: ListSearchProps) {
  const listId = `${id}-list`;
  return (
    <div className="list-search">
      <SearchField
        id={id}
        label={label}
        value={value}
        onChange={onChange}
        aria-controls={listId}
        onKeyDown={event => {
          if (event.key !== 'Enter') return;
          event.preventDefault();
          const row = document.getElementById(listId)?.querySelector<HTMLElement>('.record-row');
          row?.focus({ preventScroll: true });
          row?.scrollIntoView({ block: 'nearest' });
        }}
      />
      {value.trim() && (
        <small role="status">
          {optionsCopy().matches} {count} / {total}
        </small>
      )}
    </div>
  );
}
