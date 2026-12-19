import type { FC } from 'react';
import { useCallback } from 'react';
import type { PrefFilterRule } from '../../../preference/types/v2';
import { i18n } from '../../../service/i18n/i18n';
import { Button } from '../../components';

export const FilterRuleRow: FC<{
  index: number;
  rule: PrefFilterRule;
  target: string;
  length: number;
  onChange: (rule: PrefFilterRule) => void;
  onRemove: (rule: PrefFilterRule) => void;
  onUp: (index: number) => void;
  onDown: (index: number) => void;
}> = ({
  index,
  rule,
  target,
  length,
  onChange: handleChange,
  onRemove: handleRemove,
  onUp: handleUp,
  onDown: handleDown,
}) => {
  const change = useCallback(() => {
    handleChange(rule);
  }, [handleChange, rule]);
  const remove = useCallback(() => {
    handleRemove(rule);
  }, [handleRemove, rule]);
  const up = useCallback(() => {
    handleUp(index);
  }, [handleUp, index]);
  const down = useCallback(() => {
    handleDown(index);
  }, [handleDown, index]);

  return (
    <li className="record-row" tabIndex={-1}>
      <div className="record-copy">
        <strong>{rule.pattern}</strong>
        <span className="badge">
          {index + 1} · {target}
        </span>
      </div>
      <div className="record-actions">
        <Button disabled={index === 0} onClick={up}>
          {i18n.getMessage('MSG_MOVE_UP')}
        </Button>

        <Button disabled={!(index < length - 1)} onClick={down}>
          {i18n.getMessage('MSG_MOVE_DOWN')}
        </Button>

        <Button onClick={change}>{i18n.getMessage('MSG_EDIT')}</Button>

        <Button type="error" onClick={remove}>
          {i18n.getMessage('MSG_DELETE')}
        </Button>
      </div>
    </li>
  );
};
