import { useCallback, useRef, useState } from 'react';
import { i18n } from '../../../service/i18n/i18n';
import { optionsCopy } from '../../copy';

export function useSave(commit: () => Promise<boolean | void>) {
  const revisionRef = useRef(0);
  const [status, setStatus] = useState('');
  const [saving, setSaving] = useState(false);

  const changed = useCallback(() => {
    revisionRef.current++;
    setStatus(optionsCopy().pending);
  }, []);

  const save = async () => {
    const start = revisionRef.current;
    setSaving(true);
    try {
      const saved = await commit();
      // The filter editor reports conflicts separately. Never mark a later edit as saved.
      if (start === revisionRef.current) setStatus(saved === false ? '' : i18n.getMessage('MSG_UPDATE_COMPLETED'));
    } catch {
      setStatus(i18n.getMessage('MSG_SAVE_FAILED'));
    } finally {
      setSaving(false);
    }
  };

  return { changed, status, saving, save };
}
