import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { TimetableReview, TimetableUpload } from './TimetableSettings';

vi.mock('../lib/app-context', () => ({
  useApp: () => ({ semester: { id: 'spring' }, back: vi.fn(), notify: vi.fn() }),
}));

it('offers the image picker before allowing analysis', () => {
  const html = renderToStaticMarkup(<TimetableUpload />);
  expect(html).toContain('aria-label="시간표 이미지 선택"');
  expect(html).toContain('accept="image/jpeg,image/png,image/webp"');
  expect(html).toMatch(/<button [^>]*disabled[^>]*>시간표 분석하기/);
});

it('groups equal times by weekday and keeps additional sessions on the same card', () => {
  const slot = { startTime: '11:30', endTime: '13:00' };
  const courses = [{ name: '암호학개론', schedules: [
    { weekday: 3, ...slot }, { weekday: 1, ...slot },
    { weekday: 5, startTime: '14:00', endTime: '15:00' },
  ] }];
  const html = renderToStaticMarkup(<TimetableReview result={{ courses, unreadableNotes: [] }} />);
  expect(html.match(/<li /g)).toHaveLength(1);
  expect(html).toContain('월, 수 · 11:30–13:00');
  expect(html).toContain('금 · 14:00–15:00');
  expect(html).not.toContain('확인이 필요한 내용');
});

it('shows uncertain readings separately from recognized classes', () => {
  const courses = [{ name: '정수론', schedules: [{ weekday: 3, startTime: '10:00', endTime: '11:30' }] }];
  const html = renderToStaticMarkup(<TimetableReview result={{ courses, unreadableNotes: ['목요일 수업명 확인'] }} />);
  expect(html).toContain('정수론');
  expect(html).toContain('수 · 10:00–11:30');
  expect(html).toContain('확인이 필요한 내용');
  expect(html).toContain('목요일 수업명 확인');
});
