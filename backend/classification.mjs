// Dates and times are interpreted in the semester's IANA time zone.
function localParts(instant, timeZone) {
  const date = new Date(instant);
  if (Number.isNaN(date.getTime()) || typeof instant !== 'string' || !/(Z|[+-]\d\d:\d\d)$/i.test(instant)) {
    throw new TypeError('at must be an ISO 8601 timestamp with a timezone');
  }
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).formatToParts(date);
  return Object.fromEntries(parts.map(({ type, value }) => [type, value]));
}

function dayNumber(isoDate) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) throw new TypeError('Invalid date');
  const timestamp = Date.parse(`${isoDate}T00:00:00Z`);
  if (!Number.isFinite(timestamp) || new Date(timestamp).toISOString().slice(0, 10) !== isoDate) throw new TypeError('Invalid date');
  return timestamp / 86400000;
}

function isoDate(day) { return new Date(day * 86400000).toISOString().slice(0, 10); }

export function weekForDate(semester, date) {
  const start = dayNumber(semester.startDate);
  const end = dayNumber(semester.endDate);
  const current = dayNumber(date);
  if (end < start) throw new TypeError('Semester end precedes start');
  if (current < start || current > end) return null;
  const weekday = (new Date(start * 86400000).getUTCDay() + 6) % 7;
  const firstMonday = start - weekday;
  const weekNumber = Math.floor((current - firstMonday) / 7) + 1;
  const monday = firstMonday + (weekNumber - 1) * 7;
  return { weekNumber, weekStartDate: isoDate(Math.max(monday, start)), weekEndDate: isoDate(Math.min(monday + 6, end)) };
}

export function classifyCurrentClass(semester, schedules, at) {
  const p = localParts(at, semester.timezone || 'Asia/Seoul');
  const localDate = `${p.year}-${p.month}-${p.day}`;
  const week = weekForDate(semester, localDate);
  if (!week) return { status: 'needs_manual_selection', reason: 'outside_semester', suggestedWeekNumber: null };
  const weekday = ((new Date(`${localDate}T00:00:00Z`).getUTCDay() + 6) % 7) + 1;
  const time = `${p.hour}:${p.minute}:${p.second}`;
  const matches = schedules.filter(s => s.weekday === weekday && `${s.startTime}:00` <= time && time < `${s.endTime}:00`);
  const courses = new Set(matches.map(s => s.course.id));
  if (courses.size !== 1) return { status: 'needs_manual_selection', reason: courses.size ? 'ambiguous_schedule' : 'no_matching_schedule', suggestedWeekNumber: week.weekNumber };
  const match = matches[0];
  return { status: 'matched', course: match.course, ...week, schedule: { weekday: match.weekday, startTime: match.startTime, endTime: match.endTime } };
}
