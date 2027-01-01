<div align="center">

# 💰 자산 플래너 (Asset Planner)

**개인 순자산 통합 관리 · 실시간 주식/ETF & 공공데이터 연동 · 시나리오 시뮬레이터 · Remote MCP 서버**

[![Version](https://img.shields.io/badge/version-2.8.8-3182F6?style=flat-square)](https://github.com/GwonSun-Seong/Asset-Management)
[![React](https://img.shields.io/badge/React-18.3-61DAFB?style=flat-square&logo=react&logoColor=black)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-5.4-646CFF?style=flat-square&logo=vite&logoColor=white)](https://vitejs.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind-3.4_PostCSS-38B2AC?style=flat-square&logo=tailwind-css&logoColor=white)](https://tailwindcss.com/)
[![Supabase](https://img.shields.io/badge/Supabase-Auth%20%26%20RLS-3ECF8E?style=flat-square&logo=supabase&logoColor=white)](https://supabase.com/)
[![Cloudflare Pages](https://img.shields.io/badge/Cloudflare_Pages-Functions-F38020?style=flat-square&logo=cloudflare&logoColor=white)](https://pages.cloudflare.com/)
[![MCP](https://img.shields.io/badge/MCP-OAuth_2.1_PKCE-8B5CF6?style=flat-square)](https://modelcontextprotocol.io/)
[![PWA](https://img.shields.io/badge/PWA-Ready-5A0FC8?style=flat-square)](https://web.dev/progressive-web-apps/)

</div>

---

## 📌 프로젝트 소개

**자산 플래너(Asset Planner)** 는 흩어져 있는 예·적금, 국내·미국 주식/ETF, 연금, 부동산, 자동차, 대출을 하나의 풀블리드(Full-bleed) 핀테크 워크스페이스에서 통합 관리하고, **장기 자산 성장 시뮬레이션 · 월급날 공휴일 자동 정산 · 2026 연말정산 미리보기 · 공공데이터(청약홈·KRX 금현물·특일) 연동 · Remote MCP 서버(Gemini 등 외부 AI 실시간 연결)** 까지 제공하는 개인 재무 플랫폼입니다.

- **배포 URL**: `https://asset-management-c5a.pages.dev`
- **MCP 엔드포인트**: `https://asset-management-c5a.pages.dev/mcp` (Read-Only · OAuth 2.1 PKCE)
- **핵심 철학**:
  - **고밀도 핀테크 UX**: 호버 인라인 편집, `Ctrl+K` 통합 검색, `Ctrl+S` DB·히스토리 동시 저장, 로컬↔클라우드 충돌 해결기
  - **종단간 보안 & 최소 권한**: AES-256 클라이언트 암호화(E2EE), Supabase Row-Level Security(RLS), Origin 잠금 Edge 프록시, 읽기 전용 MCP
  - **AI 친화적 데이터 파이프라인**: 토큰 최적화 AI 마크다운 브리핑 내보내기 + OAuth 2.1 기반 Remote MCP 서버 직접 연동

---

## ✨ 핵심 기능

### 1. 통합 자산 관리 · 실시간 시세 · 자동 정산
- **8대 자산 섹터 통합 대시보드**: `입출금통장 · 저축 · 투자 · 연금 · 부동산 · 자동차 · 기타 · 대출(부채)` 8개 섹터를 통일된 컬러 팔레트와 인터랙티브 비중 바로 시각화하고 클릭 드릴다운 지원.
- **실시간 국내·미국 주식/ETF 시세 및 물타기/불타기(`+매수`)**:
  - 토스증권 API(`toss-api`) 연동으로 국내·미국 종목 실시간 현재가, 원/달러 고시 환율, 국내·미국 증시 운영 일정 자동 반영.
  - 종목별 **`+매수` 시뮬레이터**(추가 매수 수량·단가 입력 시 예상 평단가·수익률 즉시 계산 후 원클릭 반영) 및 **무매도(No-Sell) 신규 자금 리밸런싱** 모드 지원.
  - **Finviz 스타일 포트폴리오 트리맵 히트맵**으로 자산군/계좌별 비중과 당일 등락률을 한눈에 조망.
- **꼬리표·유입표 기반 원클릭 계좌 이체 (`AccountTransferModal`)**:
  - 각 계좌에 매핑된 목적별 자금 꼬리표(출금·유입)를 모아 **원클릭 일괄 정산/이체** 및 일반 계좌 간 단건 이체 지원.
- **월급날 공휴일 자동 정산 (`PaydaySettlementModal`)**:
  - **한국천문연구원 특일 API**와 연동해 월급날이 주말·법정공휴일·대체공휴일일 경우 실제 입금 영업일을 자동 산출 (`1일` 월급은 익영업일 `+1`, `2일~말일`은 직전 영업일 `-1`).
  - 월급 입금, 고정 저축·투자, 원리금균등/원금균등 대출 상환을 한 번의 확인으로 자동 반영.
- **워크스페이스 생산성 기능**:
  - **`Ctrl+K` 통합 검색 (`GlobalSearchModal`)**: 자산·부채 계좌, 보유 종목(티커/종목명), 부가기능, 탭·액션까지 단일 커맨드 팔레트에서 즉시 이동.
  - **`Ctrl+S` 원클릭 저장**: 클라우드 DB 저장과 오늘자 순자산 히스토리 스냅샷 기록을 동시에 동기화.
  - **30초 퀵 온보딩 (`QuickOnboardingModal`) & 로컬↔클라우드 충돌 해결기**: 초기 진입 장벽을 낮추고 다중 기기 편집 시 JSON 백업 포함 안전한 병합 지원.
  - **프라이빗 모드(금액 마스킹)**, 카드 밀도/뷰 모드 클라우드 동기화, A4 분할 PDF 리포트 및 **토큰 효율화 AI 마크다운 브리핑(`AiBriefingExportModal`)** (섹션/메모 선택·금액 익명화 지원).

### 2. 장기 자산 시뮬레이션 · 히스토리 분석
- **Web Worker 기반 50년 장기 성장 시뮬레이터 (`projection.worker.js`)**:
  - 메인 스레드 차단 없이 연도별 순자산·섹터별 복리 추이, 스노우볼 구간 가속도, **통합 자산 & 멀티 시나리오 비교**, 생애 이벤트 타임라인 보드(`LifeEventTimelineBoard`) 및 목표 단계별 Diff 배지 제공.
  - **FIRE 시계(`FireClockSimulator`)** 로 은퇴 시점·목표 달성 속도를 직관적으로 시각화.
- **히스토리 정밀 분석 (`HistoryAnalyticsExtras`, `SnapshotDiffViewer`)**:
  - 차트 상시 드래그 구간 비교(Drag-to-Diff), 주요 시점 별표 핀 고정, 섹터 누적 영역 채우기, MDD(최대 낙폭) 추적, P85 월간 수익률 매트릭스.

### 3. 특화 금융 도구 (7종) & 미니게임 (3종)
`ExtraFeaturesView`에서 **금융 계산기·분석 도구** 행과 **미니게임·시뮬레이션** 행을 동일한 **10열 고정 그리드**로 정렬해 제공합니다.

| 구분 | 기능 | 주요 내용 |
| :--- | :--- | :--- |
| 🛠️ 금융 도구 | **🧾 2026 연말정산 미리보기** | 3단계 맞춤 프로필 퀴즈 위저드(`TaxProfileWizardModal`), 조건부 공제 항목 동적 노출, 2026 개정 세법 산출과정 및 클라우드 동기화 |
| 🛠️ 금융 도구 | **🏢 청약홈 분양 공고** | 한국부동산원 API 기반 최근 90일 공고 조회, **월간 캘린더 뷰(접수기간 바·당첨자 발표일) & 목록 뷰**, 전국 17개 시·도 + 전체 시/군/구 필터, ⭐ 즐겨찾기 지역 DB 동기화 |
| 🛠️ 금융 도구 | **🏠 전세·월세·매매 비교기** | 보증금 기회비용, 전세대출 소득공제/월세 세액공제, 취득·보유세, 집값 상승률(경기권 최근 실데이터 기본값) 반영 손익분기 그래프 & 설정값 DB 저장 |
| 🛠️ 금융 도구 | **🛒 기회비용 판독기** | 내 순자산 체급·시급·복리 수익률 기반 소비 승인/은퇴 지연 판결 |
| 🛠️ 금융 도구 | **🪜 분할 익절 계산기** | 사다리 구간별 목표 매도 실현수익 및 잔여 물량 본전 방어 주가 산출 (클라우드 동기화) |
| 🛠️ 금융 도구 | **💱 환율 민감도 분석** | 미국 직투 + 국내 상장 미국 ETF(환노출/환헤지 자동 판별) 합산 환율·증시 복합 스트레스 테스트 |
| 🛠️ 금융 도구 | **🎯 목표 달성 계산기** | `N년 뒤 M억` 달성에 필요한 월 추가 저축액 vs 목표 수익률 역산 |
| 🎮 미니게임 | **📈 단타 트레이딩** | 랜덤 차트 기반 `롱 매수 · 숏 매수 · 매도` 3버튼 아케이드 차트 게임 |
| 🎮 미니게임 | **🎰 노후 인생 가챠** | 내 순자산·저축률 스탯에 따라 확률이 변동하는 65세 은퇴 5대 라이프스타일 슬롯 |
| 🎮 미니게임 | **🚗 정밀 주차 게임** | 평행/T자/사선/지하 기둥 코스, PDC 센서·후방 가이드라인·차종 선택 지원 |

### 4. 커뮤니티 & 실시간 시장 위젯
- **자산 커뮤니티 (`CommunityView`)**: 포트폴리오 플렉스 카드 공유, 게시글·댓글, 팔로우/프로필 배지, **커뮤니티 내 포트폴리오 비교**, 이미지 용량/SVG 업로드 보안 가드.
- **실시간 시장·환율·금현물 모달 (`MarketTickerSlide`)**: USD/KRW 실시간 고시 환율, 국내·미국 증시 세션 현황, **KRX 금현물 시세(1g / 1돈)** 를 한 곳에서 확인.

---

## 🤖 Remote MCP 서버 (Gemini 등 외부 AI 연동)

Cloudflare Pages Functions 위에 **OAuth 2.1 + PKCE(`S256`)** 인증을 적용한 **읽기 전용(Read-Only) Remote MCP 서버**를 내장하고 있습니다. 별도 비밀키를 수동 발급할 필요 없이, Gemini 커넥터 등 MCP 지원 클라이언트에서 본인 Google 계정으로 OAuth 로그인하면 즉시 내 최신 포트폴리오를 질의할 수 있습니다.

- **MCP 서버 URL**: `https://asset-management-c5a.pages.dev/mcp`
- **OAuth 메타데이터**:
  - `/.well-known/oauth-protected-resource` (및 `/mcp` 하위 경로)
  - `/.well-known/oauth-authorization-server`
  - `/oauth/register` (Dynamic Client Registration), `/oauth/authorize`, `/oauth/callback`, `/oauth/token`
- **제공 MCP Tools (3종 통합 · 모두 Read-Only)**:
  1. `get_portfolio_briefing` — 웹 AI 브리핑과 동급의 통합 마크다운을 단 1회 호출로 반환 (핵심 요약·할부 반영 실저축여력, 계좌별 예수금/월납입/꼬리표 `[용처]`·`[유입예정]` 분리, 대출 상환조건, 보유 종목·달러 환노출·당일 등락률, 고정지출/할부/예정 이벤트, 8대 섹터 리밸런싱 괴리, 히스토리 MDD·장기 압축 추이; `sections`/`stock_category` 선택 필터 지원)
  2. `get_tax_preview` — 2026 연말정산 미리보기 저장값 중 0원/미입력 필드를 제외한 유효 항목만 4줄 압축 조회
  3. `get_memos` — 투자 원칙 및 메모 목록·본문 조회
- **보안 경계**:
  - Supabase **Service Role Key를 사용하지 않고**, 사용자의 OAuth Access Token으로 **Supabase RLS 정책을 그대로 통과**하며 `GET` 조회만 허용(`POST/PATCH/DELETE` 불가).
  - **보안 강화 모드(사용자 비밀번호 E2EE)** 사용 계정은 서버가 복호화 키를 보유하지 않으므로 MCP 조회가 의도적으로 차단됩니다(앱 내 암호화 설정 모달에 명시).

---

## 🏛️ 공공데이터포털 (`data.go.kr`) 연동

브라우저에 API 키를 노출하지 않도록 Cloudflare Pages Function(`functions/public-api.js`)에서 서버 측 프록시 + Origin 검증 + Edge Cache(`caches.default`)로 3종의 공공 API를 연동합니다.

| 타입 (`?type=`) | 제공 기관 · API | 활용처 | Edge 캐시 TTL |
| :--- | :--- | :--- | :--- |
| `holidays` | 한국천문연구원 특일 정보 | 월급날 공휴일·대체공휴일 영업일 자동 계산 (`PaydaySettlementModal`) | 7일 |
| `cheongyak` | 한국부동산원 청약홈 분양정보 | 최근 90일 분양 공고 캘린더·지역별 필터·즐겨찾기 (`PublicMarketHub`) | 1시간 |
| `gold` | 금융위원회 일반상품시세정보 | KRX 금현물 1g/1돈 종가·등락률 (`MarketTickerSlide` 환율 모달) | 30분 |

> 로컬 개발(`npm run dev`) 환경에서는 `vite.config.js`의 `local-public-api-proxy` 미들웨어가 `/public-api` 요청을 `functions/public-api.js`로 직접 연결합니다. `DATA_GO_KR_API_KEY`가 미설정된 로컬 환경에서는 청약홈 미리보기용 샘플 데이터가 자동 표시됩니다.

---

## 🏗️ 시스템 아키텍처

```mermaid
flowchart LR
    subgraph Client["클라이언트 (React 18 + Vite 5 + PWA)"]
        SPA["대시보드 · 계산기 · 커뮤니티"]
        Worker["Web Worker\n(50년 복리 시뮬레이션)"]
        Crypto["AES-256 E2EE\n(보안 강화 모드)"]
        SW["Service Worker\n(PWA 캐시 · 푸시)"]
    end

    subgraph Edge["Cloudflare Pages Functions (Edge)"]
        TossFn["/toss-api/*\n(Origin/경로 화이트리스트)"]
        PubFn["/public-api\n(Origin 잠금 · Edge Cache)"]
        McpFn["/mcp & /oauth/*\n(OAuth 2.1 PKCE · Read-Only)"]
    end

    subgraph External["외부 서비스 & 데이터"]
        GCP["GCP VM Relay\n(토스증권 실시간 시세)"]
        DataGo["공공데이터포털\n(특일 · 청약홈 · KRX 금)"]
        Supa["Supabase\n(Google OAuth · PostgreSQL RLS)"]
        Gemini["Gemini / MCP Client"]
    end

    SPA <--> Worker
    SPA <--> Crypto
    SPA <--> SW
    SPA --> TossFn --> GCP
    SPA --> PubFn --> DataGo
    SPA <--> Supa
    Gemini <-->|"Bearer Token (PKCE)"| McpFn
    McpFn -->|"Read-Only RLS"| Supa
```

---

## ⚡ 성능 및 보안 설계

- **번들 최적화 & 렌더링 성능**:
  - `vite.config.js`에서 `vendor-react`, `vendor-charts`, `vendor-pdf`, `vendor-supabase`, `vendor-utils` 청크 분리 및 모달·부가기능·게임 `React.lazy` 코드 스플리팅.
  - Tailwind CDN을 제거하고 정적 PostCSS 빌드로 전환하여 초기 FCP/LCP 단축.
  - Passive 스크롤 리스너 스로틀링, 불필요한 `backdrop-blur` 및 GPU 레이어 해제 처리로 고밀도 테이블 스크롤 렉 제거.
- **보안 가드레일**:
  - `public/_headers`: `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy` 보안 응답 헤더 적용.
  - `functions/toss-api/[[path]].js` & `functions/public-api.js`: 허용 Origin 및 경로 화이트리스트 강제.
  - `functions/_lib/mcpAuth.js`: OAuth 2.1 PKCE(`S256`) 검증, Redirect URI 호스트 화이트리스트, HMAC 서명 토큰.
  - 커뮤니티 이미지 업로드 시 파일 크기 상한 및 SVG(XSS 벡터) 차단.

---

## 📁 디렉터리 구조

```text
Asset-Management/
├── functions/                                 # Cloudflare Pages Functions (Edge API)
│   ├── _lib/
│   │   └── mcpAuth.js                         # OAuth 2.1 PKCE · 토큰 서명 · 일반모드 복호화 유틸
│   ├── .well-known/
│   │   ├── oauth-authorization-server.js      # OAuth Authorization Server 메타데이터
│   │   ├── oauth-protected-resource.js        # Protected Resource 메타데이터
│   │   └── oauth-protected-resource/mcp.js    # /mcp 전용 Protected Resource 메타데이터
│   ├── oauth/
│   │   ├── register.js                        # Dynamic Client Registration (RFC 7591)
│   │   ├── authorize.js                       # Supabase Google OAuth 인가 리다이렉트
│   │   ├── callback.js                        # 인가 코드 발급 콜백
│   │   └── token.js                           # PKCE 검증 및 Access Token 교환
│   ├── toss-api/
│   │   └── [[path]].js                        # 토스증권 실시간 시세/환율 Edge 프록시
│   ├── mcp.js                                 # Read-Only Remote MCP JSON-RPC 서버 (5 Tools)
│   └── public-api.js                          # 공공데이터포털 프록시 (특일 · 청약홈 · KRX 금)
├── public/
│   ├── _headers                               # Cloudflare Pages 보안 HTTP 헤더
│   ├── manifest.json / sw.js                  # PWA 매니페스트 & 서비스 워커
│   ├── robots.txt / sitemap.xml               # 검색엔진 크롤링 & 사이트맵
│   └── favicon.* / icon-*.png / icon.svg      # 앱 아이콘 에셋
├── src/
│   ├── components/
│   │   ├── Community/                         # 자산 커뮤니티 (PostCard, AssetFlexCard, schema.sql 등)
│   │   ├── ExtraFeatures/
│   │   │   ├── ExtraFeaturesView.jsx          # 부가기능 허브 (10열 2행: 금융도구 7종 + 미니게임 3종)
│   │   │   ├── TaxSettlementPreview.jsx       # 2026 연말정산 미리보기 (+ Wizard/Modals)
│   │   │   ├── TaxProfileWizardModal.jsx      # 3단계 연말정산 맞춤 프로필 퀴즈
│   │   │   ├── TaxSettlement2026Modals.jsx    # 2026 세법 상세 산출 모달
│   │   │   ├── PublicMarketHub.jsx            # 청약홈 캘린더·전국 시군구 필터·즐겨찾기
│   │   │   ├── HousingCompareCalculator.jsx   # 전세·월세·매매 손익분기 계산기
│   │   │   ├── ImpulseBuyJudge.jsx            # 기회비용 판독기
│   │   │   ├── LadderExitSimulator.jsx        # 분할 익절 계산기
│   │   │   ├── FxSensitivityDashboard.jsx     # 환율 민감도 분석
│   │   │   ├── ReverseGoalSolver.jsx          # 목표 달성 역산 계산기
│   │   │   ├── BlindChartGame.jsx             # 단타 트레이딩 미니게임
│   │   │   ├── RetirementGachaGame.jsx        # 노후 인생 가챠 미니게임
│   │   │   ├── ParkingGame.jsx                # 정밀 주차 미니게임
│   │   │   ├── FireClockSimulator.jsx         # FIRE 은퇴 시계
│   │   │   ├── SnapshotDiffViewer.jsx         # 스냅샷 구간 비교 뷰어
│   │   │   └── MarkdownRenderer.jsx           # 마크다운 렌더러
│   │   ├── AccountTransferModal.jsx           # 꼬리표 원클릭 정산 & 계좌 이체 모달
│   │   ├── AiBriefingExportModal.jsx          # 통합 내보내기 (PDF & AI 마크다운 브리핑)
│   │   ├── AnimatedNumber.jsx                 # KPI 카운트업 애니메이션
│   │   ├── AssetGrowthVariations.jsx          # 자산 성장/스노우볼 추세 차트
│   │   ├── AssetSummaryCard.jsx               # 8대 섹터 요약 패널 & 비중 바
│   │   ├── GlobalSearchModal.jsx              # Ctrl+K 통합 커맨드 검색
│   │   ├── HistoryAnalyticsExtras.jsx         # 히스토리 드래그 비교 · MDD · P85 매트릭스
│   │   ├── LadderAlertModal.jsx               # 분할 익절 목표가 알림 모달
│   │   ├── LifeEventTimelineBoard.jsx         # 생애 이벤트 타임라인 보드
│   │   ├── MarketTickerSlide.jsx              # 실시간 환율 · 증시 운영 · KRX 금현물 모달
│   │   ├── PaydaySettlementModal.jsx          # 월급날 공휴일 자동 정산 모달
│   │   ├── PortfolioHeatmap.jsx               # Finviz 스타일 포트폴리오 히트맵
│   │   ├── QuickOnboardingModal.jsx           # 30초 퀵 온보딩 위저드
│   │   ├── ScenarioComponents.jsx             # 멀티 시나리오 비교 컴포넌트
│   │   └── WeatherAtmosphere.jsx              # 사이드바 날씨/분위기 배경
│   ├── App.jsx                                # 메인 애플리케이션 & 상태 관리
│   ├── config.js / defaultData.js / utils.js  # 환경 설정, 초기 스키마, 암호화·계산 유틸
│   ├── coreUi.jsx / modals.jsx / game.jsx     # 공통 UI, 종목연동·암호화 등 핵심 모달
│   ├── projection.worker.js                   # 50년 자산 시뮬레이션 Web Worker
│   ├── index.css / main.jsx                   # Tailwind 진입점 & React 마운트
├── index.html
├── package.json                               # v2.8.8
├── tailwind.config.js / postcss.config.js
└── vite.config.js                             # 환경변수 주입 · 청크 분할 · 로컬 public-api 미들웨어
```

---

## 🚀 로컬 실행 및 환경 변수 설정

### 1. 설치 및 실행
```bash
git clone https://github.com/GwonSun-Seong/Asset-Management.git
cd Asset-Management
npm install
npm run dev       # 로컬 개발 서버 (http://localhost:5173)
npm run build     # 프로덕션 빌드 (dist/)
```

### 2. 환경 변수 (`.env` / Cloudflare Pages Secrets)
`vite.config.js`가 `loadEnv`로 `VITE_` 접두사 없는 환경 변수를 직접 주입하며, Cloudflare Pages Functions에서도 동일한 이름의 Secret을 사용합니다.

| 변수명 | 필수 여부 | 사용 위치 | 설명 |
| :--- | :---: | :--- | :--- |
| `SUPABASE_URL` | 필수 | Client · Edge (`mcp`) | Supabase 프로젝트 URL |
| `SUPABASE_KEY` | 필수 | Client · Edge (`mcp`) | Supabase Public Anon Key (RLS 적용) |
| `SECURITY_KEY` | 필수 | Client · Edge (`mcp`) | 일반 모드 기본 AES 암호화 키 |
| `TOSS_PROXY_URL` | 배포 시 필수 | Edge (`toss-api`) | 토스증권 시세 중계 GCP VM URL |
| `DATA_GO_KR_API_KEY` | 권장 | Edge (`public-api`) · 로컬 | 공공데이터포털 일반 인증키 (특일·청약홈·KRX 금현물) |
| `VAPID_PUBLIC_KEY` | 선택 | Client / Push | Web Push VAPID 공개키 |
| `VAPID_PRIVATE_KEY` | 선택 | Push 서버 | Web Push VAPID 비밀키 |
| `MCP_OAUTH_SECRET` | 선택 | Edge (`oauth`) | OAuth 코드/토큰 HMAC 서명 시크릿 (미설정 시 파생 키 사용) |
| `MCP_ALLOWED_REDIRECT_HOSTS` | 선택 | Edge (`oauth`) | 추가 허용 OAuth Redirect 호스트 목록 (쉼표 구분) |
| `ALLOWED_ORIGINS` | 선택 | Edge (`toss-api`, `public-api`) | 추가 허용 Origin 목록 (쉼표 구분) |

---

## 📝 주요 변경 이력 (Changelog)

### `v2.8.6` (2027-01-01 · 최신)
- **청약홈 캘린더 UX 전면 고도화 (`PublicMarketHub`, `public-api.js`)**: 다일(N일) 접수기간 **연속 가로 바**, 한국천문연구원 **특일(공휴일) 달력 연동**, 시/도·시/군/구 **호버 `×` 숨기기 및 `↺ 원래대로` 원복**, 예정·접수중 기준 숫자 배지, D-Day·입주예정·주택유형·분양가상한제·특별공급/1·2순위/계약기간·문의처·홈페이지 상세 카드 확장.

### `v2.8.5`
- **커뮤니티 보안 강화 (`user_profiles` RLS & RPC)**: `user_profiles` 조회 정책을 본인·관리자(`public.is_admin()`) 전용으로 잠그고, 커뮤니티 작성자 닉네임·뱃지 조회를 공개 전용 RPC(`get_public_profiles`)로 전환.

### `v2.8.4`
- **청약홈 분양 공고 대폭 고도화 (`PublicMarketHub`)**: 최근 90일 전체 공고 조회, 전국 17개 시·도 + 전체 시/군/구 마스터 필터, ⭐ 즐겨찾기 지역 DB 동기화, 로컬 키 미설정 시 프리뷰 샘플 지원.
- **월급날 공휴일 영업일 규칙 정밀화 (`PaydaySettlementModal`)**: 매월 1일 월급은 익영업일(`+1`), 2일~말일은 직전 영업일(`-1`)로 실제 입금일 자동 보정.
- **KRX 금현물 시세 안정화 (`public-api.js`, `MarketTickerSlide`)**: 금융위원회 `/service/` 엔드포인트 수정 및 환율 모달 내 자연스러운 조건부 렌더링·동시 새로고침 적용.
- **부가기능 레이아웃 통일 (`ExtraFeaturesView`)**: 금융 계산기 행과 미니게임 행을 동일한 10열 고정 폭(`준비중` 슬롯 포함)으로 정렬 및 불필요한 `HOT` 배지 제거.
- **커뮤니티 `author_email` 노출 제거 & 문서 현행화**: 비익명 게시글의 이메일 저장·노출 제거 및 `README.md` 전면 개편.

### `v2.8.3`
- **공공데이터포털(`data.go.kr`) 보안 프록시 구축 (`functions/public-api.js`)**: 특일 공휴일, 청약홈 분양정보, KRX 금현물 시세를 Edge Cache와 함께 연동.
- **꼬리표·유입표 원클릭 정산 (`AccountTransferModal`)**: 목적별 자금 꼬리표를 계좌별로 일괄 정산/이체하는 워크플로우 도입.

### `v2.8.2`
- **Read-Only Remote MCP 서버 구축 (`functions/mcp.js`, `functions/oauth/*`)**: OAuth 2.1 PKCE(`S256`) 인증 및 5개 읽기 전용 포트폴리오 툴 제공, `EncryptionModal`에 보안 강화 모드(E2EE)와 MCP 연동 경계 안내 추가.

### `v2.8.1`
- **계좌 이체 모달 · 종목 `+매수` 물타기/불타기 시뮬레이터 · `Ctrl+S` DB+히스토리 동시 저장** 추가.
- **전세·월세·매매 비교기(`HousingCompareCalculator`)** 신규 추가 (DB 설정값 동기화, 전세대출 소득공제, 경기권 실데이터 상승률 기본값, 4열 균형 배치).
- **단타 트레이딩(`BlindChartGame`)** 3버튼 아케이드 개편, 부가기능 미니게임 행 분리, AI 마크다운 종목 자산군 분류 버그 수정.

### `v2.8.0`
- **연말정산 3단계 프로필 퀴즈 위저드(`TaxProfileWizardModal`)**: 주거 형태·부양가족·기부금 유형별 조건부 항목만 노출하는 동적 단일 그리드 UI 개편.

### `v2.7.8` ~ `v2.7.9`
- **`Ctrl+K` 통합 검색(`GlobalSearchModal`)** 도입, 요약 패널·스노우볼 추세·월급날 정산 모달 전면 리디자인, 커뮤니티 포트폴리오 비교, AI 마크다운 연말정산 필드 매핑 정합성 수정.

### `v2.7.5` ~ `v2.7.7`
- **Tailwind CDN → 정적 PostCSS 빌드 전환**, 스크롤 렉 제거(Passive 리스너·GPU 레이어 정리), 30초 퀵 온보딩, 무매도 리밸런싱, 통합 내보내기 모달(토큰 최적화 AI 마크다운 브리핑) 추가.

### `v2.7.2` ~ `v2.7.4`
- **초기 번들 청크 분할**, Finviz 포트폴리오 히트맵, 히스토리 상시 드래그 비교·MDD·P85 매트릭스, 로컬↔클라우드 동기화 충돌 해결기, Edge 프록시 Origin 화이트리스트·HTTP 보안 헤더·SVG 업로드 차단 적용.

### `v2.7.0` ~ `v2.7.1`
- **풀블리드 고밀도 핀테크 대시보드 전면 개편**, 호버 인라인 편집, 8대 섹터 통합 팔레트 & 드릴다운, 멀티 시나리오 비교 엔진, 모바일 듀얼 하단 내비게이션.

---

<div align="center">
  <sub>Built with React, Vite, Supabase, Cloudflare Pages Functions & Model Context Protocol (MCP)</sub>
</div>
