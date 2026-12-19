import type { ChangeEvent, FC } from 'react';
import { i18n } from '../../../service/i18n/i18n';

export const Checkbox: FC<{
  isSwitch: boolean;
  message: string;
  checked: boolean;
  onChange: (evt: ChangeEvent<HTMLInputElement>) => void;
}> = ({ isSwitch, message, checked, onChange }) => (
  <div className="form-group">
    <label className={isSwitch ? 'form-switch' : 'form-checkbox'}>
      <span>{i18n.getMessage(message)}</span>
      <input
        id={message}
        type="checkbox"
        role={isSwitch ? 'switch' : undefined}
        checked={checked}
        onChange={onChange}
      />
    </label>
  </div>
);
