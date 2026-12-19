import type { FC, MouseEventHandler, ReactNode } from 'react';
import { classEntries } from '../../shared/css';

export const Button: FC<{
  id?: string;
  submit?: boolean;
  type?: 'primary' | 'link' | 'success' | 'error';
  tooltip?: string;
  fullWidth?: boolean;
  disabled?: boolean;
  children?: ReactNode;
  onClick?: MouseEventHandler<HTMLButtonElement>;
}> = ({ id, submit, type, tooltip, fullWidth, children, onClick: handleClick, disabled }) => {
  const className = classEntries({
    btn: true,
    [`btn-${type}`]: !!type,
    tooltip: !!tooltip,
    disabled: !!disabled,
  });
  const style = fullWidth ? { width: '100%' } : {};

  return (
    <button
      id={id}
      type={submit ? 'submit' : 'button'}
      disabled={disabled}
      className={className}
      style={style}
      onClick={handleClick}
      title={tooltip}
    >
      {children}
    </button>
  );
};
