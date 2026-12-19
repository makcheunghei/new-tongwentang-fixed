import { use, useState, type FC } from 'react';
import { LangType } from 'tongwen-core/dictionaries';
import { i18n } from '../../../service/i18n/i18n';
import { setStorage } from '../../../service/storage/storage';
import { Button, Modal } from '../../components';
import { NavigationContext, PageType } from '../../hooks/page';
import { useSave } from '../../hooks/state/use-save';
import { useWord } from '../../hooks/word/use-word';
import { WordDefaultSettings } from './WordDefaultSettings';
import { WordEntryEditor } from './WordEntryEditor';
import { WordEntryList } from './WordEntryList';

const tabs = [
  [undefined, 'MSG_DEFAULT'],
  [LangType.s2t, 'MSG_CUSTOM_S2T'],
  [LangType.t2s, 'MSG_CUSTOM_T2S'],
] as const;

export const WordSettings: FC = () => {
  const { word, setWord } = useWord();
  const navigation = use(NavigationContext);
  const tab = navigation?.page.tab;
  const [editor, setEditor] = useState<[string, string] | null>(null);
  const { changed, status, saving, save } = useSave(() => setStorage({ word }));

  const changeEntry = (original: string, entry?: [string, string]) => {
    if (tab == null) return;
    setWord(current => {
      const map = new Map(Object.entries(current.custom[tab]));
      if (original || !entry) map.delete(original);
      if (entry) map.set(...entry);
      return { ...current, custom: { ...current.custom, [tab]: Object.fromEntries(map) } };
    });
    changed();
    setEditor(null);
  };

  return (
    <>
      <p className="help">{i18n.getMessage('UI_WORD_HELP')}</p>
      <div className="segmented" role="group" aria-label={i18n.getMessage('MSG_WORD')}>
        {tabs.map(([value, label]) => (
          <button
            type="button"
            id={label}
            key={label}
            aria-pressed={tab === value}
            onClick={() => navigation?.setPage({ type: PageType.word, target: label, tab: value })}
          >
            {i18n.getMessage(label)}
          </button>
        ))}
      </div>
      <div className="panel">
        {tab == null && (
          <WordDefaultSettings
            value={word.default}
            onChange={value => {
              setWord(current => ({ ...current, default: value }));
              changed();
            }}
          />
        )}
        <div className="actions-row">
          <p role="status" className="status-line">
            {status}
          </p>
          {tab != null && <Button onClick={() => setEditor(['', ''])}>{i18n.getMessage('MSG_ADD')}</Button>}
          <Button type="primary" disabled={saving} onClick={save}>
            {i18n.getMessage('MSG_SAVE')}
          </Button>
        </div>
        {tab != null && (
          <WordEntryList key={tab} words={word.custom[tab]} onEdit={setEditor} onRemove={key => changeEntry(key)} />
        )}
      </div>
      <Modal
        head={i18n.getMessage(editor?.[0] ? 'MSG_EDIT' : 'MSG_ADD')}
        isActive={!!editor}
        onCancel={() => setEditor(null)}
      >
        {editor && <WordEntryEditor entry={editor} onSubmit={entry => changeEntry(editor[0], entry)} />}
      </Modal>
    </>
  );
};
