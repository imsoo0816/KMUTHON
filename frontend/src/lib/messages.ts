/** 사용자 안내 문구 (§4.3, §8.5). 화면에서는 이 문구를 그대로 토스트·안내에 사용합니다. */
import type { ApiErrorCode } from '../types/api';
import { ApiError } from '../api/client';

export function captureSavedMessage(courseName: string, weekNumber: number): string {
  return `${courseName} · ${weekNumber}주차에 저장했어요.`;
}

export const CAPTURE_FAILED_MESSAGE = '저장하지 못했어요. 다시 시도해 주세요.';
export const COPY_SUCCESS_MESSAGE = '클립보드에 복사했어요.';
export const COPY_FAILED_MESSAGE = '복사하지 못했어요. 미리보기에서 직접 선택해 복사해 주세요.';
export const DOWNLOAD_SUCCESS_MESSAGE = 'TXT 파일을 저장했어요.';

const ERROR_MESSAGES: Partial<Record<ApiErrorCode, string>> = {
  NEEDS_MANUAL_SELECTION: '저장할 과목과 주차를 선택해 주세요.',
  CLASSIFICATION_CONFLICT: '수업 시간이 바뀌었어요. 과목과 주차를 확인해 주세요.',
  INVALID_WEEK: '주차를 다시 선택해 주세요.',
  INVALID_SCHEDULE: '수업 시간을 확인해 주세요.',
  UPLOAD_FAILED: CAPTURE_FAILED_MESSAGE,
  UNSUPPORTED_IMAGE: '지원하지 않는 이미지예요.',
  ANALYSIS_FAILED: '텍스트 분석에 실패했어요. 다시 시도해 주세요.',
  SUMMARY_NOT_READY: '아직 분석이 끝나지 않았어요.',
  SUMMARY_FAILED: '요약을 만들지 못했어요. 다시 시도해 주세요.',
  UNAUTHORIZED: '다시 로그인해 주세요.',
  NOT_FOUND: '자료를 찾을 수 없어요.',
  NETWORK_ERROR: '네트워크 연결을 확인해 주세요.',
};

/** 오류 → 사용자 문구. 서버 message가 있으면 우선 사용 */
export function getErrorMessage(error: unknown, fallback = '문제가 생겼어요. 다시 시도해 주세요.'): string {
  if (error instanceof ApiError) {
    return error.serverMessage || ERROR_MESSAGES[error.code as ApiErrorCode] || fallback;
  }
  return fallback;
}
