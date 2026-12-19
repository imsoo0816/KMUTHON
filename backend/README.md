# 백엔드 시연용 초기 구현

Node.js 24 이상이 필요합니다. 외부 패키지 설치 없이 실행할 수 있습니다. Node 내장 SQLite는 실험 기능으로 경고가 표시될 수 있습니다.

```sh
cd backend
npm start
```

서버는 `http://127.0.0.1:3000`에서 실행됩니다. `PORT`로 포트를 바꿀 수 있습니다. 로컬 개발 프론트의 출처를 허용하려면 예를 들어 `CORS_ORIGINS=http://localhost:5173 npm start`로 실행하세요. 복수 출처는 쉼표로 구분합니다. SQLite 데이터와 원본 사진은 기본적으로 `backend/data/`에 저장되며 Git에 포함되지 않습니다. `DATA_DIR`로 저장 위치를 바꿀 수 있습니다.

이 구현은 **인증이 없는 단일 사용자 로컬 시연용**입니다. 서버는 localhost에만 바인딩됩니다. 실제 사용자 데이터나 공개 배포에는 인증·사용자별 권한 관리·안전한 파일 저장을 먼저 구현해야 합니다.

가상 데이터만 사용하는 제한된 공개 시연은 [DEPLOY_DEMO.md](./DEPLOY_DEMO.md)를 참고하세요. 공개 시연은 모든 이용자가 자료를 공유하며 실제 AI가 아닌 표시된 모의 응답을 사용합니다.

## 현재 API

요청과 응답은 JSON이며, 사진 업로드만 multipart/form-data를 사용합니다. 상세 계약은 저장소의 `campus_archive_dev_spec.md`를 참고하세요.

| 메서드 | 경로 | 기능 |
|---|---|---|
| GET | `/api/health`, `/api/me` | 상태, 데모 사용자 설정 및 선택적 이름(`name`) |
| PATCH | `/api/me/settings` | 기본 내보내기 방식 변경 |
| POST | `/api/onboarding/complete` | 온보딩 완료 처리 |
| GET, POST | `/api/semesters` | 학기 목록 및 등록 |
| PATCH | `/api/semesters/:id` | 학기 수정 (사진이 있는 경우 날짜·시간대 변경 불가) |
| GET, POST | `/api/semesters/:id/courses` | 과목 목록 및 등록 |
| GET | `/api/courses/:id` | 과목과 수업 시간 상세 |
| PATCH, DELETE | `/api/courses/:id` | 과목명 수정 및 빈 과목 삭제 |
| GET, POST | `/api/courses/:id/schedules` | 수업 시간 목록 및 등록 |
| PATCH, DELETE | `/api/schedules/:id` | 수업 시간 수정 및 삭제 |
| POST | `/api/semesters/:id/timetable/analysis` | 시간표 이미지 분석 및 검토용 결과 반환 |
| POST | `/api/semesters/:id/timetable/confirm` | 확인된 시간표 등록 |
| GET | `/api/semesters/:id/current-class?at=...` | 시간대가 포함된 ISO 시각 기준 수업 분류 |
| POST | `/api/photos` | 사진 저장 및 분류, 재시도 중복 방지 |
| GET | `/api/semesters/:id/archive`, `/api/semesters/:id/photos` | 과목별 집계, 사진 목록 (`courseId` 필터 가능) |
| GET | `/api/courses/:id/weeks`, `/api/courses/:id/weeks/:weekNumber` | 주차 목록, 사진 상세 |
| GET | `/api/photos/:id`, `/api/photos/:id/image` | 사진 정보와 원본 |
| PATCH, DELETE | `/api/photos/:id` | 과목·주차 변경 및 삭제 |
| PATCH | `/api/photos/:id/analysis` | 추출 텍스트 직접 입력·수정 |
| POST | `/api/photos/:id/analysis/retry` | 사진 분석 재시도 |
| POST | `/api/courses/:id/weeks/:weekNumber/summary` | 주차 요약 생성 |

사진 등록은 `file`, `semesterId`, `source`, `classification`, `clientRequestId`가 필수입니다. 카메라 사진은 시간대가 포함된 `capturedAt`도 필수입니다. 수동 분류와 갤러리 사진은 `courseId`, `weekNumber`를 지정합니다. 자동 분류 시 예상 과목과 주차를 보내면 서버가 충돌을 검증합니다. JPEG·PNG·WebP 원본을 최대 10MB까지 받습니다. 같은 `clientRequestId`로 재시도하면 기존 결과를 반환합니다.

자동 촬영의 `sessionPhotoCount`는 같은 과목의 해당 날짜·수업 시간에 촬영한 사진을 셉니다. 수동 촬영에서는 `captureSessionId`를 전달하면 같은 세션·과목·주차의 촬영 장수를 응답에 포함합니다. 수업 시간표를 수정한 뒤에는 자동 촬영 장수가 변경된 시간표 기준으로 계산됩니다.

개강일이 포함된 월요일부터 1주 차로 계산하고, 학기 범위 밖이거나 일치하는 과목이 없거나 둘 이상인 경우 수동 선택이 필요합니다. 일정 시작은 포함하고 종료 시각은 제외합니다.

주차 목록과 상세의 `recordedDates`는 해당 주차 사진의 실제 촬영일을 학기 시간대로 바꿔 중복 없이 오름차순으로 제공하는 배열입니다. 촬영 시각을 알 수 없는 사진은 날짜 배열에 포함하지 않습니다.

