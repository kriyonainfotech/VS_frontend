import { ActionIcon } from './action-icon.jsx';

export function DialogClose({ onClick, disabled, label = 'Close dialog' }) {
  return <button type="button" className="portal-secondary dialog-close" aria-label={label}
    onClick={onClick} disabled={disabled}>
    <ActionIcon name="close" />
  </button>;
}
