import { indianMobileMessage, indianMobilePattern, indianPhoneMessage, indianPhonePattern,
  normalizeIndianMobile, normalizeIndianPhone } from './shared/indian-phone.mjs';

export function PhoneField({ label, name, defaultValue, autoComplete, className, required = false, mobile = true,
  nationalDigits = false, invalid, describedBy, onPasteError, children }) {
  const normalize = mobile ? normalizeIndianMobile : normalizeIndianPhone;
  const message = mobile ? indianMobileMessage : indianPhoneMessage;

  return <label className={className}>{label}
    <input name={name} type="tel" inputMode="tel" autoComplete={autoComplete} required={required}
      defaultValue={normalize(defaultValue) || defaultValue} pattern={mobile ? indianMobilePattern : indianPhonePattern}
      maxLength={nationalDigits ? 10 : undefined} aria-invalid={invalid} aria-describedby={describedBy}
      placeholder={mobile ? '10-digit mobile number' : '10-digit phone number'} title={message}
      onInput={(event) => {
        const input = event.currentTarget;
        if (nationalDigits) {
          const digits = (normalize(input.value) || input.value.replace(/\D/g, '')).slice(0, 10);
          if (input.value !== digits) input.value = digits;
        }
        input.setCustomValidity('');
      }}
      onPaste={nationalDigits ? (event) => {
        event.preventDefault();
        const input = event.currentTarget;
        const pasted = event.clipboardData.getData('text');
        const combined = input.value.slice(0, input.selectionStart) + pasted + input.value.slice(input.selectionEnd);
        const number = normalize(combined);
        if (!number && !/^\d{0,10}$/.test(combined)) {
          input.setCustomValidity(message);
          onPasteError?.(message);
          return;
        }
        input.value = number || combined;
        input.dispatchEvent(new Event('input', { bubbles: true }));
      } : undefined}
      onInvalid={(event) => {
        const input = event.currentTarget;
        input.setCustomValidity(input.validity.valueMissing ? '' : message);
      }}
      onBlur={(event) => {
        const input = event.currentTarget;
        const number = normalize(input.value);
        if (!input.validity.customError && (number || !input.value.trim())) {
          input.value = number;
          input.setCustomValidity('');
        }
      }} />
    {children}
  </label>;
}
