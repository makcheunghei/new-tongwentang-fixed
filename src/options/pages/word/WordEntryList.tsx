import { useMemo, useState, type FC } from 'react';
import type { DicObj } from 'tongwen-core/dictionaries';
import { i18n } from '../../../service/i18n/i18n';
import { Button } from '../../components';
import { ListSearch } from '../../components/search/ListSearch';
import { normalize } from '../../components/search/items';
import { optionsCopy } from '../../copy';

export const WordEntryList: FC<{
  words: DicObj;
  onEdit: (entry: [string, string]) => void;
  onRemove: (key: string) => void;
}> = ({ words, onEdit, onRemove }) => {
  const [query, setQuery] = useState('');
  const term = normalize(query);
  const entries = useMemo(() => Object.entries(words), [words]);
  const visible = term ? entries.filter(entry => entry.some(text => normalize(text).includes(term))) : entries;

  return (
    <>
      <ListSearch
        id="word-search"
        label={optionsCopy().findWord}
        value={query}
        onChange={setQuery}
        count={visible.length}
        total={entries.length}
      />
      <ul className="record-list" id="word-search-list">
        {!visible.length && (
          <li className="empty-state">{term ? optionsCopy().none : i18n.getMessage('UI_NO_WORDS')}</li>
        )}
        {visible.map(entry => (
          <li className="record-row" key={entry[0]} tabIndex={-1}>
            <div className="record-copy">
              <strong>
                {entry[0]} <span aria-hidden="true">→</span> {entry[1]}
              </strong>
            </div>
            <div className="record-actions">
              <Button onClick={() => onEdit(entry)}>{i18n.getMessage('MSG_EDIT')}</Button>
              <Button type="error" onClick={() => onRemove(entry[0])}>
                {i18n.getMessage('MSG_DELETE')}
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
};
