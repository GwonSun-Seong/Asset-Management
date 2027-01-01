import React, { useState, useEffect, useMemo, useRef } from 'react';

const SECTOR_META = {
    deposit: { label: '입출금', color: '#3b82f6' },
    savings: { label: '저축', color: '#10b981' },
    investment: { label: '투자', color: '#f97316' },
    pension: { label: '연금', color: '#a855f7' },
    realestate: { label: '부동산', color: '#f59e0b' },
    car: { label: '자동차', color: '#06b6d4' },
    misc: { label: '기타', color: '#6366f1' },
    loan: { label: '대출', color: '#ef4444' }
};

const GROUP_META = {
    feature: { label: '메뉴 · 기능 바로가기', badge: '기능' },
    action: { label: '빠른 실행 · 설정', badge: '실행' },
    asset: { label: '자산 · 부채 계좌', badge: '계좌' },
    stock: { label: '연동 주식 · ETF 종목', badge: '종목' },
    expense: { label: '고정지출 · 이벤트', badge: '지출' },
    memo: { label: '메모', badge: '메모' },
    scenario: { label: '저장된 시나리오', badge: '시나리오' }
};

const normalize = (str) => String(str || '').toLowerCase().replace(/\s+/g, '');

const matchesQuery = (tokens, ...fields) => {
    const joined = fields.map(f => normalize(f)).join(' ');
    return tokens.every(tok => joined.includes(tok));
};

