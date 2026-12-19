import { describe, expect, it } from 'vitest';
import { parseSummary } from './summaryFormat';

describe('주차 요약 구조 나누기', () => {
  it('제목 앞 문단, 제목, 목록을 섹션으로 나눈다', () => {
    const text = '이번 주에는 페르마의 소정리를 학습했다.\n\n## 주요 내용\n- 페르마의 소정리\n  p가 소수일 때 성립한다.\n- 합동식의 성질\n\n## 주요 예제\n1. 3^4 mod 5';
    expect(parseSummary(text)).toEqual([
      { heading: null, blocks: [{ type: 'paragraph', text: '이번 주에는 페르마의 소정리를 학습했다.' }] },
      { heading: '주요 내용', blocks: [{ type: 'list', items: ['페르마의 소정리\np가 소수일 때 성립한다.', '합동식의 성질'] }] },
      { heading: '주요 예제', blocks: [{ type: 'list', items: ['3^4 mod 5'] }] },
    ]);
  });
  it('굵은 글씨 제목과 • 목록도 읽는다', () => {
    expect(parseSummary('**주요 내용**\n• 합동식')).toEqual([{ heading: '주요 내용', blocks: [{ type: 'list', items: ['합동식'] }] }]);
  });
  it('구조가 없으면 문단 하나로 둔다', () => {
    expect(parseSummary('첫 줄\n둘째 줄')).toEqual([{ heading: null, blocks: [{ type: 'paragraph', text: '첫 줄\n둘째 줄' }] }]);
  });
});
