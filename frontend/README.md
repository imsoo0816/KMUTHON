# 수업 기록 아카이브 프론트엔드

React, TypeScript, Vite 기반 모바일 우선 웹 앱입니다. 화면과 동작은 저장소의 `campus_archive_dev_spec.md` 및 FINAL 와이어프레임을 기준으로 구성했습니다.

## 실행

Node.js 24 이상을 사용합니다. 저장소 루트에서 백엔드를 먼저 실행합니다.

```sh
cd backend
npm start
```

별도 터미널에서 프론트를 실행합니다.

```sh
cd frontend
npm ci
npm run dev
```

브라우저에서 Vite가 출력한 주소를 엽니다. 개발 서버는 `/api`를 로컬 백엔드 3000번 포트로 프록시합니다. 별도 API 주소는 `VITE_API_BASE_URL`로 지정하고 백엔드 CORS를 설정합니다.

## 검증

```sh
npm run lint
npm test
npm run build
```

## 구성

- `src/components/ui.tsx` 공통 입력, 버튼, 탭, 시트
- `src/features/Setup.tsx` 온보딩 및 설정
- `src/features/Camera.tsx` 카메라, 수업 선택, 자동 저장
- `src/features/Archive.tsx` 아카이브, 주차·사진 상세, 내보내기
- `src/features/Import.tsx` 기존 사진 선택 및 분류
- `src/lib/` API 계약, 날짜, EXIF, 내보내기 문자열

사진 추가 화면의 시연용 갤러리는 asset59의 가상 이미지 15장(수업 6장, 일상 9장)을 사용합니다. 이 이미지에는 촬영일이 없으므로 사용자가 등록할 주차를 선택합니다. 시간표 이미지 예시는 `public/demo-timetable.png`에 있지만 자동으로 업로드되지는 않습니다. 아카이브용 이미지 43장은 백엔드 시연 데이터에서 제공됩니다.

## 협업 및 시연 유의 사항

화면은 `features/`에서 공통 UI를 조합합니다. API 호출과 요청·응답 타입은 `lib/api.ts`, `lib/types.ts`에 모았습니다. 계약을 변경할 때 백엔드와 함께 확인해 주세요. 작업 이슈는 GitHub #1–#8입니다.

백엔드는 단일 로컬 시연 계정입니다. 로그인 화면의 입력 정보는 저장하거나 인증하지 않습니다. 실제 사용자 인증과 공개 배포는 별도 작업이 필요합니다. 카메라 접근은 localhost 또는 HTTPS와 브라우저 권한이 필요합니다. 기기 카메라 촬영 대체 입력을 제공합니다.

OCR 및 요약은 백엔드의 AI 환경 설정에 따라 작동합니다. 설정하지 않으면 사진은 저장되며 분석은 대기 상태로 남습니다. 사진의 텍스트는 상세 화면에서 직접 입력할 수 있습니다. 외부 AI 처리와 촬영에는 필요한 동의를 확인해 주세요.

## 시연 환경

우선 iPhone 17 Pro Safari 세로 화면에서 시연합니다. 402×874 CSS px을 디자인 기준으로 삼고 Safari 도구 막대와 안전 영역에 따라 화면을 조정합니다. 시연 화면이 만족스럽지 않으면 노트북 브라우저로 전환합니다.

실제 iPhone에서 카메라를 사용하려면 신뢰할 수 있는 HTTPS 주소와 카메라 권한이 필요합니다. 같은 Wi-Fi의 HTTP 주소에서는 카메라가 제한될 수 있습니다. 기기에서 화면 이동, 키보드, 하단 버튼, 카메라 권한을 확인해 주세요. 흐름별 검증 기준은 [DEMO_FLOW.md](./DEMO_FLOW.md)에 정리했습니다.
