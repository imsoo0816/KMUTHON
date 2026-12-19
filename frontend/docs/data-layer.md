# 데이터 계층 안내 (Claude Code 담당)

API 연동, 타입, mock, 상태 관리, 훅을 정리한 문서입니다. 화면(Codex 담당)은 `src/hooks`에서 훅만 가져다 씁니다.

## 폴더와 담당

| 경로 | 내용 | 담당 |
|---|---|---|
| `src/types/api.ts` | FE/BE 데이터 계약 (스펙 §5, §8) | Claude Code |
| `src/api/` | fetch 래퍼, REST 구현, mock 전환, Query 키, QueryClient | Claude Code |
| `src/mocks/` | 메모리 mock API와 데모 데이터 | Claude Code |
| `src/lib/` | 주차·수업 판정, 내보내기 문자열, EXIF, 클립보드/TXT | Claude Code |
| `src/stores/captureSession.ts` | 촬영 세션 상태 (외부 라이브러리 없음) | Claude Code |
| `src/hooks/` | 화면에서 쓰는 훅 | Claude Code |
| `src/config/` | 환경 변수 | Claude Code |
| `tests/` | 순수 로직 단위 테스트 (Vitest) | Claude Code |
| 화면, 컴포넌트, 스타일, `main.tsx`, 라우터, `package.json` | | Codex |

## Codex에 요청할 연결 작업

1. 의존성 추가: `@tanstack/react-query` (dependencies), `vitest` (devDependencies, `"test": "vitest run"`)
2. `main.tsx`에서 `QueryClientProvider`로 앱 감싸기

   ```tsx
   import { QueryClientProvider } from '@tanstack/react-query';
   import { queryClient } from './api/queryClient';
   // <QueryClientProvider client={queryClient}><App /></QueryClientProvider>
   ```

3. 촬영 탭 화면에서 `useCaptureSessionLifecycle()` 호출 (탭 이탈 시 수동 지정 해제)

## 환경 변수 (`.env.example`)

- `VITE_API_BASE_URL`: 백엔드 주소
- `VITE_USE_MOCK=true`: 백엔드 없이 mock으로 동작
- `VITE_FIXED_NOW`: 시연용 고정 시각 (예시 시간표로 시연할 때만)

mock 모드에서는 브라우저 콘솔의 `window.__mockControls`로 실패 상황을 재현할 수 있습니다.
예: `__mockControls.failNextUploads = 1`, `failNextAnalyses`, `failNextSummary`

## 화면별 훅

| 화면 | 훅 |
|---|---|
| 앱 진입 분기 | `useMe()` → `onboardingCompleted` |
| 온보딩 01~05 | `useCompleteOnboarding()`, 검증 `validateSemester`, `validateSchedule` (`lib/validation`, `lib/schedule`) |
| 촬영 06 | `useActiveSemester()`, `useCourses()`, `useCaptureTarget(semester)`, `useCapturePhoto(semester, courses, { onSaved, onFailed })`, `useCamera()`, `useCaptureSession(s => s.recentCaptures / s.pendingUploads)` |
| 촬영 06-B/C 선택 시트 | `useCourses()`, `getWeekOptions(semester)` (`lib/week`), `applyManualCaptureTarget(semester, target)` |
| 촬영 06-D 권한 | `useCamera().status === 'denied'`, `start()`로 다시 요청 |
| 아카이브 07 / 07-A | `useArchive(semesterId)`, `useGalleryPhotos(semesterId, courseId?)` → `groups` |
| 과목 상세 08 | `useCourseWeeks(courseId)` |
| 갤러리 09 / 분류 확인 10 | `useGalleryImport(semester, courseId)` |
| 주차 상세 11 | `useWeekDetail(courseId, week)` → `derived.fullTextBlocks`, `derived.summary`, `useGenerateSummary()`, `useRetryAnalysis()` |
| 사진 상세 12 | `usePhoto(id)`, `getAdjacentPhotoIds(week, id)` (`lib/collections`), `useMovePhoto()`, `useDeletePhoto()`, `useUpdatePhotoText()` |
| 내보내기 13 | `useExportSheet({ week, open, defaultMethod, initialMaterialType })` |
| 설정 14~16 | `useUpdateDefaultExportMethod()`, `useUpdateSemester()`, `useCreateCourse()` 등 `useCourses.ts` |

### `useCaptureTarget` 상태

- `auto`: 시간표 일치, 셔터 바로 사용
- `manual`: 이번 세션에 사용자가 지정한 위치
- `needs_selection`: 시간표 없음, 수업 중복, 학기 밖. 선택 전 셔터 비활성화 (`canCapture=false`)
- `loading` / `error` (`retry()`)

### 안내 문구

`lib/messages.ts`의 문구를 토스트에 그대로 사용합니다. 예: `captureSavedMessage()`, `CAPTURE_FAILED_MESSAGE`, `getErrorMessage(error)`

## 백엔드 확인 필요 사항

1. 아직 계약이 없는 응답 형태: `GET /semesters/:id/archive`, `GET /courses/:id/weeks`, `GET /semesters/:id/photos`, `GET /photos/:id` (`src/types/api.ts`에 FE 제안 표시)
2. `GET /semesters/:id/courses`가 과목마다 `schedules`를 함께 반환하는지
3. `GET /api/semesters` 목록 API 제공 여부, 또는 `/api/me`에 현재 학기 ID 포함 여부
4. 자동 분류 결과가 FE 예상과 다를 때 정책: `409 CLASSIFICATION_CONFLICT` 반환 (FE는 이 방식 기준으로 구현)
5. `sessionPhotoCount` 기준: 자동은 "같은 과목·같은 날짜의 카메라 사진 수", 수동은 `captureSessionId` 기준으로 구현
6. 요약 생성 방식: `202 + generating` 후 재조회 (동기 `200`이어도 FE는 동작함)
7. 분석 미완료 상태의 요약 요청 시 `SUMMARY_NOT_READY` 반환 여부
8. EXIF 추출 담당: 현재 FE가 JPEG만 추출. HEIC 등은 사용자가 주차를 직접 지정
9. 갤러리 등록 시 `classification` 의미: FE는 추천 주차 그대로면 `automatic`, 사용자가 바꾸면 `manual`
10. 사진이 있는 과목 삭제 정책 (mock은 409로 거부)
11. 인증 방식: 현재 `credentials: 'include'` (쿠키 세션 가정), 시연 단일 계정이면 무관
12. 오류 응답이 모두 `{ error: { code, message } }` 형식인지, `message`를 사용자 안내로 그대로 써도 되는지
