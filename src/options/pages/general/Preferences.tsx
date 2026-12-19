import type { FC, SyntheticEvent } from 'react';
import { useCallback, useRef } from 'react';
import { i18n } from '../../../service/i18n/i18n';
import { exportPref } from '../../../service/storage/export-pref';
import { importPref } from '../../../service/storage/import-pref';
import { confirmResetPref, confirmResetPrefKeep } from '../../../service/storage/reset-pref';
import { BROWSER_TYPE } from '../../../service/types';
import { Button } from '../../components';

const onload = (event: ProgressEvent<FileReader>) => {
  importPref(BROWSER_TYPE, event.target!.result! as string);
};

export const Preferences: FC = () => {
  const ref = useRef<HTMLInputElement>(null);

  const showDialog = useCallback(() => ref.current?.click(), []);

  const handleLoad = useCallback((_: SyntheticEvent<HTMLInputElement>) => {
    const file = ref.current?.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = onload;
    reader.readAsText(file);
    if (ref.current) ref.current.value = '';
  }, []);

  return (
    <>
      <input type="file" hidden accept=".json" ref={ref} onChange={handleLoad} />
      <div className="actions-row">
        <Button id="MSG_IMPORT" onClick={showDialog}>
          {i18n.getMessage('MSG_IMPORT')}
        </Button>
        <Button id="MSG_EXPORT" onClick={exportPref}>
          {i18n.getMessage('MSG_EXPORT')}
        </Button>
      </div>
      <div className="reset-row">
        <span>{i18n.getMessage('MSG_RESET_TIP')}</span>
        <Button id="MSG_RESET" type="error" onClick={confirmResetPrefKeep}>
          {i18n.getMessage('MSG_RESET')}
        </Button>
      </div>
      <div className="reset-row">
        <span>{i18n.getMessage('MSG_RESET_ALL_TIP')}</span>
        <Button id="MSG_RESET_ALL" type="error" onClick={confirmResetPref}>
          {i18n.getMessage('MSG_RESET_ALL')}
        </Button>
      </div>
    </>
  );
};
