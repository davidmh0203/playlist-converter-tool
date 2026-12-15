# Playlist Converter Tool — 음악 재생목록 변환 UI

**지니·멜론 곡 목록을 읽고 YouTube 검색 결과를 확인·수정해 재생목록으로 만드는 React 프로토타입입니다.**

## 문제 정의와 해결 방식

| 문제 | 구현 방식 |
| --- | --- |
| 다른 음악 앱으로 옮길 때 곡을 다시 찾아야 함 | URL에서 곡 정보 추출 후 YouTube 검색 |
| 자동 검색이 다른 영상과 연결됨 | 검색어 수정과 YouTube URL 직접 입력 |
| 긴 변환 작업의 상태를 알기 어려움 | 곡별 상태·진행률·결과 링크 표시 |
| 브라우저가 원본 페이지를 직접 읽기 어려움 | Cloudflare Worker/Supabase 함수에 파싱 요청 |

## 기술 스택

React 18 · TypeScript · Vite · Radix UI · Tailwind 관련 스타일 · Cloudflare Workers · Hono · Supabase · Google OAuth · YouTube API

## 주요 구조

- `src/App.tsx`: 파싱·검색·수동 매칭·재생목록 생성 흐름
- `src/components/SongList.tsx`: 곡별 결과
- `src/components/ProgressDisplay.tsx`: 작업 상태
- `src/components/LoginButton.tsx`: 로그인 팝업 흐름
- `cloudflare-worker/src/index.ts`: 서버 측 파싱과 YouTube API 연결
- `src/supabase/functions/server/`: Supabase 함수 구현
- `Web (mobile + desktop)/`: 로그인 버튼 원본 디자인 에셋

## 실행

```bash
npm install
cp .env.example .env
npm run dev
```

.env에 본인 Supabase 프로젝트와 프론트 API 주소를 설정합니다. 기존 프로젝트에 연결된 공개 anon 설정도 복제하지 않고 환경 변수로 교체했습니다.

Worker를 사용할 경우 별도 터미널에서 실행합니다.

```bash
npx wrangler secret put SUPABASE_URL
npx wrangler secret put SUPABASE_SERVICE_ROLE_KEY
npx wrangler secret put YOUTUBE_API_KEY
npm run worker:dev
```

Google OAuth와 Supabase 인증 제공자·리다이렉트 설정도 본인 환경으로 준비해야 합니다. 서비스 역할 키는 프론트의 VITE_ 변수에 넣지 않습니다.

## 구현 범위와 관련 버전

개인 키와 외부 서비스 연결 없이 전체 변환은 동작하지 않습니다. 원본 사이트 구조와 YouTube 할당량에 따라 실패가 생길 수 있습니다. 대규모 재생목록·인증·파서 통합은 별도 실행 검증이 필요합니다.

이 저장소는 UI와 수동 매칭 흐름을 보관한 별도 작업 버전입니다. 매칭 전략·이력·D1/KV 설계를 확장한 버전은 [Genie2YT Enhanced](https://github.com/davidmh0203/genie2yt-enhanced)에서 확인할 수 있습니다.

원 디자인: [Playlist Converter Tool (Figma)](https://www.figma.com/design/bDICGGt28THxj7nMmiRn0s/Playlist-Converter-Tool). 포함된 `src/Attributions.md`의 출처 안내를 함께 확인합니다.

