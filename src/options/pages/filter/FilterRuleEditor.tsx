import { useState, type FC } from 'react';
import { isFilterPatternValid } from '../../../preference/filter-rule';
import type { FilterTarget, PrefFilterRule } from '../../../preference/types/v2';
import { i18n } from '../../../service/i18n/i18n';
import { Button, Select } from '../../components';
import { FilterRuleTargetOptions } from '../../hooks/filter/options';

export const FilterRuleEditor: FC<{
  value: PrefFilterRule;
  onSubmit: (rule: PrefFilterRule) => void;
  onCancel: () => void;
}> = ({ value, onSubmit, onCancel }) => {
  const [rule, setRule] = useState(value);
  const isError = !isFilterPatternValid(rule.pattern);

  return (
    <form
      onSubmit={event => {
        event.preventDefault();
        if (!isError) onSubmit(rule);
      }}
    >
      <label className="form-label" htmlFor="rule-pattern">
        {i18n.getMessage('MSG_URL_REGEX')}
      </label>
      <input
        id="rule-pattern"
        aria-invalid={isError}
        aria-describedby={isError ? 'pattern-error' : undefined}
        type="text"
        className="form-input"
        autoCapitalize="none"
        spellCheck={false}
        value={rule.pattern}
        onChange={event => setRule({ ...rule, pattern: event.currentTarget.value })}
      />
      {isError && (
        <p id="pattern-error" role="alert">
          {i18n.getMessage('UI_INVALID_PATTERN')}
        </p>
      )}
      <Select
        id="RuleTarget"
        label={i18n.getMessage('MSG_TARGET')}
        value={rule.target}
        onChange={event => setRule({ ...rule, target: event.currentTarget.value as FilterTarget })}
      >
        {FilterRuleTargetOptions()}
      </Select>
      <div className="actions-row">
        <Button onClick={onCancel}>{i18n.getMessage('MSG_CANCEL')}</Button>
        <Button type="primary" submit disabled={isError}>
          {i18n.getMessage('MSG_OK')}
        </Button>
      </div>
    </form>
  );
};
