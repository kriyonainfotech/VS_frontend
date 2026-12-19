import { useLayoutEffect, useEffect, useRef, useState } from 'react';

export const pickerPopover = typeof HTMLElement !== 'undefined' && HTMLElement.prototype.showPopover ? 'manual' : undefined;

export function usePickerInput({ value, defaultValue = '', onChange }, trigger) {
  const [localValue, setLocalValue] = useState(defaultValue);
  const [error, setError] = useState('');
  const input = useRef(null);
  const selected = value ?? localValue;

  useEffect(() => {
    const form = input.current?.form;
    function reset() {
      setLocalValue(defaultValue);
      setError('');
    }
    form?.addEventListener('reset', reset);
    return () => form?.removeEventListener('reset', reset);
  }, [defaultValue]);

  function choose(next) {
    setLocalValue(next);
    setError('');
    onChange?.(next);
  }

  function invalid(event) {
    event.preventDefault();
    setError(event.currentTarget.validationMessage);
    trigger.current?.focus();
  }

  return { input, error, selected, choose, invalid };
}

export function usePickerPopup(open, trigger, panel) {
  useLayoutEffect(() => {
    if (!open) return;
    const popup = panel.current;
    popup.showPopover?.();
    function place() {
      const anchor = trigger.current.getBoundingClientRect();
      const width = popup.offsetWidth;
      const height = popup.offsetHeight;
      const availableWidth = document.documentElement.clientWidth;
      const availableHeight = document.documentElement.clientHeight;
      const left = Math.max(8, Math.min(anchor.left, availableWidth - width - 8));
      const below = anchor.bottom + 6;
      const top = below + height <= availableHeight - 8 || anchor.top < height + 14
        ? Math.min(below, availableHeight - height - 8) : anchor.top - height - 6;
      popup.style.left = left + 'px';
      popup.style.top = Math.max(8, top) + 'px';
    }
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
      if (pickerPopover && popup.matches(':popover-open')) popup.hidePopover();
    };
  }, [open, trigger, panel]);
}
