import { useCallback, useState, type FC } from 'react';
import { createFilterRule } from '../../../preference/filter-rule';
import type { PrefFilterRule } from '../../../preference/types/v2';
import { i18n } from '../../../service/i18n/i18n';
import { Button, Checkbox, Modal } from '../../components';
import { optionsCopy } from '../../copy';
import type { useFilter, UseFilterRuleAction } from '../../hooks/filter';
import { useSave } from '../../hooks/state/use-save';
import { FilterRuleEditor } from './FilterRuleEditor';
import { FilterRules } from './FilterRules';

export const FilterSettings: FC<{ filter: ReturnType<typeof useFilter> }> = ({ filter }) => {
  const {
    enabled,
    setEnabled,
    rules,
    setRules,
    chtTagsText,
    setChtTagsText,
    chsTagsText,
    setChsTagsText,
    ready,
    externalChange,
    saveFilter,
  } = filter;
  const { changed, status, saving, save } = useSave(saveFilter);
  const [editor, setEditor] = useState<{ isAdd: boolean; rule: PrefFilterRule } | null>(null);
  const updateRules = useCallback(
    (action: UseFilterRuleAction) => {
      setRules(action);
      changed();
    },
    [setRules, changed],
  );

  return (
    <>
      <p className="help">{i18n.getMessage('UI_RULE_HELP')}</p>
      {externalChange && <p role="alert">{i18n.getMessage('MSG_SETTINGS_CONFLICT')}</p>}
      <div className="panel rule-controls">
        <Checkbox
          isSwitch
          message="MSG_ENABLE_DOMAIN_RULE"
          checked={enabled}
          onChange={event => {
            setEnabled(event.currentTarget.checked);
            changed();
          }}
        />
        <div className="actions-row">
          <p role="status" className="status-line">
            {status}
          </p>
          <Button type="primary" disabled={!ready || saving} onClick={save}>
            {i18n.getMessage('MSG_SAVE')}
          </Button>
        </div>
      </div>
      <div className="group-heading">
        <h2>{optionsCopy().rules}</h2>
        <Button onClick={() => setEditor({ isAdd: true, rule: createFilterRule() })}>
          {i18n.getMessage('MSG_ADD')}
        </Button>
      </div>
      <div className="panel">
        <FilterRules
          ready={ready}
          rules={rules}
          setRules={updateRules}
          onUpdate={rule => setEditor({ isAdd: false, rule })}
        />
      </div>
      <h2 className="group-heading">{i18n.getMessage('MSG_LANG_RULE')}</h2>
      <div className="panel language-tags">
        <div>
          <label className="form-label" htmlFor="cht-tags">
            {i18n.getMessage('MSG_LANG_CHT')}
          </label>
          <input
            id="cht-tags"
            className="form-input"
            type="text"
            value={chtTagsText}
            onChange={event => {
              setChtTagsText(event.currentTarget.value);
              changed();
            }}
          />
        </div>
        <div>
          <label className="form-label" htmlFor="chs-tags">
            {i18n.getMessage('MSG_LANG_CHS')}
          </label>
          <input
            id="chs-tags"
            className="form-input"
            type="text"
            value={chsTagsText}
            onChange={event => {
              setChsTagsText(event.currentTarget.value);
              changed();
            }}
          />
        </div>
      </div>
      <Modal
        head={i18n.getMessage(editor?.isAdd ? 'MSG_ADD' : 'MSG_EDIT')}
        isActive={!!editor}
        onCancel={() => setEditor(null)}
      >
        {editor && (
          <FilterRuleEditor
            value={editor.rule}
            onSubmit={rule => {
              updateRules({ type: editor.isAdd ? 'ADD' : 'UPDATE', payload: rule });
              setEditor(null);
            }}
            onCancel={() => setEditor(null)}
          />
        )}
      </Modal>
    </>
  );
};
