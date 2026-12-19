// Explicitly simulated output for public synthetic-data demos. No external calls.
export const demoAi = {
  async analyze() {
    return '저장된 사진을 확인해 주세요.';
  },
  async summarize(text) {
    return text;
  },
  async analyzeTimetable() {
    const course = (name, days, startTime, endTime) => ({ name, schedules: days.map(weekday => ({ weekday, startTime, endTime })) });
    return JSON.stringify({ courses: [
      { name: '정수론', schedules: [{ weekday: 3, startTime: '10:00', endTime: '11:30' }, { weekday: 7, startTime: '00:00', endTime: '23:59' }] },
      course('암호학개론', [1, 3], '11:30', '13:00'), course('선형대수학', [2, 4], '09:00', '10:30'),
      course('이산수학', [2, 4], '10:30', '12:00'), course('미디어와 공동체', [1, 3], '15:00', '16:30'),
      course('민법의 이해', [5], '10:00', '13:00'),
    ], unreadableNotes: [] });
  },
};
