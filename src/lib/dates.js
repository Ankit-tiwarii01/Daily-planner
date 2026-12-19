const pad = (n) => String(n).padStart(2, '0');

export const toKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseKey = (k) => {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y, m - 1, d);
};
export const todayKey = () => {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  const part = (type) => parts.find((item) => item.type === type).value;
  return `${part('year')}-${part('month')}-${part('day')}`;
};
export const addDays = (k, n) => {
  const d = parseKey(k);
  d.setDate(d.getDate() + n);
  return toKey(d);
};
export const daysInMonth = (y, m) => new Date(y, m + 1, 0).getDate();
export const monthRange = (y, m) => [`${y}-${pad(m + 1)}-01`, `${y}-${pad(m + 1)}-${pad(daysInMonth(y, m))}`];
export const yearRange = (y) => [`${y}-01-01`, `${y}-12-31`];
export const keyOf = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`;

export const eachDay = (start, end) => {
  const out = [];
  let k = start;
  while (k <= end && out.length < 4000) {
    out.push(k);
    k = addDays(k, 1);
  }
  return out;
};

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const MONTHS_SHORT = MONTHS.map((m) => m.slice(0, 3));

export const longDate = (k) => parseKey(k).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
export const weekday = (k) => parseKey(k).toLocaleDateString('en-US', { weekday: 'long' });

/** Cells of a month grid (Monday first). Each cell is a date key or null. */
export function monthGrid(y, m) {
  const first = (new Date(y, m, 1).getDay() + 6) % 7;
  const cells = Array(first).fill(null);
  for (let d = 1; d <= daysInMonth(y, m); d++) cells.push(keyOf(y, m, d));
  while (cells.length % 7) cells.push(null);
  return cells;
}
