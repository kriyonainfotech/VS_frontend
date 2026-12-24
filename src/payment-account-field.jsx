import { useState } from 'react';
import { SeatDropdown } from './seat-booking.jsx';

export function PaymentAccountField({ accounts = [], defaultAccount = 'default:Cash', savedAccount, upiOnly = false }) {
  const defaultMethod = defaultAccount.startsWith('default:') ? defaultAccount.slice('default:'.length) : '';
  const initial = accounts.find(({ id }) => id === defaultAccount)?.id ??
    accounts.find(({ id, method }) => id.startsWith('default:') && method === defaultMethod)?.id ??
    accounts.find(({ name, method }) => method === defaultMethod && name.toLowerCase() === method.toLowerCase())?.id ?? defaultAccount;
  const [chosen, setChosen] = useState(initial);
  const choices = accounts.filter(({ method }) => !upiOnly || method === 'UPI' || method === 'Bank transfer')
    .map(({ id, name, method }) => ({ value: id, label: name, description: name === method ? undefined : method }));
  if (savedAccount && !choices.some(({ value }) => value === initial)) {
    choices.unshift({ value: initial, label: savedAccount, description: 'Archived account' });
  }
  const value = choices.find((entry) => entry.value === chosen)?.value ?? choices[0]?.value ?? '';

  return <SeatDropdown name="accountId" label="Payment account" value={value} choices={choices}
    onChange={setChosen} below disabled={!choices.length} placeholder="No payment accounts available" />;
}