시간표 분석은 `multipart/form-data`의 `file`로 JPEG·PNG·WebP 이미지를 받아 `{ courses: [{ name, schedules: [{ weekday, startTime, endTime }] }], unreadableNotes: [] }` 형태의 검토용 결과를 반환합니다. 분석 자체는 DB를 변경하지 않습니다. 이미지가 외부 AI API로 전달되며, AI 설정이 없으면 `ANALYSIS_UNAVAILABLE`을 반환합니다. `OPENAI_MODEL`은 이미지 입력과 구조화된 출력을 모두 지원해야 합니다. 실제 이미지 분석 품질은 아직 검증이 필요합니다.

사용자가 분석 결과를 확인·수정한 뒤 `/timetable/confirm`에 `courses` 배열을 JSON으로 전달하면 해당 학기의 **시간표 전체를 교체**합니다. 같은 이름의 기존 과목은 ID를 유지하며 기존 사진과 요약도 보존합니다. 새 과목은 추가하고 결과에 없는 기존 과목은 삭제하지 않되 기존 시간표에서 제외합니다. 과목명이 중복되거나 잘못된 시간이 있으면 변경을 적용하지 않습니다. 이 API는 프론트 확인 버튼과 연결해야 하며, 기존 데이터에서 과목명을 바꾸는 경우 별도 과목으로 취급합니다.

## 테스트

```sh
cd backend
npm test
```

## 가상 데이터로 시연하기

아카이브 이미지는 `fixtures/asset59/assets/`의 가상 판서 43장을 사용합니다. asset59에는 과목·날짜·텍스트가 포함되지 않아 기존 `fixtures/catchup_dummy_data_v2.zip`의 과목·시간표·촬영 날짜와 예시 텍스트·요약을 함께 사용합니다. 일부 사진은 기존 텍스트와 다를 수 있으므로 예시 텍스트와 요약에 이 사실을 표시합니다. 실제 OCR 결과가 아닙니다.

Python 3로 별도 DB를 생성합니다. 기존 경로가 있으면 작업이 중단되므로 실제 데이터가 덮어쓰이지 않습니다.

```sh
cd backend
python3 seed_demo.py --scenario archive --output demo-data/archive-asset59
python3 seed_demo.py --scenario camera --output demo-data/camera-asset59
```

완성 아카이브 시연에는 `DATA_DIR=demo-data/archive-asset59 npm start`를 실행합니다. 6과목, 사진 43장과 12개 주차 요약을 제공합니다. 촬영 시연에는 서버를 중지하고 `DATA_DIR=demo-data/camera-asset59 npm start`를 실행합니다. 촬영 시연에는 기존 사진 41장과 정수론 3주 차 사진 3장이 있습니다. 두 폴더는 서로 독립적이며 Git에 포함되지 않습니다.

V2는 시연을 위해 정수론을 일요일 00:00부터 23:59 이전까지 수업으로 설정합니다. 2026년 12월 20일에 실제 시각으로 촬영하면 3주 차로 분류되고, 일요일 촬영 장수는 0부터 시작합니다. `23:59`부터는 수업 시간에 포함되지 않습니다. 고정 재현 기준 시각은 `2026-12-20T00:35:00+09:00`이며, 서버 시계는 바뀌지 않습니다. 새로 생성한 시연 DB는 `/api/me`에 가상 사용자 이름을 포함합니다. 기존 DB에는 자동으로 이름 필드만 추가하며 값은 비어 있습니다.

사진 등록·이동·삭제 및 텍스트 수정 시 주차의 `contentVersion`이 증가합니다. 사진이 있는 학기의 날짜나 시간대 변경은 기존 주차와의 불일치를 막기 위해 현재 제한합니다. 사진 이동·삭제 시 원본 주차와 대상 주차의 버전이 갱신됩니다.

## 이미지 분석 및 요약 설정

OpenAI Responses API를 이용하는 선택 기능입니다. `OPENAI_API_KEY`와 이미지 입력을 지원하는 `OPENAI_MODEL` 환경 변수를 모두 설정하면 새로 저장한 사진을 비동기로 분석합니다. 예를 들어 본인에게 이용 권한이 있는 모델 이름을 `OPENAI_MODEL`에 지정하세요. 키는 서버 환경에만 보관하고 저장소나 프론트엔드에 넣지 않습니다. 실제 호출은 API 사용료가 발생할 수 있습니다.

이 기능을 설정하면 **사진 원본과 요약 대상 텍스트가 OpenAI로 전송됩니다.** 촬영 및 외부 처리에 필요한 동의를 확인한 자료로만 사용하세요. `store: false`로 요청합니다. 설정이 없으면 사진은 `pending`으로 저장되며 분석이 자동으로 실행되지 않습니다. 이후 설정을 추가하고 서버를 재시작한 뒤 사진별 재시도 API를 호출할 수 있습니다. 처리 중 서버가 종료되면 상태는 재시작 시 `failed`가 됩니다.

모든 사진의 분석이 완료되면 주차 요약 생성 API를 호출할 수 있습니다. 요약 중 자료가 변경되면 결과를 저장하지 않고 재시도를 요청합니다. 저장된 요약이 이후 자료 변경으로 오래되면 `stale`로 표시됩니다. 분석 텍스트의 오류는 직접 수정할 수 있습니다.

한 서버 프로세스에서 같은 주차와 버전의 요약 요청이 동시에 들어오면 하나의 AI 요청을 공유합니다. 같은 사진의 `clientRequestId`로 업로드 요청이 동시에 들어와도 기존 저장 결과를 반환합니다.

실제 인증, 다중 사용자 권한 및 배포 설정은 아직 구현되지 않았습니다. 내보내기 문자열 생성은 명세서대로 프론트에서 처리합니다.
