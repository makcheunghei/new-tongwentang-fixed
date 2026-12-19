import type { FC } from 'react';
import { LangType } from 'tongwen-core/dictionaries';
import type { PrefWordDefault } from '../../../preference/types/v2';
import { Checkbox } from '../../components/forms';

const dictionaries = [
  [LangType.s2t, 'char', 'MSG_DEFAULT_S2T_CHAR'],
  [LangType.s2t, 'phrase', 'MSG_DEFAULT_S2T_WORD'],
  [LangType.t2s, 'char', 'MSG_DEFAULT_T2S_CHAR'],
  [LangType.t2s, 'phrase', 'MSG_DEFAULT_T2S_WORD'],
] as const;

export const WordDefaultSettings: FC<{
  value: PrefWordDefault;
  onChange: (d: PrefWordDefault) => void;
}> = ({ value, onChange }) => (
  <>
    {dictionaries.map(([direction, kind, message]) => (
      <Checkbox
        key={message}
        isSwitch
        message={message}
        checked={value[direction][kind]}
        onChange={event =>
          onChange({
            ...value,
            [direction]: { ...value[direction], [kind]: event.currentTarget.checked },
          })
        }
      />
    ))}
  </>
);
