import React, { useState, useMemo } from 'react';

/**
 * 🎨 AssetGrowthModernView (통합 자산 증감 · 시나리오 비교 엔진)
 * - 기본값: [현재 자산] → [현재 계획 (N개월 뒤)] 항목별 비교
 * - 시나리오 1개 선택: [현재 계획 (N개월 뒤)] → [선택 시나리오] (또는 [현재 자산] → [선택 시나리오])
 * - 시나리오 2개 선택: [시나리오 A] → [시나리오 B] 항목별 비교
 * - 단일 고밀도 핀테크 테이블에서 모든 시점/시나리오 비교를 처리
 */
export const AssetGrowthModernView = ({
    sectorInfo,
    currentSectorTotals,
    projectedSectorTotals,
    rebalancingTargets,
    assets,
    calculation,
    currentGrossTotal,
    projectedGrossTotal,
    formatNumber,
    formatPercent,
    displayMode,
    appData = {},
    projectionMonths = 12,
    scenarios = [],
    calculateMonthlyProjection,
    onSaveScenario,
    scenarioManagerSlot = null
}) => {
    const [collapsedSectors, setCollapsedSectors] = useState({});
    const [compareA, setCompareA] = useState('current');
    const [compareB, setCompareB] = useState('projected');
    const [isScenarioBoxOpen, setIsScenarioBoxOpen] = useState(false);

    const toggleSector = (sectorKey) => {
        setCollapsedSectors(prev => ({ ...prev, [sectorKey]: !prev[sectorKey] }));
    };

    const sectorKeys = Object.keys(sectorInfo || {});

    // 삭제된 시나리오가 선택돼 있으면 기본값으로 안전 복구
    const validScenarioIds = useMemo(() => new Set((scenarios || []).map(s => String(s.id))), [scenarios]);
    const safeCompareA = compareA.startsWith('scenario:') && !validScenarioIds.has(compareA.slice(9)) ? 'current' : compareA;
    const safeCompareB = compareB.startsWith('scenario:') && !validScenarioIds.has(compareB.slice(9)) ? 'projected' : compareB;

    // 시나리오별 최종 예측 스냅샷 캐싱
    const scenarioSnapshots = useMemo(() => {
        const map = {};
        if (!Array.isArray(scenarios) || scenarios.length === 0) return map;

        scenarios.forEach(s => {
            if (!s || !s.data) return;
            const months = Number(s.data.projectionMonths) || Number(projectionMonths) || 12;
            let finalAssets = s.data.assets || {};
            let gross = 0;
            let net = 0;

            if (typeof calculateMonthlyProjection === 'function') {
                try {
                    const res = calculateMonthlyProjection(s.data, months);
                    const projs = res?.projections || [];
                    const pLast = projs[projs.length - 1];
                    if (pLast) {
                        if (pLast.assets) finalAssets = pLast.assets;
                        gross = Number(pLast.gross) || 0;
                        net = Number(pLast.net) || 0;
                    }
                } catch (e) {
                    console.error('Scenario snapshot error:', e);
                }
            }

            // 섹터별 합계 및 비중 재계산
            const sTotals = {};
            let computedGross = 0;
            let computedLoan = 0;
            sectorKeys.forEach(sk => {
                const list = Array.isArray(finalAssets[sk]) ? finalAssets[sk] : [];
                const amt = list.reduce((sum, item) => sum + Number(item?.amount || 0), 0);
                if (sk === 'loan') computedLoan += amt;
                else computedGross += amt;
                sTotals[sk] = { amount: amt, percentage: 0 };
            });

            const finalGross = gross || computedGross;
            const finalNet = net || (computedGross - computedLoan);
            sectorKeys.forEach(sk => {
                sTotals[sk].percentage = sk !== 'loan' && finalGross > 0 ? (sTotals[sk].amount / finalGross) * 100 : 0;
            });

            map[String(s.id)] = {
                id: `scenario:${s.id}`,
                label: `${s.name} (${months}개월 뒤)`,
                shortLabel: s.name,
                gross: finalGross,
                net: finalNet,
                sectorTotals: sTotals,
                itemsBySector: finalAssets
            };
        });

        return map;
    }, [scenarios, calculateMonthlyProjection, projectionMonths, sectorKeys.join(',')]);

    // 비교 스냅샷 해석 (현재 / 예상 / 시나리오)
    const resolveSnapshot = (key) => {
        if (key === 'current') {
            return {
                id: 'current',
                label: '현재 자산 (오늘)',
                shortLabel: '현재',
                gross: calculation?.currentGross ?? currentGrossTotal ?? 0,
                net: calculation?.currentNet ?? 0,
                sectorTotals: currentSectorTotals || {},
                itemsBySector: assets || {}
            };
        }
        if (key === 'projected') {
            return {
                id: 'projected',
                label: `현재 계획 (${projectionMonths}개월 뒤)`,
                shortLabel: `예상(${projectionMonths}M)`,
                gross: calculation?.projectedGross ?? projectedGrossTotal ?? 0,
                net: calculation?.projectedNet ?? 0,
                sectorTotals: projectedSectorTotals || {},
                itemsBySector: calculation?.projected || {}
            };
        }
        if (key.startsWith('scenario:')) {
            const sid = key.slice(9);
            if (scenarioSnapshots[sid]) return scenarioSnapshots[sid];
        }
        return {
            id: 'projected',
            label: `현재 계획 (${projectionMonths}개월 뒤)`,
            shortLabel: `예상(${projectionMonths}M)`,
            gross: calculation?.projectedGross ?? projectedGrossTotal ?? 0,
            net: calculation?.projectedNet ?? 0,
            sectorTotals: projectedSectorTotals || {},
            itemsBySector: calculation?.projected || {}
        };
    };

    const snapA = resolveSnapshot(safeCompareA);
    const snapB = resolveSnapshot(safeCompareB);
    const isDefaultCompare = safeCompareA === 'current' && safeCompareB === 'projected';

    const totalGrossDiff = snapB.gross - snapA.gross;
    const totalGrossRate = snapA.gross > 0 ? (totalGrossDiff / snapA.gross) * 100 : 0;
    const totalNetDiff = snapB.net - snapA.net;
    const totalNetRate = snapA.net !== 0 ? (totalNetDiff / Math.abs(snapA.net)) * 100 : 0;

    // 시나리오 칩 원클릭 토글: 1개 선택 시 [현재 계획 vs 선택 시나리오], 재클릭 시 기본값 복귀
    const handleQuickScenarioClick = (scenarioId) => {
        const key = `scenario:${scenarioId}`;
        if (safeCompareB === key) {
            setCompareA('current');
            setCompareB('projected');
        } else if (safeCompareA === key) {
            setCompareA('current');
        } else {
            if (safeCompareA === 'current' && safeCompareB === 'projected') {
                setCompareA('projected');
                setCompareB(key);
            } else {
                setCompareB(key);
            }
        }
    };

    // Clean Fintech 모노크롬 SVG 섹터 아이콘 + 포인트 컬러 (자산 상세입력과 100% 동일 규격)
    const SECTOR_COLORS = {
        deposit: '#3b82f6',
        savings: '#10b981',
        investment: '#f97316',
        pension: '#8b5cf6',
        realestate: '#f59e0b',
        car: '#06b6d4',
        loan: '#f43f5e',
        misc: '#64748b'
    };

    const renderSectorSvg = (sectorKey, color) => {
        const iconPaths = {
            deposit: <path strokeLinecap="round" strokeLinejoin="round" d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />,
            savings: <path strokeLinecap="round" strokeLinejoin="round" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />,
            investment: <path strokeLinecap="round" strokeLinejoin="round" d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />,
            pension: <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />,
            realestate: <path strokeLinecap="round" strokeLinejoin="round" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />,
            car: <path strokeLinecap="round" strokeLinejoin="round" d="M8 17h8M5 11l1.5-4.5A2 2 0 018.4 5h7.2a2 2 0 011.9 1.5L19 11M4 11h16v5a1 1 0 01-1 1h-1a1 1 0 01-1-1v-1H7v1a1 1 0 01-1 1H5a1 1 0 01-1-1v-5z" />,
            loan: <path strokeLinecap="round" strokeLinejoin="round" d="M9 14l6-6m-5.5.5h.01m4.99 5h.01M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16l3.5-2 3.5 2 3.5-2 3.5 2z" />,
            misc: <path strokeLinecap="round" strokeLinejoin="round" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
        };
        return (
            <span
                className="w-6 h-6 rounded-lg flex items-center justify-center shrink-0"
                style={{ backgroundColor: `${color}18`, color }}
            >
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                    {iconPaths[sectorKey] || iconPaths.misc}
                </svg>
            </span>
        );
    };

    return (
        <div className="space-y-3 sm:space-y-4">
            {/* 통합 비교 컨트롤 바: [기준 A] → [비교 B] + 시나리오 원클릭 선택 */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-3.5 sm:p-4 shadow-2xs space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-black text-slate-400 uppercase tracking-wider">비교 대상</span>
                        <select
                            value={safeCompareA}
                            onChange={(e) => setCompareA(e.target.value)}
                            className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-800 dark:text-slate-100 focus:border-blue-500 focus:outline-none cursor-pointer"
                            aria-label="기준 A 선택"
                        >
                            <option value="current">현재 자산 (오늘)</option>
                            <option value="projected">현재 계획 ({projectionMonths}개월 뒤)</option>
                            {scenarios.map(s => (
                                <option key={s.id} value={`scenario:${s.id}`}>
                                    [시나리오] {s.name} ({s.data?.projectionMonths || projectionMonths}개월 뒤)
                                </option>
                            ))}
                        </select>

                        <button
                            type="button"
                            onClick={() => {
                                setCompareA(safeCompareB);
                                setCompareB(safeCompareA);
                            }}
                            className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/40 transition-colors cursor-pointer"
                            title="기준 A ↔ 비교 B 서로 바꾸기"
                        >
                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" />
                            </svg>
                        </button>

                        <select
                            value={safeCompareB}
                            onChange={(e) => setCompareB(e.target.value)}
                            className="bg-blue-50/70 dark:bg-blue-950/40 border border-blue-200/80 dark:border-blue-800 rounded-xl px-3 py-1.5 text-xs font-bold text-blue-700 dark:text-blue-300 focus:border-blue-500 focus:outline-none cursor-pointer"
                            aria-label="비교 B 선택"
                        >
                            <option value="projected">현재 계획 ({projectionMonths}개월 뒤)</option>
                            <option value="current">현재 자산 (오늘)</option>
                            {scenarios.map(s => (
                                <option key={s.id} value={`scenario:${s.id}`}>
                                    [시나리오] {s.name} ({s.data?.projectionMonths || projectionMonths}개월 뒤)
                                </option>
                            ))}
                        </select>

                        {!isDefaultCompare && (
                            <button
                                type="button"
                                onClick={() => {
                                    setCompareA('current');
                                    setCompareB('projected');
                                }}
                                className="px-2.5 py-1.5 rounded-xl text-[11px] font-bold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white bg-slate-100 dark:bg-slate-800 transition-colors cursor-pointer"
                            >
                                기본값 (현재→예상)
                            </button>
                        )}
                    </div>

                    <div className="flex items-center gap-1.5">
                        {onSaveScenario && (
                            <button
                                type="button"
                                onClick={onSaveScenario}
                                className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-indigo-400 text-slate-700 dark:text-slate-200 text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer"
                            >
                                <svg className="w-3 h-3" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" /></svg>
                                시나리오 저장
                            </button>
                        )}
                        {scenarioManagerSlot && scenarios.length > 0 && (
                            <button
                                type="button"
                                onClick={() => setIsScenarioBoxOpen(prev => !prev)}
                                className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border flex items-center gap-1 transition-colors cursor-pointer ${
                                    isScenarioBoxOpen
                                        ? 'bg-slate-900 dark:bg-indigo-600 text-white border-slate-900 dark:border-indigo-600'
                                        : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                                }`}
                            >
                                <span>보관함 ({scenarios.length})</span>
                                <svg className={`w-3 h-3 transition-transform ${isScenarioBoxOpen ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" /></svg>
                            </button>
                        )}
                    </div>
                </div>

                {/* 저장된 시나리오 빠른 비교 칩 (원클릭으로 현재와 바로 비교) */}
                {scenarios.length > 0 && (
                    <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-1 border-t border-slate-100 dark:border-slate-800">
                        <span className="text-[10px] font-bold text-slate-400 shrink-0 mr-1">빠른 비교</span>
                        {scenarios.map(s => {
                            const key = `scenario:${s.id}`;
                            const isSelectedA = safeCompareA === key;
                            const isSelectedB = safeCompareB === key;
                            return (
                                <button
                                    key={s.id}
                                    type="button"
                                    onClick={() => handleQuickScenarioClick(s.id)}
                                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all shrink-0 cursor-pointer flex items-center gap-1 ${
                                        isSelectedB
                                            ? 'bg-blue-600 text-white border-blue-600 shadow-2xs'
                                            : isSelectedA
                                                ? 'bg-slate-800 dark:bg-slate-200 text-white dark:text-slate-900 border-slate-800 dark:border-slate-200'
                                                : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200/80 dark:border-slate-700 hover:border-blue-300 hover:text-blue-600'
                                    }`}
                                    title="클릭하여 현재 계획과 항목별 비교"
                                >
                                    {(isSelectedA || isSelectedB) && (
                                        <span className="text-[9px] font-mono opacity-80">{isSelectedA ? 'A' : 'B'}</span>
                                    )}
                                    <span className="max-w-[140px] truncate">{s.name}</span>
                                </button>
                            );
                        })}
                    </div>
                )}

                {/* 접이식 시나리오 보관함 (불러오기 · 삭제 · 차트 오버레이 관리) */}
                {isScenarioBoxOpen && scenarioManagerSlot && (
                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 animate-in fade-in duration-150">
                        {scenarioManagerSlot}
                    </div>
                )}
            </div>

            {/* 핵심 비교 요약 KPI 3열 스트립 */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 shadow-2xs relative overflow-hidden">
                    <span className="absolute left-0 top-0 bottom-0 w-1 bg-indigo-500" />
                    <div className="pl-1.5">
                        <div className="text-[11px] font-bold text-slate-400 mb-1">순자산 변화 ({snapA.shortLabel} → {snapB.shortLabel})</div>
                        <div className="flex items-baseline gap-2 font-mono tabular-nums">
                            <span className="text-xs text-slate-400">{formatNumber(snapA.net, displayMode)}</span>
                            <span className="text-slate-300 text-xs">→</span>
                            <span className="text-lg font-black text-slate-900 dark:text-white">{formatNumber(snapB.net, displayMode)}만</span>
                        </div>
                    </div>
                </div>
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 shadow-2xs relative overflow-hidden">
                    <span className={`absolute left-0 top-0 bottom-0 w-1 ${totalNetDiff >= 0 ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                    <div className="pl-1.5">
                        <div className="text-[11px] font-bold text-slate-400 mb-1">순자산 증감</div>
                        <div className="flex items-baseline gap-2 font-mono tabular-nums">
                            <span className={`text-lg font-black ${totalNetDiff >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}`}>
                                {totalNetDiff > 0 ? '+' : ''}{formatNumber(totalNetDiff, displayMode)}만
                            </span>
                            <span className={`text-xs font-bold px-1.5 py-0.5 rounded-md ${totalNetDiff >= 0 ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400' : 'bg-rose-50 dark:bg-rose-950/50 text-rose-500'}`}>
                                {totalNetRate > 0 ? '+' : ''}{formatPercent(totalNetRate)}%
                            </span>
                        </div>
                    </div>
                </div>
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 shadow-2xs relative overflow-hidden">
                    <span className="absolute left-0 top-0 bottom-0 w-1 bg-blue-500" />
                    <div className="pl-1.5">
                        <div className="text-[11px] font-bold text-slate-400 mb-1">총자산 증감</div>
                        <div className="flex items-baseline gap-2 font-mono tabular-nums">
                            <span className={`text-lg font-black ${totalGrossDiff >= 0 ? 'text-slate-900 dark:text-white' : 'text-rose-500'}`}>
                                {totalGrossDiff > 0 ? '+' : ''}{formatNumber(totalGrossDiff, displayMode)}만
                            </span>
                            <span className="text-xs font-bold text-slate-400">
                                ({totalGrossRate > 0 ? '+' : ''}{formatPercent(totalGrossRate)}%)
                            </span>
                        </div>
                    </div>
                </div>
            </div>

            {/* 모바일 가로 스크롤 안내 힌트 */}
            <div className="sm:hidden flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 px-3 py-1.5 font-medium bg-slate-100/80 dark:bg-slate-800/60 rounded-xl border border-slate-200/70 dark:border-slate-700/60">
                <span>좌우로 밀어서 증감액과 비중을 확인하세요</span>
            </div>

            {/* 메인 통합 비교 테이블 */}
            <div className="overflow-x-auto no-scrollbar rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs">
                <table className="w-full text-xs sm:text-sm dark:text-slate-200 min-w-[820px] sm:min-w-[950px] border-collapse">
                    <thead>
                        <tr className="border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/85 dark:bg-slate-800/60 text-[10px] sm:text-[11px] font-black text-slate-400 dark:text-slate-500 tracking-wider">
                            <th className="py-2.5 sm:py-3.5 px-3 sm:px-4 text-left w-1/4">섹터 / 자산 항목</th>
                            <th className="py-2.5 sm:py-3.5 px-3 sm:px-4 text-right">
                                금액 비교 ({snapA.shortLabel} → {snapB.shortLabel})
                            </th>
                            <th className="py-2.5 sm:py-3.5 px-3 sm:px-4 text-right">차이 (증감률)</th>
                            <th className="py-2.5 sm:py-3.5 px-3 sm:px-4 text-center">{snapA.shortLabel} 비중</th>
                            <th className="py-2.5 sm:py-3.5 px-3 sm:px-4 text-center">{snapB.shortLabel} 비중</th>
                            <th className="py-2.5 sm:py-3.5 px-3 sm:px-4 text-right">목표 비중</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                        {sectorKeys.map(sectorKey => {
                            const accentColor = SECTOR_COLORS[sectorKey] || SECTOR_COLORS.misc;
                            const secA = snapA.sectorTotals[sectorKey] || { amount: 0, percentage: 0 };
                            const secB = snapB.sectorTotals[sectorKey] || { amount: 0, percentage: 0 };
                            const diffAmount = secB.amount - secA.amount;
                            const growthRate = secA.amount > 0 ? (diffAmount / secA.amount) * 100 : (secB.amount > 0 ? 100 : 0);
                            const isPositiveGood = sectorKey === 'loan' ? diffAmount <= 0 : diffAmount >= 0;
                            const targetPct = (rebalancingTargets[sectorKey] ?? Math.round(100 / sectorKeys.length));
                            const isCollapsed = !!collapsedSectors[sectorKey];

                            // A와 B 스냅샷의 항목 합집합 매칭 (id 우선, 없으면 이름 기준)
                            const listA = Array.isArray(snapA.itemsBySector[sectorKey]) ? snapA.itemsBySector[sectorKey] : [];
                            const listB = Array.isArray(snapB.itemsBySector[sectorKey]) ? snapB.itemsBySector[sectorKey] : [];
                            const mergedItems = [];
                            const matchedBIndices = new Set();

                            listA.forEach((itemA, idxA) => {
                                let matchIdx = -1;
                                if (itemA?.id) {
                                    matchIdx = listB.findIndex((b, bi) => !matchedBIndices.has(bi) && b?.id === itemA.id);
                                }
                                if (matchIdx === -1 && itemA?.name) {
                                    matchIdx = listB.findIndex((b, bi) => !matchedBIndices.has(bi) && b?.name === itemA.name);
                                }
                                if (matchIdx === -1 && listB[idxA] && !matchedBIndices.has(idxA) && listA.length === listB.length) {
                                    matchIdx = idxA;
                                }
                                const itemB = matchIdx !== -1 ? listB[matchIdx] : null;
                                if (matchIdx !== -1) matchedBIndices.add(matchIdx);
                                mergedItems.push({
                                    id: itemA?.id || itemB?.id || `${sectorKey}-a-${idxA}`,
                                    name: itemA?.name || itemB?.name || '항목',
                                    amtA: Number(itemA?.amount || 0),
                                    amtB: Number(itemB?.amount || 0)
                                });
                            });

                            listB.forEach((itemB, idxB) => {
                                if (!matchedBIndices.has(idxB)) {
                                    mergedItems.push({
                                        id: itemB?.id || `${sectorKey}-b-${idxB}`,
                                        name: itemB?.name || '항목',
                                        amtA: 0,
                                        amtB: Number(itemB?.amount || 0)
                                    });
                                }
                            });

                            const hasSubAssets = mergedItems.length > 0;
                            const weightDiff = secB.percentage - targetPct;

                            return (
                                <React.Fragment key={sectorKey}>
                                    {/* 섹터 메인 헤더 행 (Clean Fintech 통일 톤 + 좌측 4px 포인트 바) */}
                                    <tr
                                        onClick={() => hasSubAssets && toggleSector(sectorKey)}
                                        className={`group bg-slate-50/90 dark:bg-slate-800/65 hover:bg-slate-100/80 dark:hover:bg-slate-800 transition-colors border-t border-slate-200/80 dark:border-slate-700/80 ${hasSubAssets ? 'cursor-pointer' : ''}`}
                                        style={{ boxShadow: `inset 4px 0 0 0 ${accentColor}` }}
                                    >
                                        <td className="py-3 pl-4 pr-3">
                                            <div className="flex items-center gap-2.5">
                                                <svg className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 shrink-0 ${isCollapsed ? '-rotate-90' : ''} ${hasSubAssets ? 'opacity-100' : 'opacity-0'}`} fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                                                    <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                                                </svg>
                                                {renderSectorSvg(sectorKey, accentColor)}
                                                <div className="flex items-center gap-1.5 min-w-0">
                                                    <span className="font-black text-slate-900 dark:text-slate-100 text-xs sm:text-sm truncate">
                                                        {sectorInfo[sectorKey].name}
                                                    </span>
                                                    {hasSubAssets && (
                                                        <span className="text-[10px] font-bold text-slate-500 px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-700 shrink-0">
                                                            {mergedItems.length}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        </td>
                                        <td className="py-3.5 px-4 text-right">
                                            <div className="flex items-center justify-end gap-2 font-mono tabular-nums">
                                                <span className="text-xs text-slate-400 dark:text-slate-500">{formatNumber(secA.amount, displayMode)}</span>
                                                <span className="text-slate-300 dark:text-slate-600 text-xs">→</span>
                                                <span className="text-sm font-black text-slate-900 dark:text-slate-100">{formatNumber(secB.amount, displayMode)}</span>
                                            </div>
                                        </td>
                                        <td className="py-3.5 px-4 text-right">
                                            <div className="flex flex-col items-end">
                                                <span className={`font-mono text-sm font-black tabular-nums ${diffAmount === 0 ? 'text-slate-400' : isPositiveGood ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}`}>
                                                    {diffAmount > 0 ? '+' : ''}{formatNumber(diffAmount, displayMode)}
                                                </span>
                                                <span className={`text-[11px] font-bold font-mono ${diffAmount === 0 ? 'text-slate-400' : isPositiveGood ? 'text-emerald-600/80 dark:text-emerald-400/80' : 'text-rose-500/80'}`}>
                                                    ({growthRate > 0 ? '+' : ''}{formatPercent(growthRate)}%)
                                                </span>
                                            </div>
                                        </td>
                                        <td className="py-3.5 px-4 text-center">
                                            <div className="inline-flex items-center justify-center px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 font-mono text-xs font-bold text-slate-700 dark:text-slate-300">
                                                {sectorKey !== 'loan' ? `${formatPercent(secA.percentage)}%` : '-'}
                                            </div>
                                        </td>
                                        <td className="py-3 px-4 text-center">
                                            {sectorKey !== 'loan' ? (
                                                <div className="inline-flex items-center gap-1.5">
                                                    <div className="w-8 h-1.5 rounded-full bg-slate-200/80 dark:bg-slate-700 overflow-hidden shrink-0">
                                                        <div className="h-full rounded-full" style={{ width: `${Math.min(100, secB.percentage)}%`, backgroundColor: accentColor }} />
                                                    </div>
                                                    <span className="font-mono text-xs font-black text-slate-900 dark:text-slate-100 tabular-nums w-10 text-right">
                                                        {formatPercent(secB.percentage)}%
                                                    </span>
                                                </div>
                                            ) : <span className="text-slate-300 dark:text-slate-600">-</span>}
                                        </td>
                                        <td className="py-3.5 px-4 text-right">
                                            {sectorKey !== 'loan' ? (
                                                <div className="flex items-center justify-end gap-1.5">
                                                    <span className="font-mono text-xs font-bold text-slate-500 dark:text-slate-400">
                                                        {formatPercent(targetPct)}%
                                                    </span>
                                                    {Math.abs(weightDiff) >= 1 && (
                                                        <span className={`text-[10px] font-mono font-semibold px-1 py-0.5 rounded ${weightDiff > 0 ? 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/30' : 'text-amber-600 bg-amber-50 dark:bg-amber-950/30'}`}>
                                                            {weightDiff > 0 ? '+' : ''}{weightDiff.toFixed(1)}%
                                                        </span>
                                                    )}
                                                </div>
                                            ) : (
                                                <span className="text-slate-300 dark:text-slate-600">-</span>
                                            )}
                                        </td>
                                    </tr>

                                    {/* 하위 자산 항목들 */}
                                    {!isCollapsed && mergedItems.map((item, idx) => {
                                        const isLastItem = idx === mergedItems.length - 1;
                                        const itemDiff = item.amtB - item.amtA;
                                        const itemRate = item.amtA > 0 ? (itemDiff / item.amtA) * 100 : (item.amtB > 0 ? 100 : 0);
                                        const isItemGood = sectorKey === 'loan' ? itemDiff <= 0 : itemDiff >= 0;
                                        const pctA = snapA.gross > 0 ? (item.amtA / snapA.gross) * 100 : 0;
                                        const pctB = snapB.gross > 0 ? (item.amtB / snapB.gross) * 100 : 0;
                                        const pctBInSector = secB.amount > 0 ? (item.amtB / secB.amount) * 100 : 0;
                                        const itemTarget = appData.itemTargets?.[item.id] ?? Math.round(100 / (mergedItems.length || 1));

                                        return (
                                            <tr key={`${sectorKey}-${item.id}-${idx}`} className="group hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors">
                                                <td className="py-2.5 px-4">
                                                    <div className="flex items-center pl-7 relative">
                                                        <div className="absolute left-3 top-0 bottom-0 w-4 pointer-events-none">
                                                            <div className="absolute left-1.5 top-0 bottom-1/2 w-px bg-slate-200 dark:bg-slate-700"></div>
                                                            <div className="absolute left-1.5 top-1/2 w-2.5 h-px bg-slate-200 dark:bg-slate-700"></div>
                                                            {!isLastItem && (
                                                                <div className="absolute left-1.5 top-1/2 bottom-0 w-px bg-slate-200 dark:bg-slate-700"></div>
                                                            )}
                                                        </div>
                                                        <span className="text-xs font-medium text-slate-700 dark:text-slate-300 truncate group-hover:text-slate-900 dark:group-hover:text-white transition-colors">
                                                            {item.name}
                                                        </span>
                                                    </div>
                                                </td>
                                                <td className="py-2.5 px-4 text-right font-mono tabular-nums text-xs">
                                                    <span className="text-slate-400">{formatNumber(item.amtA, displayMode)}</span>
                                                    <span className="text-slate-300 dark:text-slate-600 mx-1.5">→</span>
                                                    <span className="font-semibold text-slate-700 dark:text-slate-300">{formatNumber(item.amtB, displayMode)}</span>
                                                </td>
                                                <td className="py-2.5 px-4 text-right font-mono tabular-nums text-xs">
                                                    <span className={`font-semibold ${itemDiff === 0 ? 'text-slate-400' : isItemGood ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}`}>
                                                        {itemDiff > 0 ? '+' : ''}{formatNumber(itemDiff, displayMode)}
                                                    </span>
                                                    <span className="text-[10px] text-slate-400 ml-1 font-normal">
                                                        ({itemRate > 0 ? '+' : ''}{formatPercent(itemRate)}%)
                                                    </span>
                                                </td>
                                                <td className="py-2.5 px-4 text-center font-mono tabular-nums text-xs text-slate-500">
                                                    {sectorKey !== 'loan' ? `${formatPercent(pctA)}%` : '-'}
                                                </td>
                                                <td className="py-2.5 px-4 text-center font-mono tabular-nums text-xs text-slate-600 dark:text-slate-400">
                                                    {sectorKey !== 'loan' ? (
                                                        <span>
                                                            {formatPercent(pctB)}%
                                                            <span className="text-[10px] text-slate-400 ml-1">
                                                                ({formatPercent(pctBInSector)}%)
                                                            </span>
                                                        </span>
                                                    ) : '-'}
                                                </td>
                                                <td className="py-2.5 px-4 text-right font-mono tabular-nums text-xs">
                                                    {sectorKey !== 'loan' ? (
                                                        <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 text-[11px]">
                                                            {formatPercent(itemTarget)}%
                                                        </span>
                                                    ) : '-'}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </React.Fragment>
                            );
                        })}

                        {/* 합계 행 (총자산) */}
                        <tr className="bg-slate-100/90 dark:bg-slate-800/90 font-mono font-black border-t-2 border-slate-300 dark:border-slate-700">
                            <td className="py-3.5 px-4 text-slate-900 dark:text-white font-sans text-sm">
                                총자산 합계
                            </td>
                            <td className="py-3.5 px-4 text-right text-sm tabular-nums">
                                <span className="text-xs text-slate-500 font-normal">{formatNumber(snapA.gross, displayMode)}</span>
                                <span className="text-slate-400 mx-1">→</span>
                                <span className="text-sm font-black">{formatNumber(snapB.gross, displayMode)}</span>
                            </td>
                            <td className={`py-3.5 px-4 text-right text-sm tabular-nums ${totalGrossDiff >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}`}>
                                <div>{totalGrossDiff > 0 ? '+' : ''}{formatNumber(totalGrossDiff, displayMode)}</div>
                                <div className="text-[11px] font-semibold">({totalGrossRate > 0 ? '+' : ''}{formatPercent(totalGrossRate)}%)</div>
                            </td>
                            <td className="py-3.5 px-4 text-center text-xs text-slate-500">100.0%</td>
                            <td className="py-3.5 px-4 text-center text-xs text-slate-900 dark:text-white">100.0%</td>
                            <td className="py-3.5 px-4 text-right text-xs text-slate-500">100.0%</td>
                        </tr>

                        {/* 순자산 행 */}
                        <tr className="bg-indigo-50/70 dark:bg-indigo-950/40 text-indigo-900 dark:text-indigo-200 font-mono font-black border-t border-indigo-200/80 dark:border-indigo-900/60">
                            <td className="py-3.5 px-4 font-sans text-sm">
                                순자산 (자산 - 부채)
                            </td>
                            <td className="py-3.5 px-4 text-right text-sm tabular-nums">
                                <span className="text-xs text-indigo-500/80 font-normal">{formatNumber(snapA.net, displayMode)}</span>
                                <span className="text-indigo-300 dark:text-indigo-700 mx-1">→</span>
                                <span className="text-sm font-black text-indigo-700 dark:text-indigo-300">{formatNumber(snapB.net, displayMode)}</span>
                            </td>
                            <td className={`py-3.5 px-4 text-right text-sm tabular-nums ${totalNetDiff >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}`}>
                                <div>{totalNetDiff > 0 ? '+' : ''}{formatNumber(totalNetDiff, displayMode)}</div>
                                <div className="text-[11px] font-semibold">({totalNetRate > 0 ? '+' : ''}{formatPercent(totalNetRate)}%)</div>
                            </td>
                            <td className="py-3.5 px-4 text-center text-xs text-indigo-400">-</td>
                            <td className="py-3.5 px-4 text-center text-xs text-indigo-400">-</td>
                            <td className="py-3.5 px-4 text-right text-xs text-indigo-400">-</td>
                        </tr>
                    </tbody>
                </table>
            </div>
        </div>
    );
};
