import type { CourseDetail } from './types';

const minutes = (time: string) => {
  const [hours, mins] = time.split(':').map(Number);
  return hours * 60 + mins;
};

/** Positions are in hours from the visible grid's start, including fractional hours. */
export function layoutWeek(courses: CourseDetail[]) {
  const slots = courses.flatMap(c => c.schedules.map(s => ({
    ...s, name: c.name, courseId: c.id,
    start: minutes(s.startTime), end: minutes(s.endTime),
    allDay: s.startTime === '00:00' && s.endTime === '23:59',
    column: 0, columns: 1,
  }))).sort((a, b) => a.weekday - b.weekday || a.start - b.start || b.end - a.end);
  // The demo has a full Sunday slot. Show its true hours on the block without adding 16 empty rows.
  const timed = slots.filter(s => !s.allDay);
  const first = Math.min(9, ...timed.map(s => Math.floor(s.start / 60)));
  const last = Math.max(17, ...timed.map(s => Math.ceil(s.end / 60)));

  // Only concurrent classes share a column. Touching intervals are separate groups.
  let group: typeof slots = [];
  let ends: number[] = [];
  for (const slot of slots) {
    if (group[0]?.weekday !== slot.weekday || ends.every(end => end <= slot.start)) {
      group = [];
      ends = [];
    }
    const free = ends.findIndex(end => end <= slot.start);
    slot.column = free === -1 ? ends.length : free;
    ends[slot.column] = slot.end;
    group.push(slot);
    for (const other of group) other.columns = ends.length;
  }
  const hours = Array.from({length: last - first + 1}, (_, i) => first + i);
  const blocks = slots.map(s => ({
    ...s,
    top: s.allDay ? 0 : s.start / 60 - first,
    height: s.allDay ? last - first : (s.end - s.start) / 60,
  }));
  return { hours, blocks };
}
