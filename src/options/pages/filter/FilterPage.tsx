import type { FC } from 'react';
import { i18n } from '../../../service/i18n/i18n';
import { Page } from '../../components';
import { useFilter } from '../../hooks/filter';
import { FilterSettings } from './FilterSettings';

export const FilterPage: FC = () => {
  const filter = useFilter();
  return (
    <Page title={i18n.getMessage('MSG_DOMAIN_RULE')} ready={filter.ready}>
      <FilterSettings filter={filter} />
    </Page>
  );
};
