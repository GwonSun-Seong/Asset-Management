<div align="center">

# Asset Planner

**개인 종합 자산관리 · 실시간 포트폴리오 분석 · 생애주기 재무 시뮬레이션 플랫폼**

[![Version](https://img.shields.io/badge/version-2.7.2-2563eb?style=flat-square)](https://github.com/GwonSun-Seong/Asset-Management)
[![React](https://img.shields.io/badge/React-18.2-61dafb?style=flat-square&logo=react&logoColor=white)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-5.0-646cff?style=flat-square&logo=vite&logoColor=white)](https://vitejs.dev/)
[![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL%20%2B%20Auth-3ecf8e?style=flat-square&logo=supabase&logoColor=white)](https://supabase.com/)
[![Cloudflare Pages](https://img.shields.io/badge/Cloudflare-Pages%20%2B%20Functions-f38020?style=flat-square&logo=cloudflare&logoColor=white)](https://pages.cloudflare.com/)
[![PWA](https://img.shields.io/badge/PWA-Installable-0f172a?style=flat-square)](#)

<br />

[핵심 기능](#핵심-기능) · [시스템 아키텍처](#시스템-아키텍처) · [성능 및 보안 설계](#성능-및-보안-설계) · [디렉터리 구조](#디렉터리-구조) · [시작하기](#시작하기)

</div>

---

## 개요

**Asset Planner**는 입출금·예적금·국내외 주식·ETF·연금·부동산·암호화폐·금·대출까지 개인의 전체 재무 상태를 하나의 워크스페이스에서 통합 관리하고, **Web Worker 기반 월별 복리 추계**와 **실시간 시세·환율 연동**을 제공하는 클라이언트 중심(Client-Heavy) 핀테크 SPA입니다.

- **고밀도 핀테크 워크스페이스**: 데스크톱 풀-블리드 레이아웃과 모바일 2단 하단 네비게이션을 모두 지원하는 반응형 UI
- **클라우드 E2E 암호화 동기화**: 클라이언트 측 AES-256-GCM 암호화 후 Supabase에 동기화하여 멀티 디바이스 환경에서도 안전하게 데이터 유지
- **실시간 시세 및 환차손익 추적**: 토스증권 OpenAPI 연동으로 장마감·휴일과 무관하게 주가 변동 및 USD/KRW 환차손익을 실시간 반영

---

## 핵심 기능

### 1. 통합 자산 관리 & 현금흐름 워크스페이스
| 영역 | 주요 기능 |
| :--- | :--- |
| **자산 요약 & 드릴다운** | 통일된 8-섹터 컬러 팔레트 기반 7개 자산군 스택 바, 호버/고정 시 섹터 내부 계좌 비중 2차 드릴다운 |
| **자산 상세 입력** | 카드/표(Hover-to-Edit) 뷰 전환, 일괄 카드 밀도(`크게/보통/작게`) DB 동기화, 종목 실시간 연동 및 목적자금 태그 |
| **월납입 예산 & 자금 흐름** | 월급날 현금흐름 일괄 정산 팝업, 명세서(정리표) · Sankey 흐름도(줌/팬) 듀얼 리포트 |
| **리밸런싱 설정** | 1행 섹터 배분 리스트 + 인라인 세부 종목 아코디언, 달성 기간별 월 권장 배분액 자동 산출 |

### 2. 포트폴리오 시각화 & 히스토리 심층 분석
| 영역 | 주요 기능 |
| :--- | :--- |
| **실시간 투자 성과 & 히트맵** | 전일 마감 대비 당일 손익(환차손익 포함), 투자자산 이중 드릴다운 도넛, **Finviz 스타일 Squarified Treemap 히트맵**(당일/총수익률 · 글로벌/한국식 컬러 전환) |
| **자산 히스토리 타임라인** | 상시 **구간 드래그 수익률 측정(CAGR + 스냅샷 Diff 자동 연동)**, 메모 포인트 구분 및 **`★` 차트 핀 고정**, 메인 라인 하단 **섹터별 누적 컬러 채우기** |
| **히스토리 심층 지표** | 역대 최대 낙폭(**MDD · Underwater**) 서브 차트, **연도 × 1~12월 순증감 히트맵 매트릭스**, 스노우볼 구간 돌파 가속도 분석, A/B 스냅샷 타임머신 Diff |
| **생애주기 & 시나리오 분석** | **2컬럼 스플릿 간트 타임라인**(분기점·대출 완제일·목돈 일정), 다중 시나리오 A/B 비교 엔진(`AssetGrowthVariations`) |

### 3. 특화 금융 도구 모음 & 커뮤니티

<details>
<summary><b>부가 금융 시뮬레이터 7종 + 커뮤니티 광장 상세 보기</b></summary>

<br />

- **2026 연말정산 미리보기 (`TaxSettlementPreview`)**: 개정 세법 산출과정 반영, 시나리오 3슬롯 저장 및 Supabase 클라우드 동기화
- **FIRE 시계 (`FireClockSimulator`)**: Lean / Barista / Regular / Fat 4대 모델별 필요 시드, 안전인출률(SWR), 추가 저축 부스터 단축 개월 계산
- **분할 익절 사다리 & 목표가 알림 (`LadderExitSimulator`, `LadderAlertModal`)**: 구간별 실현수익·잔여물량 본전 방어선 산출, DB 동기화 예약 알림
- **환율 민감도 분석 (`FxSensitivityDashboard`)**: 해외 직투 + 국내 상장 미국 ETF(환노출/환헤지 자동 판별) 스트레스 테스트
- **목표 달성 역산 계산기 (`ReverseGoalSolver`)**: 목표 기간·금액 달성에 필요한 월 추가 저축액 vs 목표 수익률 조합 역산
- **기회비용 판독기 (`ImpulseBuyJudge`)**: 소비 금액·할부 조건을 순자산 체급 및 복리 기회비용으로 환산 판정
- **게이미피케이션 (`RetirementGachaGame`, `ParkingGame`)**: 재무 스탯 기반 노후 라이프스타일 가챠 & 정밀 주차 미니게임
- **커뮤니티 광장 (`CommunityView`)**: 비율/금액 선택 공개 가능한 자산 스냅샷 플렉스 카드, 게시글·댓글·좋아요·임시저장

</details>

---

## 시스템 아키텍처

서버 비용을 최소화하면서 CORS·인증 보안·멀티 디바이스 웹 푸시를 처리하기 위해 **Cloudflare Pages Functions(Edge)** 와 **GCP Compute Engine VM**을 결합한 하이브리드 프록시 아키텍처를 사용합니다.

```mermaid
flowchart TD
    User(["사용자 (Desktop / Mobile PWA)"])

    subgraph Edge ["Frontend & Edge (Cloudflare Pages)"]
        SPA["React 18 + Vite 5 SPA<br/>(Code-Split Lazy Chunks)"]
        Worker["Projection Web Worker<br/>(월별 복리·대출 백그라운드 연산)"]
        SW["Service Worker<br/>(PWA 캐싱 & Web Push 수신)"]
        CFFunc["Pages Functions<br/>(/functions/toss-api/[[path]].js)"]
    end

    subgraph GCP ["Proxy & Notification (GCP VM)"]
        Proxy["Reverse Proxy (:80)<br/>TLS SNI · CORS 처리"]
        Push["Node.js Push Daemon (:3000)<br/>PM2 상시 구동"]
    end

    subgraph External ["Backend & Open API"]
        Supabase[("Supabase<br/>PostgreSQL · Auth · RLS")]
        TossAPI["토스증권 OpenAPI<br/>(openapi.tossinvest.com)"]
    end

    User --> SPA
    SPA <--> Worker
    SPA <--> SW

    SPA -- "실시간 시세·환율 (/toss-api/*)" --> CFFunc
    CFFunc -- "TOSS_PROXY_URL" --> Proxy
    Proxy --> TossAPI

    SPA -- "공지·의견 푸시 (/toss-api/api/push-notice)" --> CFFunc
    CFFunc -- "VAPID Key 주입" --> Push
    Push -- "Web Push" --> User

    SPA -- "AES-256-GCM 암호화 스냅샷" --> Supabase
```

### 토스증권 OpenAPI 연동 파이프라인
- **Self-Healing OAuth 2.0**: 토큰 만료를 사전 감지하고 `401 Unauthorized` 발생 시 자동 재발급 후 실패 요청을 즉시 재시도
- **청크 분할 & 단건 폴백**: `/api/v1/prices`를 8개 단위로 분할 호출하며, 미등록 티커 오류 시 단건 조회로 자동 분해 복구
- **장마감·환차손익 보존**: 장외/휴일에도 직전 종가(`basePrice`)를 유지하고 `USD 현재가 × 현재 환율 - USD 전종가 × 전일 환율`로 실질 원화 손익 산출

---

## 성능 및 보안 설계

### 초기 번들 코드 스플리팅
초기 화면 렌더링에 불필요한 대용량 모듈을 온디맨드·유휴 시간 비동기 청크로 분리하여 초기 로딩 JS를 대폭 절감했습니다.

| 모듈 | 로딩 전략 | 비고 |
| :--- | :--- | :--- |
| **PDF 엔진** (`html2canvas` + `jsPDF`) | PDF 내보내기 실행 시 동적 `import()` | 초기 로드에서 **`~552 kB`** (gzip `162 kB`) 제외 |
| **통합 모달** (`modals.jsx`) | 첫 페인트 이후 `requestIdleCallback` 백그라운드 로드 | 초기 엔트리에서 **`~184 kB`** 분리 |
| **분석 · 부가기능 모듈** | 탭/패널 진입 시 `React.lazy` 로드 | `PortfolioHeatmap`, `HistoryAnalyticsExtras`, `ExtraFeatures/*`, `CommunityView` |
| **미래 추계 엔진** (`projection.worker.js`) | 전용 Web Worker 스레드 실행 | 장기 시뮬레이션 중 UI 블로킹 0ms 유지 |

### 보안 & 프라이버시
- **종단간 암호화 (E2EE)**: 사용자 금융 데이터를 클라이언트에서 **AES-256-GCM**으로 암호화한 뒤 Supabase에 저장
- **전역 프라이빗 모드 (`%`)**: 대시보드·차트·히트맵·부가 계산기 전반의 원화 금액을 `***` 또는 비중(%)으로 마스킹
- **무결점 A4 PDF 리포트 엔진**: `1340px` 고정 리포트 폭 복제, 캔버스 종횡비 보존 이미지 치환, `.truncate` 한글 잘림 보정, `createPattern` 0×0 크래시 가드 및 A4 여백 자동 분할 적용

---

## 디렉터리 구조

```text
AssetManagement/
├── functions/
│   └── toss-api/
│       └── [[path]].js                 # Cloudflare Pages Functions (API 프록시 & 푸시 중계)
├── public/
│   ├── manifest.json                   # PWA 매니페스트
│   └── sw.js                           # Service Worker (오프라인 캐시 & Web Push)
├── src/
│   ├── components/
│   │   ├── Community/                  # 커뮤니티 광장 (게시글, 댓글, AssetFlexCard)
│   │   ├── ExtraFeatures/              # 부가 금융 도구 7종 (연말정산, FIRE, 사다리, 환율 등)
│   │   ├── AssetGhostRacing.jsx        # 과거 스냅샷 대비 성장 레이싱
│   │   ├── AssetGrowthVariations.jsx   # 통합 자산 상세 분석 & A/B 시나리오 비교
│   │   ├── AssetSummaryCard.jsx        # 상단 요약 카드 & 7-섹터 드릴다운 스택 바
│   │   ├── HistoryAnalyticsExtras.jsx  # 히스토리 MDD(Underwater) & 월별 순증감 매트릭스
│   │   ├── LadderAlertModal.jsx        # 분할 익절 목표가 도달 알림 모달
│   │   ├── LifeEventTimelineBoard.jsx  # 2컬럼 스플릿 간트 생애주기 타임라인
│   │   ├── MarketTickerSlide.jsx       # 실시간 환율·증시 티커 바
│   │   ├── PaydaySettlementModal.jsx   # 월급날 현금흐름 일괄 정산 모달
│   │   ├── PortfolioHeatmap.jsx        # Finviz 스타일 보유 종목 트리맵 히트맵
│   │   ├── ScenarioComponents.jsx      # 저장된 시나리오 캐러셀 & 비교 컨트롤
│   │   └── WeatherAtmosphere.jsx       # 실시간 손익 연동 사이드바 앰비언트 날씨 효과
│   ├── App.jsx                         # 메인 대시보드 코어
│   ├── config.js                       # 8-섹터 통합 팔레트 및 기본 설정
│   ├── coreUi.jsx                      # 초기 페인트 필수 UI (ErrorBoundary, Toast, Tooltip)
│   ├── defaultData.js                  # 초기 샘플 데이터 템플릿
│   ├── game.jsx                        # 노후 가챠 모달 (온디맨드 로드)
│   ├── main.jsx                        # React 진입점 & PWA 등록
│   ├── modals.jsx                      # 설정·종목연동·AI분석·스크린샷 임포트 모달 (유휴 프리로드)
│   ├── projection.worker.js            # 월별 복리·대출 추계 Web Worker
│   └── utils.js                        # 토스 OpenAPI 클라이언트, 환율 연산, A4 PDF 생성 엔진
├── index.html
├── package.json
└── vite.config.js                      # Vite 번들러 & 로컬 /toss-api 프록시 설정
```

---

## 시작하기

### 1. 설치 및 실행
```bash
# 의존성 설치
npm install

# 로컬 개발 서버 실행 (http://localhost:5173)
npm run dev

# 프로덕션 빌드 및 미리보기
npm run build
npm run preview
```

### 2. 환경 변수 설정
| 구분 | 변수명 | 설명 |
| :--- | :--- | :--- |
| **Client (`.env`)** | `VITE_SUPABASE_URL` / `VITE_SUPABASE_KEY` | Supabase 프로젝트 URL 및 공개(anon) 키 |
| **Client (`.env`)** | `VITE_SECURITY_KEY` | 클라이언트 데이터 암호화 기본 키 |
| **Cloudflare Pages** | `TOSS_PROXY_URL` | GCP VM 토스 OpenAPI 리버스 프록시 주소 |
| **Cloudflare Pages** | `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` | PWA Web Push 발송용 VAPID 키 쌍 |

---

## 주요 변경 이력

<details>
<summary><b>버전별 주요 업데이트 내역 보기 (v2.6 ~ v2.7)</b></summary>

<br />

- **v2.7.2**: PDF 엔진(`html2canvas`/`jsPDF`) 및 `modals.jsx`/`game.jsx` 비동기 청크 분리(`~760 kB` 초기 번들 절감), Finviz 스타일 종목 히트맵, 히스토리 상시 구간 드래그 Diff 연동 · `★` 핀 고정 · 섹터 누적 채우기 · MDD 서브 차트 · 월별 순증감 매트릭스, A4 PDF 렌더링 정밀 보정
- **v2.7.1**: 카드 밀도·뷰 모드 DB 클라우드 동기화, 8-섹터 컬러 팔레트 통합 및 7-섹터 드릴다운 요약 바, 1행 리밸런싱 아코디언, 2컬럼 간트 생애주기 타임라인, OS 이모지 전면 제거
- **v2.7.0**: 풀-블리드 고밀도 핀테크 워크스페이스 전면 개편, Hover-to-Edit 통합 원장 테이블, 노션 스타일 분할 메모, 통합 A/B 시나리오 분석, 모바일 2단 하단 네비게이션
- **v2.6.x**: 2026 연말정산 정밀 계산, 목적자금 태그 매핑, 타임라인 분기점 Diff 뱃지, 프라이빗 모드 마스킹 강화

</details>

---

<div align="center">
  <sub>Maintained by <a href="https://github.com/GwonSun-Seong">GwonSun-Seong</a></sub>
</div>
