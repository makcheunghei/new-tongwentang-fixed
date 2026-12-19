import { useState, type FC } from 'react';
import { i18n } from '../../../service/i18n/i18n';
import { Button } from '../../components';
import type { EventCallback } from '../types';

export const WordEntryEditor: FC<{
  entry: [string, string];
  onSubmit: EventCallback<[[string, string]]>;
}> = ({ entry, onSubmit }) => {
  const [key, setKey] = useState(entry[0]);
  const [value, setValue] = useState(entry[1]);

  return (
    <form
      onSubmit={event => {
        event.preventDefault();
        if (key.trim()) onSubmit([key, value]);
      }}
    >
      <label className="form-label" htmlFor="word-source">
        {i18n.getMessage('MSG_CONVERT_TARGET')}
      </label>
      <input
        className="form-input"
        type="text"
        id="word-source"
        value={key}
        onChange={event => setKey(event.currentTarget.value)}
      />
      <label className="form-label" htmlFor="word-result">
        {i18n.getMessage('MSG_CONVERT_VALUE')}
      </label>
      <input
        className="form-input"
        type="text"
        id="word-result"
        value={value}
        onChange={event => setValue(event.currentTarget.value)}
      />
      <div className="actions-row">
        <Button type="primary" submit disabled={!key.trim()}>
          {i18n.getMessage('MSG_OK')}
        </Button>
      </div>
    </form>
  );
};
