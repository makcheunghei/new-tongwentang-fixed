import type { Dispatch, FC } from 'react';
import { useCallback, useMemo, useState } from 'react';
import type { PrefFilterRule } from '../../../preference/types/v2';
import { i18n } from '../../../service/i18n/i18n';
import { ListSearch } from '../../components/search/ListSearch';
import { normalize } from '../../components/search/items';
import { optionsCopy } from '../../copy';
import type { UseFilterRuleAction } from '../../hooks/filter';
import { FilterRuleRow } from './FilterRuleRow';

export const FilterRules: FC<{
  ready: boolean;
  rules: PrefFilterRule[];
  setRules: Dispatch<UseFilterRuleAction>;
  onUpdate: (rule: PrefFilterRule) => void;
}> = ({ ready, rules, setRules, onUpdate: handleUpdate }) => {
  const [query, setQuery] = useState('');
  const term = normalize(query);
  // Priority and move actions must always refer to the full list.
  const indexed = useMemo(
    () =>
      rules.map((rule, index) => ({
        rule,
        index,
        target: i18n.getMessage(`MSG_${rule.target.toUpperCase()}`),
      })),
    [rules],
  );
  const visible = term
    ? indexed.filter(
        ({ rule, target }) =>
          normalize(rule.pattern).includes(term) || normalize(target).includes(term) || rule.target.includes(term),
      )
    : indexed;

  const handleUp = useCallback(
    (index: number) => {
      setRules({ type: 'UP', payload: index });
    },
    [setRules],
  );

  const handleDown = useCallback(
    (index: number) => {
      setRules({ type: 'DOWN', payload: index });
    },
    [setRules],
  );

  const handleRemove = useCallback(
    (rule: PrefFilterRule) => {
      setRules({ type: 'DELETE', payload: rule });
    },
    [setRules],
  );

  return (
    <>
      <ListSearch
        id="rule-search"
        label={optionsCopy().findRule}
        value={query}
        onChange={setQuery}
        count={visible.length}
        total={rules.length}
      />
      <ul className="record-list" id="rule-search-list" aria-busy={!ready}>
        {ready && !visible.length && (
          <li className="empty-state">{term ? optionsCopy().none : i18n.getMessage('UI_NO_RULES')}</li>
        )}
        {visible.map(({ rule, index, target }) => (
          <FilterRuleRow
            key={rule.id}
            rule={rule}
            target={target}
            index={index}
            length={rules.length}
            onChange={handleUpdate}
            onRemove={handleRemove}
            onUp={handleUp}
            onDown={handleDown}
          />
        ))}
      </ul>
    </>
  );
};
