// Explicitly simulated output for public synthetic-data demos. No external calls.
export const demoAi = {
  async analyze() {
    return '[시연용 가상 분석] 실제 사진을 인식한 결과가 아닙니다.\n가상 수업 자료가 저장되었습니다.';
  },
  async summarize(text) {
    return `[시연용 가상 요약] 실제 AI가 생성한 요약이 아닙니다.\n\n${text}`;
  },
  async analyzeTimetable() {
    const course = (name, days, startTime, endTime) => ({ name, schedules: days.map(weekday => ({ weekday, startTime, endTime })) });
    return JSON.stringify({ courses: [
      { name: '정수론', schedules: [{ weekday: 3, startTime: '10:00', endTime: '11:30' }, { weekday: 7, startTime: '00:00', endTime: '23:59' }] },
      course('암호학개론', [1, 3], '11:30', '13:00'), course('선형대수학', [2, 4], '09:00', '10:30'),
      course('이산수학', [2, 4], '10:30', '12:00'), course('미디어와 공동체', [1, 3], '15:00', '16:30'),
      course('민법의 이해', [5], '10:00', '13:00'),
    ], unreadableNotes: ['시연용 가상 시간표입니다. 업로드한 이미지는 분석되지 않았습니다.'] });
  },
};
