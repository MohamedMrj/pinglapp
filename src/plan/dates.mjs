// Calendar dates as whole day numbers (days since 1970-01-01, UTC), so time zones and summer time never shift a day.
export const DAY = 86400000;
export const dayOf = (y, m, d) => Math.floor(Date.UTC(y, m - 1, d) / DAY);              // m is 1-12
export const ymd = n => { const t = new Date(n * DAY); return [t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()]; };
export const iso = n => ymd(n).map((v, i) => String(v).padStart(i ? 2 : 4, '0')).join('-');
export const weekday = n => (new Date(n * DAY).getUTCDay() + 6) % 7;                       // 0 = Monday … 6 = Sunday
// Today in the user's own time zone, as a day number.
export const today = (now = Date.now()) => { const t = new Date(now); return dayOf(t.getFullYear(), t.getMonth() + 1, t.getDate()); };
export const daysInMonth = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();

// ISO 8601 week number (Swedish "vecka"): weeks start on Monday; week 1 holds the year's first Thursday.
export function isoWeek(n) {
  const thu = n - weekday(n) + 3, [y] = ymd(thu);
  return 1 + Math.floor((thu - dayOf(y, 1, 1)) / 7);
}

export const MONTHS = {
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  sv: ['januari', 'februari', 'mars', 'april', 'maj', 'juni', 'juli', 'augusti', 'september', 'oktober', 'november', 'december'],
};
export const DAYS = { en: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], sv: ['mån', 'tis', 'ons', 'tor', 'fre', 'lör', 'sön'] };
const MON_RE = 'jan|feb|mar|apr|maj|may|jun|jul|aug|sep|okt|oct|nov|dec';
const monIndex = s => ['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'].indexOf(s.slice(0, 3).toLowerCase().replace('may', 'maj').replace('oct', 'okt')) + 1;

// A date written by a person: 2027-01-19, 2027/1/19, 19 jan 2027, jan 19 2027, 19/1/2027 (day first, as in Sweden), or
// without a year (19 jan, 19/1) taking `year`. Returns a day number or null.
export function parseDate(s, year) {
  s = String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
  let m;
  const ok = (y, mo, d) => (mo >= 1 && mo <= 12 && d >= 1 && d <= daysInMonth(y, mo) && y >= 1900 && y <= 2200) ? dayOf(y, mo, d) : null;
  if ((m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(s))) return ok(+m[1], +m[2], +m[3]);
  if ((m = /^(\d{1,2})[/.](\d{1,2})(?:[/.](\d{4}))?$/.exec(s))) return year == null && !m[3] ? null : ok(m[3] ? +m[3] : year, +m[2], +m[1]);
  if ((m = new RegExp(`^(\\d{1,2})(?:st|nd|rd|th|:e|:a)? (${MON_RE})[a-z]*\\.?(?: (\\d{4}))?$`).exec(s))) return year == null && !m[3] ? null : ok(m[3] ? +m[3] : year, monIndex(m[2]), +m[1]);
  if ((m = new RegExp(`^(${MON_RE})[a-z]*\\.? (\\d{1,2})(?:st|nd|rd|th)?,?(?: (\\d{4}))?$`).exec(s))) return year == null && !m[3] ? null : ok(m[3] ? +m[3] : year, monIndex(m[1]), +m[2]);
  return null;
}
// A length of time in days: 10d, 3 days, 2w, 2 weeks, 2 v, 2 veckor, 5 dagar.
export function parseDuration(s) {
  const m = /^(\d{1,4})\s*(d|days?|dagar?|w|wk|weeks?|v|veckor|vecka|m|months?|mån|månader|månad)$/i.exec(String(s || '').trim());
  if (!m) return null;
  const n = +m[1], u = m[2].toLowerCase();
  return /^(d|day|days|dag|dagar)$/.test(u) ? n : /^(m|month|months|mån|månad|månader)$/.test(u) ? n * 30 : n * 7;
}