const GlobalSearchModal = ({
    isOpen,
    onClose,
    assets = {},
    monthlyExpenses = [],
    expenseEvents = [],
    memos = [],
    scenarios = [],
    displayMode = 'amount',
    onNavigatePanel,
    onOpenTool,
    onJumpToAsset,
    onOpenMemo,
    onRunAction
}) => {
    const [query, setQuery] = useState('');
    const [activeIndex, setActiveIndex] = useState(0);
    const inputRef = useRef(null);
    const listRef = useRef(null);

    const formatNumber = window.formatNumber || ((n) => Number(n || 0).toLocaleString());

    useEffect(() => {
        if (isOpen) {
            setQuery('');
            setActiveIndex(0);
            const t = setTimeout(() => inputRef.current?.focus(), 20);
            return () => clearTimeout(t);
        }
    }, [isOpen]);

    // 전체 검색 인덱스 구성
    const allItems = useMemo(() => {
        const list = [];

        // 1. 메뉴 & 추가 기능
        const features = [
            { id: 'tool:tax-preview', title: '연말정산 미리보기', subtitle: '추가 기능 · 2026 세법 환급액 정밀 계산', keywords: '연말정산 세금 환급 13월 세법 소득공제 세액공제', quick: true, run: () => onOpenTool('tax-preview') },
            { id: 'panel:assets', title: '자산 상세입력', subtitle: '데이터 입력 · 계좌·대출·종목 관리', keywords: '자산 계좌 부채 대출 입출금 저축 투자 연금 부동산 자동차', run: () => onNavigatePanel('input', 'assets') },
            { id: 'panel:expenses', title: '지출 관리', subtitle: '데이터 입력 · 월 고정지출 및 소비 관리', keywords: '지출 고정지출 소비 생활비 카드 월세 관리비', run: () => onNavigatePanel('input', 'expenses') },
            { id: 'panel:events', title: '타임라인 & 이벤트', subtitle: '데이터 입력 · 미래 목돈·분기점 계획', keywords: '타임라인 이벤트 분기점 목돈 미래 계획 결혼 이사 이직', run: () => onNavigatePanel('input', 'events') },
            { id: 'panel:memo', title: '메모', subtitle: '데이터 입력 · 투자 원칙 및 기록', keywords: '메모 노트 투자원칙 기록 일기', run: () => onNavigatePanel('input', 'memo') },
            { id: 'panel:rebalance', title: '리밸런싱', subtitle: '데이터 입력 · 섹터·종목 목표 비중 계산', keywords: '리밸런싱 비중 목표비중 매수 매도 포트폴리오', quick: true, run: () => onNavigatePanel('input', 'rebalance') },
            { id: 'panel:budget', title: '예산 관리', subtitle: '시각화 · 월 현금흐름·저축률 분석', keywords: '예산 현금흐름 저축률 월급 수입 지출', run: () => onNavigatePanel('visualization', 'budget') },
            { id: 'panel:charts', title: '포트폴리오', subtitle: '시각화 · 자산 분포 및 예상 추이 차트', keywords: '포트폴리오 차트 그래프 파이 수익률 추이', run: () => onNavigatePanel('visualization', 'charts') },
            { id: 'panel:history', title: '자산 히스토리', subtitle: '시각화 · 과거 스냅샷 추이 및 구간 비교', keywords: '히스토리 스냅샷 기록 과거 비교 diff 변동', quick: true, run: () => onNavigatePanel('visualization', 'history') },
            { id: 'panel:life-timeline', title: '미래 생애주기', subtitle: '시각화 · 장기 자산 로드맵', keywords: '생애주기 미래 로드맵 연령 은퇴계획', run: () => onNavigatePanel('visualization', 'life-timeline') },
            { id: 'panel:fire-clock', title: 'FIRE 시계', subtitle: '시각화 · 경제적 자유 달성 시점 시뮬레이션', keywords: 'fire 파이어 은퇴 경제적자유 조기은퇴 시계', quick: true, run: () => onNavigatePanel('visualization', 'fire-clock') },
            { id: 'panel:detail-analysis', title: '자산 상세 분석', subtitle: '시각화 · 시나리오 비교 및 상세 지표', keywords: '상세분석 시나리오 비교 분석 지표', run: () => onNavigatePanel('visualization', 'detail-analysis') },
            { id: 'panel:community', title: '커뮤니티 광장', subtitle: '커뮤니티 · 게시글 및 소통', keywords: '커뮤니티 게시판 광장 글 질문', run: () => onNavigatePanel('community', 'community') },
            { id: 'tool:impulse-buy-judge', title: '기회비용 판독기', subtitle: '추가 기능 · 소비 승인 및 은퇴 지연 계산', keywords: '기회비용 충동구매 소비 지름신 사도될까 판독기', run: () => onOpenTool('impulse-buy-judge') },
            { id: 'tool:ladder-exit', title: '분할 익절 계산기', subtitle: '추가 기능 · 단계별 매도 실현수익·본전 방어선', keywords: '분할익절 익절 매도 사다리 타점 본전 계산기', run: () => onOpenTool('ladder-exit') },
            { id: 'tool:fx-sensitivity', title: '환율 민감도 분석', subtitle: '추가 기능 · 미국 직투·ETF 원/달러 스트레스 테스트', keywords: '환율 달러 환노출 환헤지 미국 etf 민감도', run: () => onOpenTool('fx-sensitivity') },
            { id: 'tool:reverse-goal-solver', title: '목표 달성 계산기', subtitle: '추가 기능 · 필요 월 저축액 vs 목표 수익률 역산', keywords: '목표달성 역산 목표금액 필요저축 필요수익률 계산기', run: () => onOpenTool('reverse-goal-solver') },
            { id: 'tool:housing-compare', title: '전세·월세·매매 비교기', subtitle: '추가 기능 · 보증금 기회비용·대출이자·취득세 손익분기 계산', keywords: '전세 월세 매매 대출 주담대 집값 부동산 주거 손익분기 계산기', run: () => onOpenTool('housing-compare') },
            { id: 'tool:public-market-hub', title: '청약홈 분양 공고', subtitle: '추가 기능 · 한국부동산원 APT 분양 일정 및 공급 규모 조회', keywords: '청약홈 분양 아파트 모집공고 부동산 공공데이터', run: () => onOpenTool('public-market-hub') },
            { id: 'tool:blind-chart-game', title: '랜덤 차트 단타 서바이벌', subtitle: '추가 기능 · 30초 가상 랜덤 차트 매수·공매도 미니게임', keywords: '차트 랜덤 단타 서바이벌 게임 주식 공매도 숏 스캘핑', run: () => onOpenTool('blind-chart-game') },
            { id: 'tool:retirement-gacha', title: '노후 인생 가챠', subtitle: '추가 기능 · 65세 은퇴 라이프스타일 시뮬레이션', keywords: '노후 가챠 은퇴 슬롯 라이프스타일 게임', run: () => onOpenTool('retirement-gacha') },
            { id: 'tool:parking-game', title: '정밀 주차 게임', subtitle: '추가 기능 · 30초 미니게임', keywords: '주차 게임 미니게임 운전', run: () => onOpenTool('parking-game') }
        ];
        features.forEach(f => list.push({ ...f, group: 'feature' }));

        // 2. 빠른 실행 · 모달
        const actions = [
            { id: 'act:transfer', title: '계좌 간 원클릭 이체', subtitle: '출금→입금 계좌 잔액 동시 반영 및 대출 원금 상환', keywords: '이체 송금 계좌이동 상환 예수금 출금 입금', quick: true, run: () => onRunAction('transfer') },
            { id: 'act:payday', title: '월급날 정산', subtitle: '이번 달 저축·대출·소비 현금흐름 정산 팝업', keywords: '월급 정산 급여 이체 현금흐름', quick: true, run: () => onRunAction('payday') },
            { id: 'act:screenshot', title: '스크린샷으로 자산 업데이트', subtitle: '토스·증권사 캡처 이미지로 잔액 자동 반영', keywords: '스크린샷 사진 캡처 업데이트 ocr 이미지', run: () => onRunAction('screenshot') },
            { id: 'act:export', title: '보고서 내보내기 (PDF / AI 마크다운)', subtitle: 'PDF 리포트 출력 또는 AI 분석용 마크다운 복사', keywords: '내보내기 pdf 마크다운 md ai 브리핑 보고서 출력', quick: true, run: () => onRunAction('export') },
            { id: 'act:data', title: '데이터 백업 · 복구', subtitle: 'JSON / CSV 내보내기 및 불러오기', keywords: '백업 복구 복원 json csv 엑셀 가져오기 데이터관리', run: () => onRunAction('dataManage') },
            { id: 'act:save-history', title: '현재 자산 히스토리 저장', subtitle: '오늘 기준 순자산 스냅샷 저장', keywords: '히스토리 저장 스냅샷 기록', run: () => onRunAction('saveHistory') },
            { id: 'act:save-scenario', title: '현재 계획 시나리오 저장', subtitle: '비교용 시나리오로 스냅샷 저장', keywords: '시나리오 저장 계획 플랜', run: () => onRunAction('saveScenario') },
            { id: 'act:apikey', title: 'API 키 및 연동 설정', subtitle: 'Gemini AI 키 및 실시간 시세 연동 관리', keywords: 'api 키 제미나이 gemini ai 시세 연동', run: () => onRunAction('apiKey') },
            { id: 'act:settings', title: '앱 설정', subtitle: '테마·다크모드·보안·계정 관리', keywords: '설정 다크모드 테마 보안 비밀번호 계정 로그아웃', run: () => onRunAction('settings') },
            { id: 'act:onboarding', title: '30초 빠른 설정 마법사', subtitle: '핵심 자산·수입·지출 간편 초기 입력', keywords: '온보딩 마법사 초기설정 시작 간편입력', run: () => onRunAction('onboarding') }
        ];
        actions.forEach(a => list.push({ ...a, group: 'action' }));

        // 3. 자산 · 부채 계좌 & 4. 보유 종목
        Object.entries(assets || {}).forEach(([sectorKey, arr]) => {
            if (!Array.isArray(arr)) return;
            const secMeta = SECTOR_META[sectorKey] || { label: sectorKey, color: '#64748b' };
            arr.forEach((asset, idx) => {
                if (!asset) return;
                const assetKey = asset.id || `${sectorKey}-${idx}`;
                const tagText = Array.isArray(asset.purposeTags) ? asset.purposeTags.map(t => t?.label || '').join(' ') : '';
                const amt = Number(asset.amount || 0);
                list.push({
                    id: `asset:${assetKey}`,
                    group: 'asset',
                    title: asset.name || '이름 없는 계좌',
                    subtitle: `${secMeta.label}${asset.rate ? ` · 연 ${asset.rate}%` : ''}${tagText ? ` · ${tagText}` : ''}`,
                    rightText: `${formatNumber(amt, displayMode)}만`,
                    dotColor: secMeta.color,
                    keywords: `${secMeta.label} ${asset.name || ''} ${tagText} ${sectorKey}`,
                    run: () => onJumpToAsset(sectorKey, assetKey)
                });

                // 연동 종목 인덱싱 (asset.linkedItems + 하위호환 stockHoldings)
                const linkedList = Array.isArray(asset.linkedItems)
                    ? asset.linkedItems
                    : (Array.isArray(asset.stockHoldings) ? asset.stockHoldings : []);
                if (linkedList.length > 0) {
                    linkedList.forEach((st, sIdx) => {
                        if (!st || (!st.name && !st.ticker)) return;
                        const stName = st.name || st.ticker;
                        const ticker = st.ticker || '';
                        const qty = Number(st.shares ?? st.quantity ?? 0);
                        list.push({
                            id: `stock:${assetKey}:${sIdx}:${ticker}`,
                            group: 'stock',
                            title: stName,
                            subtitle: `${ticker ? `${ticker} · ` : ''}${asset.name || secMeta.label} (${secMeta.label})`,
                            rightText: qty > 0 ? `${qty.toLocaleString()}주` : '',
                            dotColor: secMeta.color,
                            keywords: `${stName} ${ticker} ${st.sector || ''} ${st.memo || ''} ${asset.name || ''} 주식 종목 etf`,
                            run: () => onJumpToAsset(sectorKey, assetKey)
                        });
                    });
                }
            });
        });

        // 5. 고정지출 & 지출 이벤트
        if (Array.isArray(monthlyExpenses)) {
            monthlyExpenses.forEach((exp, idx) => {
                if (!exp || !exp.name) return;
                list.push({
                    id: `exp:${idx}:${exp.name}`,
                    group: 'expense',
                    title: exp.name,
                    subtitle: '월 고정지출',
                    rightText: `${formatNumber(Number(exp.amount || 0), displayMode)}만/월`,
                    keywords: `${exp.name} 지출 고정지출`,
                    run: () => onNavigatePanel('input', 'expenses')
                });
            });
        }
        if (Array.isArray(expenseEvents)) {
            expenseEvents.forEach((ev, idx) => {
                if (!ev) return;
                const name = ev.name || ev.title || '';
                if (!name) return;
                list.push({
                    id: `ev:${idx}:${name}`,
                    group: 'expense',
                    title: name,
                    subtitle: `예정 이벤트${ev.date ? ` · ${ev.date}` : ''}`,
                    rightText: ev.amount ? `${formatNumber(Number(ev.amount), displayMode)}만` : '',
                    keywords: `${name} ${ev.date || ''} 이벤트 타임라인 목돈`,
                    run: () => onNavigatePanel('input', 'events')
                });
            });
        }

        // 6. 메모
        if (Array.isArray(memos)) {
            memos.forEach((m, idx) => {
                if (!m) return;
                const title = m.title || `메모 ${idx + 1}`;
                const content = String(m.content || '').replace(/\s+/g, ' ').trim();
                list.push({
                    id: `memo:${m.id || idx}`,
                    group: 'memo',
                    title,
                    subtitle: content ? content.slice(0, 60) + (content.length > 60 ? '…' : '') : '내용 없음',
                    keywords: `${title} ${content} 메모 노트`,
                    run: () => onOpenMemo(idx)
                });
            });
        }

        // 7. 시나리오
        if (Array.isArray(scenarios)) {
            scenarios.forEach((sc, idx) => {
                if (!sc || !sc.name) return;
                list.push({
                    id: `scenario:${sc.id || idx}`,
                    group: 'scenario',
                    title: sc.name,
                    subtitle: '저장된 시나리오 · 상세 분석에서 비교',
                    keywords: `${sc.name} 시나리오 플랜 비교`,
                    run: () => onNavigatePanel('visualization', 'detail-analysis')
                });
            });
        }

        return list;
    }, [assets, monthlyExpenses, expenseEvents, memos, scenarios, displayMode, formatNumber, onNavigatePanel, onOpenTool, onJumpToAsset, onOpenMemo, onRunAction]);

    // 검색 필터링 (빈 입력일 땐 자주 찾는 기능 우선 노출)
    const results = useMemo(() => {
        const trimmed = query.trim();
        if (!trimmed) {
            return allItems.filter(it => it.quick);
        }
        const tokens = trimmed.toLowerCase().split(/\s+/).filter(Boolean);
        const matched = allItems.filter(it => matchesQuery(tokens, it.title, it.subtitle, it.keywords));

        // 제목 앞부분 일치 우선 정렬
        const qNorm = normalize(trimmed);
        matched.sort((a, b) => {
            const aStarts = normalize(a.title).startsWith(qNorm) ? 0 : normalize(a.title).includes(qNorm) ? 1 : 2;
            const bStarts = normalize(b.title).startsWith(qNorm) ? 0 : normalize(b.title).includes(qNorm) ? 1 : 2;
            return aStarts - bStarts;
        });

        return matched.slice(0, 30);
    }, [allItems, query]);

    // 그룹별 묶기 (flat index 유지해 키보드 이동 1:1 매핑)
    const groupedResults = useMemo(() => {
        const order = ['feature', 'action', 'asset', 'stock', 'expense', 'memo', 'scenario'];
        const buckets = new Map();
        results.forEach(item => {
            if (!buckets.has(item.group)) buckets.set(item.group, []);
            buckets.get(item.group).push(item);
        });
        const flat = [];
        const groups = [];
        order.forEach(gKey => {
            const items = buckets.get(gKey);
            if (items && items.length > 0) {
                const startIndex = flat.length;
                items.forEach(it => flat.push(it));
                groups.push({ key: gKey, meta: GROUP_META[gKey], items, startIndex });
            }
        });
        return { flat, groups };
    }, [results]);

    useEffect(() => {
        setActiveIndex(0);
    }, [query]);

    useEffect(() => {
        if (!isOpen) return;
        const el = listRef.current?.querySelector(`[data-search-idx="${activeIndex}"]`);
        if (el) el.scrollIntoView({ block: 'nearest' });
    }, [activeIndex, isOpen]);

    if (!isOpen) return null;

    const executeItem = (item) => {
        if (!item) return;
        onClose();
        setTimeout(() => {
            try { item.run?.(); } catch (e) { console.error(e); }
        }, 20);
    };

    const handleKeyDown = (e) => {
        const len = groupedResults.flat.length;
        if (e.key === 'Escape') {
            e.preventDefault();
            onClose();
        } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            if (len > 0) setActiveIndex(prev => (prev + 1) % len);
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            if (len > 0) setActiveIndex(prev => (prev - 1 + len) % len);
        } else if (e.key === 'Enter') {
            e.preventDefault();
            if (len > 0) executeItem(groupedResults.flat[activeIndex]);
        }
    };

    return (
        <div
            className="fixed inset-0 z-[10000] flex items-start justify-center pt-[10vh] px-3 sm:px-4 bg-slate-950/45 backdrop-blur-[2px] animate-in fade-in duration-150"
            onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
        >
            <div
                className="w-full max-w-xl bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200/90 dark:border-slate-700/80 overflow-hidden animate-in zoom-in-95 duration-150"
                onKeyDown={handleKeyDown}
            >
                {/* 검색 입력 바 */}
                <div className="flex items-center gap-2.5 px-4 py-3 border-b border-slate-100 dark:border-slate-800">
                    <svg className="w-4 h-4 text-slate-400 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35m0 0A7.5 7.5 0 105.25 5.25a7.5 7.5 0 0011.4 11.4z" />
                    </svg>
                    <input
                        ref={inputRef}
                        type="text"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder="기능(연말정산, FIRE), 계좌, 종목(SCHD), 지출, 메모 통합 검색..."
                        className="flex-1 bg-transparent text-sm font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 outline-none"
                    />
                    {query && (
                        <button
                            type="button"
                            onClick={() => { setQuery(''); inputRef.current?.focus(); }}
                            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 rounded cursor-pointer"
                            title="지우기"
                        >
                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>
                        </button>
                    )}
                    <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono font-bold text-slate-400 bg-slate-100 dark:bg-slate-800 rounded border border-slate-200 dark:border-slate-700">
                        ESC
                    </kbd>
                </div>

                {/* 검색 결과 리스트 */}
                <div ref={listRef} className="max-h-[58vh] overflow-y-auto py-2 px-2">
                    {!query.trim() && (
                        <div className="px-2.5 pt-1 pb-1.5 text-[10px] font-black text-slate-400 uppercase tracking-wider">
                            자주 찾는 기능 바로가기
                        </div>
                    )}

                    {groupedResults.flat.length === 0 ? (
                        <div className="py-12 text-center space-y-1">
                            <p className="text-sm font-bold text-slate-500 dark:text-slate-400">"{query}"에 일치하는 항목이 없습니다.</p>
                            <p className="text-xs text-slate-400">연말정산, 계좌명, 종목 티커, 고정지출, 메모 키워드로 검색해 보세요.</p>
                        </div>
                    ) : (
                        <div className="space-y-2.5">
                            {groupedResults.groups.map(group => (
                                <div key={group.key}>
                                    {query.trim() && (
                                        <div className="px-2.5 py-1 text-[10px] font-black text-slate-400 uppercase tracking-wider">
                                            {group.meta.label}
                                        </div>
                                    )}
                                    <div className="space-y-0.5">
                                        {group.items.map((item, idxInGroup) => {
                                            const flatIdx = group.startIndex + idxInGroup;
                                            const isActive = flatIdx === activeIndex;
                                            return (
                                                <button
                                                    key={item.id}
                                                    type="button"
                                                    data-search-idx={flatIdx}
                                                    onMouseEnter={() => setActiveIndex(flatIdx)}
                                                    onClick={() => executeItem(item)}
                                                    className={`w-full flex items-center justify-between gap-3 px-2.5 py-2 rounded-xl text-left transition-colors cursor-pointer ${
                                                        isActive
                                                            ? 'bg-blue-50/90 dark:bg-blue-950/60 text-blue-700 dark:text-blue-200'
                                                            : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                                                    }`}
                                                >
                                                    <div className="flex items-center gap-2.5 min-w-0">
                                                        {item.dotColor ? (
                                                            <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: item.dotColor }} />
                                                        ) : (
                                                            <span className={`px-1.5 py-0.5 rounded text-[9px] font-black shrink-0 ${
                                                                isActive
                                                                    ? 'bg-blue-600 text-white'
                                                                    : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                                                            }`}>
                                                                {group.meta.badge}
                                                            </span>
                                                        )}
                                                        <div className="min-w-0">
                                                            <div className="text-xs font-bold truncate">{item.title}</div>
                                                            {item.subtitle && (
                                                                <div className="text-[11px] text-slate-400 dark:text-slate-500 truncate">{item.subtitle}</div>
                                                            )}
                                                        </div>
                                                    </div>
                                                    <div className="flex items-center gap-2 shrink-0">
                                                        {item.rightText && (
                                                            <span className="text-xs font-mono font-black text-slate-800 dark:text-slate-200 tabular-nums">
                                                                {item.rightText}
                                                            </span>
                                                        )}
                                                        {isActive && (
                                                            <span className="text-[10px] font-bold text-blue-500">↵</span>
                                                        )}
                                                    </div>
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {/* 하단 단축키 안내 */}
                <div className="px-4 py-2 border-t border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/80 flex items-center justify-between text-[10px] text-slate-400 font-semibold">
                    <div className="flex items-center gap-3">
                        <span>↑↓ 이동</span>
                        <span>↵ 바로가기</span>
                        <span>ESC 닫기</span>
                    </div>
                    <span className="font-mono">Ctrl + K</span>
                </div>
            </div>
        </div>
    );
};

export default GlobalSearchModal;
