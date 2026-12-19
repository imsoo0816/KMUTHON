import { describe, expect, it } from 'vitest';
import { layoutWeek } from './timetable';
function course(id: string, weekday: number, startTime: string, endTime: string) {
  return { id, name: id, semesterId: 's', schedules: [{id, courseId: id, weekday, startTime, endTime}] };
}

describe('week grid', () => {
  it('lays out the demo week including Sunday without stretching the grid to midnight', () => {
    const { hours, blocks } = layoutWeek([course('일', 7, '00:00', '23:59'), course('월', 1, '11:30', '13:00')]);
    expect(hours).toEqual([9,10,11,12,13,14,15,16,17]);
    expect(blocks[0]).toMatchObject({top: 2.5, height: 1.5, weekday: 1});
    expect(blocks[1]).toMatchObject({top: 0, height: 8, weekday: 7, allDay: true});
  });
  it('extends to include early and evening classes', () => {
    const {hours,blocks} = layoutWeek([course('a', 3, '07:15', '08:30'), course('b', 4, '18:30', '20:15')]);
    expect([hours[0], hours.at(-1)]).toEqual([7,21]);
    expect(blocks[0].top).toBe(.25);
    expect(blocks[1].height).toBe(1.75);
  });
  it('keeps adjacent classes full-width and simultaneous ones side by side', () => {
    const {blocks} = layoutWeek([course('a', 2, '09:00', '10:30'), course('b', 2, '10:00', '11:00'),
      course('c', 2, '11:00', '13:00'), course('d', 3, '09:00', '10:30')]);
    expect(blocks.map(s => [s.column,s.columns])).toEqual([[0,2],[1,2],[0,1],[0,1]]);
  });
});
