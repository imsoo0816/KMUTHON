/** 온보딩·설정 입력 검증 */
import type { SemesterInput } from '../types/api';
import { dateStringToDayNumber, isValidDateString } from './datetime';

export interface FieldError<F extends string = string> {
  field: F;
  message: string;
}

export function validateSemester(input: Partial<SemesterInput>): FieldError<keyof SemesterInput>[] {
  const errors: FieldError<keyof SemesterInput>[] = [];
  if (!input.name?.trim()) errors.push({ field: 'name', message: '학기 이름을 입력해 주세요.' });
  // 주차 계산 기준이므로 개강일은 반드시 유효해야 함 (§4.2)
  if (!input.startDate || !isValidDateString(input.startDate)) {
    errors.push({ field: 'startDate', message: '개강일을 입력해 주세요.' });
  }
  if (!input.endDate || !isValidDateString(input.endDate)) {
    errors.push({ field: 'endDate', message: '종강일을 입력해 주세요.' });
  }
  if (
    input.startDate && input.endDate && isValidDateString(input.startDate) && isValidDateString(input.endDate) &&
    dateStringToDayNumber(input.startDate) > dateStringToDayNumber(input.endDate)
  ) {
    errors.push({ field: 'endDate', message: '종강일은 개강일 이후여야 해요.' });
  }
  return errors;
}

export function validateCourseName(name: string | undefined): FieldError<'name'>[] {
  return name?.trim() ? [] : [{ field: 'name', message: '과목명을 입력해 주세요.' }];
}
