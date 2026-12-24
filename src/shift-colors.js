export const shiftOrder = [
  'Full Day / 24 hours',
  'Morning',
  'Afternoon',
  'Evening',
  'Night',
];

export const shiftColorKeys = {
  'Full Day / 24 hours': 'full-day',
  Morning: 'morning',
  Afternoon: 'afternoon',
  Evening: 'evening',
  Night: 'night',
};

const shiftDisplayNames = {
  'Full Day / 24 hours': 'Full Day Shift',
  Morning: 'Morning Shift',
  Afternoon: 'Afternoon Shift',
  Evening: 'Evening Shift',
  Night: 'Night Shift',
};

export function shiftColorKey(shift) {
  return shiftColorKeys[shift] ?? 'custom';
}

export function shiftDisplayName(shift) {
  return shiftDisplayNames[shift] ?? shift;
}

export function sortShifts(list) {
  const rank = (name) => {
    const index = shiftOrder.indexOf(name);
    return index === -1 ? shiftOrder.length : index;
  };
  return [...list].sort((first, second) => rank(first) - rank(second));
}

export function formatShiftRange(timing, fullDayShift = 'Full Day / 24 hours', shift = '') {
  if (shift === fullDayShift) return '';
  if (!timing?.start || !timing?.end) return '';
  return `${timing.start} – ${timing.end}`;
}
