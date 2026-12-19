import React, { useState } from 'react';
import AnimatedNumber from './AnimatedNumber';

const AssetSummaryCard = (props) => {
    const {
        calculation, assets, currentSectorTotals, projectionMonths, baseMonth, baseDate, setBaseDate,
        displayMode, onToggleDisplayMode, editingPhase, isCalculating, monthlySalary, setMonthlySalary,
        salaryDay, setSalaryDay, autoUpdateBaseDate, setAutoUpdateBaseDate,
        onOpenDataManage, saveCurrentAsset, saveScenario, goalMode, setGoalMode,
        setProjectionMonths, targetAmount, setTargetAmount, inflationRate, setInflationRate,
        onOpenPaydayModal
    } = props;

    const [isSettingsExpanded, setIsSettingsExpanded] = useState(false);
    const [isPlaying, setIsPlaying] = useState(false);
    const [hoveredBarGroup, setHoveredBarGroup] = useState(null);
    const [pinnedBarGroup, setPinnedBarGroup] = useState(null);

    React.useEffect(() => {
        let interval;
        if (isPlaying) {
            setProjectionMonths(prev => (prev >= 120 ? 1 : prev));
            interval = setInterval(() => {
                setProjectionMonths(prev => {
                    if (prev >= 120) {
                        setIsPlaying(false);
                        return 120;
                    }
                    return prev + 1;
                });
            }, 80);
        }
        return () => clearInterval(interval);
    }, [isPlaying, setProjectionMonths]);

    const formatNumber = window.formatNumber || ((n) => Number(n || 0).toLocaleString());
    const formatPercent = window.formatPercent || ((n) => (Number(n || 0)).toFixed(1));
    const TooltipGuide = window.TooltipGuide || (() => null);
    const isEditing = editingPhase !== null;
    const lastProj = calculation.monthlyProjections?.[projectionMonths - 1];

    let compVal = 0, compPct = 0, compLabel = '';
    if (!calculation.error && projectionMonths >= 1 && calculation.monthlyProjections?.length >= projectionMonths) {
        if (projectionMonths <= 12) {
            const prevProj = projectionMonths > 1 ? calculation.monthlyProjections[projectionMonths - 2] : { gross: calculation.currentGross };
            compVal = lastProj.gross - prevProj.gross;
            compPct = prevProj.gross !== 0 ? (compVal / Math.abs(prevProj.gross)) * 100 : 0;
            compLabel = '전월 대비';
        } else {
            const prevProj = calculation.monthlyProjections[projectionMonths - 12];
            compVal = lastProj.gross - prevProj.gross;
            compPct = prevProj.gross !== 0 ? (compVal / Math.abs(prevProj.gross)) * 100 : 0;
            compLabel = '1년 전 대비';
        }
    }

    const getProjectedDate = () => {
        try {
            const [y, m] = (baseDate || baseMonth || '').split('-').map(Number);
            const d = new Date(y || new Date().getFullYear(), (m || 1) - 1, 1);
            d.setMonth(d.getMonth() + projectionMonths);
            return String(d.getFullYear()).slice(2) + '년 ' + String(d.getMonth() + 1).padStart(2, '0') + '월';
        } catch { return ''; }
    };

    const growthPct = calculation.currentGross > 0 ? (calculation.growth / calculation.currentGross * 100) : 0;

    // 전 앱 통일 섹터 컬러 기준 7대 자산 섹터 집계 + 섹터 내 개별 계좌 드릴다운
    const sectorPalette = [
        { key: 'deposit', label: '입출금', color: '#3b82f6', shades: ['#2563eb', '#3b82f6', '#60a5fa', '#93c5fd', '#1d4ed8'] },
        { key: 'savings', label: '저축', color: '#10b981', shades: ['#059669', '#10b981', '#34d399', '#6ee7b7', '#047857'] },
        { key: 'investment', label: '투자', color: '#f97316', shades: ['#ea580c', '#f97316', '#fb923c', '#fdba74', '#c2410c'] },
        { key: 'pension', label: '연금', color: '#a855f7', shades: ['#9333ea', '#a855f7', '#c084fc', '#d8b4fe', '#7e22ce'] },
        { key: 'realestate', label: '부동산', color: '#f59e0b', shades: ['#d97706', '#f59e0b', '#fbbf24', '#fcd34d', '#b45309'] },
        { key: 'car', label: '자동차', color: '#06b6d4', shades: ['#0891b2', '#06b6d4', '#22d3ee', '#67e8f9', '#0e7490'] },
        { key: 'misc', label: '기타', color: '#6366f1', shades: ['#4f46e5', '#6366f1', '#818cf8', '#a5b4fc', '#4338ca'] }
    ];
    const grossSumForBar = Math.max(
        1,
        sectorPalette.reduce((sum, s) => sum + Math.max(0, Number(currentSectorTotals?.[s.key]?.amount || 0)), 0)
    );
    const barSegments = sectorPalette
        .map(sec => {
            const amount = Math.max(0, Number(currentSectorTotals?.[sec.key]?.amount || 0));
            const rawItems = (Array.isArray(assets?.[sec.key]) ? assets[sec.key] : [])
                .map((item, idx) => ({
                    id: item?.id || `${sec.key}-${idx}`,
                    name: item?.name || '미지정 계좌',
                    sectorLabel: sec.label,
                    amount: Math.max(0, Number(item?.amount || 0))
                }))
                .filter(it => it.amount > 0)
                .sort((a, b) => b.amount - a.amount);
            const denom = Math.max(1, amount);
            return {
                key: sec.key,
                label: sec.label,
                amount,
                pct: (amount / grossSumForBar) * 100,
                color: sec.color,
                items: rawItems.map((it, idx) => ({
                    ...it,
                    groupPct: (it.amount / denom) * 100,
                    totalPct: (it.amount / grossSumForBar) * 100,
                    shade: sec.shades[idx % sec.shades.length]
                }))
            };
        })
        .filter(s => s.amount > 0);
    const activeBarGroupKey = hoveredBarGroup || pinnedBarGroup;
    const activeBarSegment = barSegments.find(s => s.key === activeBarGroupKey) || null;

    const loanList = Array.isArray(assets?.loan) ? assets.loan : [];
    const totalLoanAmt = loanList.reduce((sum, l) => sum + Math.max(0, Number(l?.amount || 0)), 0);
    const avgLoanRate = totalLoanAmt > 0
        ? loanList.reduce((sum, l) => sum + Math.max(0, Number(l?.amount || 0)) * Number(l?.rate || 0), 0) / totalLoanAmt
        : 0;
    const totalAccountCount = Object.keys(assets || {}).reduce((sum, k) => sum + (Array.isArray(assets[k]) ? assets[k].length : 0), 0);
    const netRatioPct = calculation.currentGross > 0 ? Math.max(0, Math.min(100, (calculation.currentNet / calculation.currentGross) * 100)) : 100;
    const targetProgressPct = targetAmount > 0 ? Math.max(0, Math.min(100, (calculation.currentNet / targetAmount) * 100)) : netRatioPct;

    return (
        <div className="w-full bg-white dark:bg-slate-900 rounded-2xl shadow-2xs border border-slate-200/80 dark:border-slate-800 overflow-hidden transition-all duration-300">
            {/* 최상단 슬림 헤더: 타이틀 + 빠른 기간 선택 + 시뮬레이션 설정 토글 */}
            {!isEditing && (
                <div className="px-4 py-2.5 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-50/50 dark:bg-slate-900/60">
                    <div className="flex items-center gap-2">
                        <span className="text-xs font-black text-slate-800 dark:text-slate-100">자산 요약</span>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 border border-emerald-200/60 dark:border-emerald-800/50">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                            실시간 연동
                        </span>
                        <span className="hidden sm:inline text-[11px] text-slate-400 font-mono">기준일 {baseDate || baseMonth}</span>
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                        <div className="flex items-center bg-white dark:bg-slate-800 p-0.5 rounded-lg border border-slate-200/80 dark:border-slate-700 text-[11px] font-bold">
                            {[
                                { m: 1, lbl: '1개월 후' },
                                { m: 6, lbl: '6개월 후' },
                                { m: 12, lbl: '1년 후' },
                                { m: 36, lbl: '3년 후' }
                            ].map(opt => (
                                <button
                                    key={opt.m}
                                    type="button"
                                    onClick={() => setProjectionMonths(opt.m)}
                                    className={`px-2 py-0.5 rounded-md transition-all cursor-pointer ${
                                        projectionMonths === opt.m
                                            ? 'bg-blue-600 text-white shadow-2xs'
                                            : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                                    }`}
                                >
                                    {opt.lbl}
                                </button>
                            ))}
                        </div>
                        {onToggleDisplayMode && (
                            <button
                                type="button"
                                onClick={onToggleDisplayMode}
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all flex items-center gap-1 cursor-pointer ${
                                    displayMode !== 'amount'
                                        ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-300 border-blue-200 dark:border-blue-800'
                                        : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-300'
                                }`}
                                title="금액 표시 / 비율(%) / 마스킹 전환"
                            >
                                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24">
                                    {displayMode === 'amount' ? (
                                        <><path strokeLinecap="round" strokeLinejoin="round" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" /></>
                                    ) : (
                                        <><path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></>
                                    )}
                                </svg>
                                <span>{displayMode === 'amount' ? '금액 숨기기' : '금액 표시'}</span>
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={() => setIsSettingsExpanded(!isSettingsExpanded)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all flex items-center gap-1 cursor-pointer ${
                                isSettingsExpanded
                                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white'
                                    : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-blue-400'
                            }`}
                        >
                            <span>시뮬레이션 설정</span>
                            <svg className={`w-3 h-3 transition-transform duration-200 ${isSettingsExpanded ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M19 9l-7 7-7-7" /></svg>
                        </button>
                    </div>
                </div>
            )}

            {/* 4열 고밀도 KPI 스트립 (순자산 / 현재 총자산 / 예상 자산 / 총부채) */}
            <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x divide-slate-100 dark:divide-slate-800 bg-white dark:bg-slate-900">
                {/* 1. 순자산 (자기자본) */}
                <div className="p-3.5 sm:p-4 flex flex-col justify-between min-w-0">
                    <div className="flex items-center justify-between gap-1 mb-1 min-w-0">
                        <span className="text-[11px] font-bold text-blue-600 dark:text-blue-400 truncate">{isEditing ? '가상 순자산' : '순자산 (자기자본)'}</span>
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-300 tabular-nums shrink-0">
                            비율 {formatPercent(netRatioPct)}%
                        </span>
                    </div>
                    <div className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tabular-nums tracking-tight truncate">
                        <AnimatedNumber value={calculation.currentNet} displayMode={displayMode} formatFn={formatNumber} />
                        <span className="text-xs font-bold text-slate-400 ml-0.5">만원</span>
                    </div>
                    <div className="mt-2 space-y-1">
                        <div className="flex items-center justify-between text-[10px] text-slate-400 font-semibold">
                            <span className="truncate">{targetAmount > 0 ? `목표 ${formatNumber(targetAmount, displayMode)}만 대비` : '자기자본 비율'}</span>
                            <span className="font-mono font-bold text-blue-600 dark:text-blue-400 shrink-0">{formatPercent(targetProgressPct)}%</span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                            <div className="h-full bg-blue-600 rounded-full transition-all duration-500" style={{ width: `${targetProgressPct}%` }} />
                        </div>
                    </div>
                </div>

                {/* 2. 현재 총자산 */}
                <div className="p-3.5 sm:p-4 flex flex-col justify-between min-w-0">
                    <div className="flex items-center justify-between gap-1 mb-1 min-w-0">
                        <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 truncate">{isEditing ? '가상 총자산' : '현재 총자산'}</span>
                        <span className="text-[10px] font-bold text-slate-400 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded shrink-0">
                            계좌 {totalAccountCount}건
                        </span>
                    </div>
                    <div className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tabular-nums tracking-tight flex items-center gap-1.5 min-w-0">
                        <span className="truncate"><AnimatedNumber value={calculation.currentGross} displayMode={displayMode} formatFn={formatNumber} /></span>
                        <span className="text-xs font-bold text-slate-400 shrink-0">만원</span>
                        {isCalculating && !isPlaying && <span className="w-3 h-3 border-2 border-blue-500 border-t-transparent rounded-full animate-spin shrink-0" />}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-1.5 flex items-center justify-between gap-1 tabular-nums min-w-0">
                        <span className="truncate">월 고정수입 {formatNumber(monthlySalary, displayMode)}만</span>
                        <span className="text-emerald-600 dark:text-emerald-400 font-bold text-[10px] shrink-0">실시간 합산</span>
                    </div>
                </div>

                {/* 3. N개월 후 예상 */}
                {!isEditing ? (
                    <div className="p-3.5 sm:p-4 flex flex-col justify-between min-w-0">
                        <div className="flex items-center justify-between gap-1 mb-1 min-w-0">
                            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 truncate">{projectionMonths}개월 후 예상</span>
                            <span className="text-[10px] text-slate-400 font-mono shrink-0">{getProjectedDate()}</span>
                        </div>
                        <div className="flex items-center justify-between gap-2 min-w-0">
                            <div className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tabular-nums tracking-tight truncate">
                                <AnimatedNumber value={calculation.projectedGross} displayMode={displayMode} formatFn={formatNumber} />
                                <span className="text-xs font-bold text-slate-400 ml-0.5">만원</span>
                            </div>
                            <svg className="w-10 h-6 shrink-0 hidden sm:block" viewBox="0 0 40 24" fill="none">
                                <path
                                    d={calculation.growth >= 0 ? 'M2 20 Q 16 17, 24 10 T 38 3' : 'M2 4 Q 16 8, 24 15 T 38 20'}
                                    stroke={calculation.growth >= 0 ? '#10b981' : '#ef4444'}
                                    strokeWidth="2.2"
                                    strokeLinecap="round"
                                />
                            </svg>
                        </div>
                        <div className="text-[11px] mt-1.5 flex items-center gap-1.5 flex-wrap tabular-nums">
                            <span className={`font-black px-1.5 py-0.5 rounded text-[10px] ${calculation.growth >= 0 ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400' : 'bg-rose-50 dark:bg-rose-950/50 text-rose-500'}`}>
                                {calculation.growth >= 0 ? '+' : ''}{formatNumber(calculation.growth, displayMode)}만 ({growthPct >= 0 ? '+' : ''}{formatPercent(growthPct)}%)
                            </span>
                            {compLabel && <span className="text-[10px] text-slate-400 hidden sm:inline">실질 {formatNumber(calculation.realValue, displayMode)}만</span>}
                        </div>
                    </div>
                ) : <div className="p-4" />}

                {/* 4. 총부채 · 대출 */}
                <div className="p-3.5 sm:p-4 flex flex-col justify-between min-w-0">
                    <div className="flex items-center justify-between gap-1 mb-1 min-w-0">
                        <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 truncate">총부채 · 대출</span>
                        <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0 ${totalLoanAmt > 0 ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400' : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400'}`}>
                            {totalLoanAmt > 0 ? `대출 ${loanList.length}건` : '무부채'}
                        </span>
                    </div>
                    <div className={`text-xl sm:text-2xl font-black tabular-nums tracking-tight truncate ${totalLoanAmt > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white'}`}>
                        <AnimatedNumber value={totalLoanAmt} displayMode={displayMode} formatFn={formatNumber} />
                        <span className="text-xs font-bold text-slate-400 ml-0.5">만원</span>
                    </div>
                    <div className="text-[11px] mt-1.5 flex items-center justify-between gap-1 tabular-nums text-slate-400 min-w-0">
                        <span className="truncate">부채비율 {calculation.currentGross > 0 ? formatPercent((totalLoanAmt / calculation.currentGross) * 100) : '0.0'}%</span>
                        {totalLoanAmt > 0 && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 shrink-0">
                                평균 금리 {avgLoanRate.toFixed(2)}%
                            </span>
                        )}
                    </div>
                </div>
            </div>

            {/* 인터랙티브 드릴다운 누적 자산 비중 바 (호버/클릭 시 그룹 내 항목별 세부 비중 표시) */}
            {barSegments.length > 0 && (
                <div
                    className="px-4 py-2.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/40 space-y-2"
                    onMouseLeave={() => setHoveredBarGroup(null)}
                >
                    {/* 1단 메인 누적 바 (내부 계좌 슬라이스 미세 구분 포함) */}
                    <div className="w-full h-2.5 rounded-full overflow-hidden flex bg-slate-200/80 dark:bg-slate-800 gap-1">
                        {barSegments.map(seg => {
                            const isDimmed = activeBarGroupKey && activeBarGroupKey !== seg.key;
                            const isActive = activeBarGroupKey === seg.key;
                            return (
                                <div
                                    key={seg.key}
                                    onMouseEnter={() => setHoveredBarGroup(seg.key)}
                                    onClick={() => setPinnedBarGroup(prev => prev === seg.key ? null : seg.key)}
                                    style={{ width: `${Math.max(2, seg.pct)}%` }}
                                    className={`h-full flex gap-[1px] cursor-pointer transition-all duration-200 first:rounded-l-full last:rounded-r-full overflow-hidden ${
                                        isDimmed ? 'opacity-30' : 'opacity-100'
                                    } ${isActive ? 'ring-1 ring-slate-900/20 dark:ring-white/30' : ''}`}
                                    title={`${seg.label}: ${formatNumber(seg.amount, displayMode)}만원 (${formatPercent(seg.pct)}%) — 클릭하여 세부 구성 고정`}
                                >
                                    {seg.items.length > 0 ? (
                                        seg.items.map(item => (
                                            <div
                                                key={item.id}
                                                style={{ width: `${Math.max(4, item.groupPct)}%`, backgroundColor: item.shade }}
                                                className="h-full transition-all duration-300"
                                            />
                                        ))
                                    ) : (
                                        <div style={{ backgroundColor: seg.color }} className="w-full h-full" />
                                    )}
                                </div>
                            );
                        })}
                    </div>

                    {/* 범례 (호버/클릭 연동) */}
                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px]">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            {barSegments.map(seg => {
                                const isActive = activeBarGroupKey === seg.key;
                                const isPinned = pinnedBarGroup === seg.key;
                                return (
                                    <button
                                        key={seg.key}
                                        type="button"
                                        onMouseEnter={() => setHoveredBarGroup(seg.key)}
                                        onClick={() => setPinnedBarGroup(prev => prev === seg.key ? null : seg.key)}
                                        className={`flex items-center gap-1.5 px-2 py-0.5 -mx-1 rounded-lg tabular-nums transition-all cursor-pointer ${
                                            isActive
                                                ? 'bg-white dark:bg-slate-800 shadow-2xs ring-1 ring-slate-200 dark:ring-slate-700'
                                                : 'hover:bg-white/70 dark:hover:bg-slate-800/60'
                                        }`}
                                    >
                                        <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: seg.color }} />
                                        <span className={`font-semibold ${isActive ? 'text-slate-900 dark:text-white' : 'text-slate-500 dark:text-slate-400'}`}>
                                            {seg.label}
                                        </span>
                                        <span className="font-black text-slate-800 dark:text-slate-200">{formatNumber(seg.amount, displayMode)}만</span>
                                        <span className="text-[10px] text-slate-400">({formatPercent(seg.pct)}%)</span>
                                        {isPinned && <span className="w-1 h-1 rounded-full bg-blue-500" title="고정됨" />}
                                    </button>
                                );
                            })}
                        </div>
                        <span className="hidden md:inline text-[10px] text-slate-400 select-none">
                            {activeBarSegment ? '클릭 시 세부 구성 고정' : '막대/항목에 마우스를 올리면 세부 비중 표시'}
                        </span>
                    </div>

                    {/* 2단 드릴다운 세부 비중 패널 (호버 또는 클릭 고정 시 표시) */}
                    {activeBarSegment && activeBarSegment.items.length > 0 && (
                        <div className="mt-1.5 p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-2xs space-y-2.5 animate-in fade-in duration-150">
                            <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2 min-w-0">
                                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: activeBarSegment.color }} />
                                    <span className="text-xs font-black text-slate-900 dark:text-white">
                                        {activeBarSegment.label} 세부 비중
                                    </span>
                                    <span className="text-[11px] font-mono font-bold text-slate-500 dark:text-slate-400 tabular-nums">
                                        {formatNumber(activeBarSegment.amount, displayMode)}만원 · 전체의 {formatPercent(activeBarSegment.pct)}%
                                    </span>
                                </div>
                                {pinnedBarGroup && (
                                    <button
                                        type="button"
                                        onClick={() => { setPinnedBarGroup(null); setHoveredBarGroup(null); }}
                                        className="text-[10px] font-bold text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 px-1.5 py-0.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                    >
                                        고정 해제 ✕
                                    </button>
                                )}
                            </div>

                            {/* 그룹 내 100% 세부 분할 바 */}
                            <div className="w-full h-2 rounded-full overflow-hidden flex bg-slate-100 dark:bg-slate-800 gap-0.5">
                                {activeBarSegment.items.map(item => (
                                    <div
                                        key={item.id}
                                        style={{ width: `${Math.max(2, item.groupPct)}%`, backgroundColor: item.shade }}
                                        className="h-full first:rounded-l-full last:rounded-r-full transition-all duration-300"
                                        title={`${item.name}: ${formatNumber(item.amount, displayMode)}만원 (그룹 내 ${formatPercent(item.groupPct)}% / 전체 ${formatPercent(item.totalPct)}%)`}
                                    />
                                ))}
                            </div>

                            {/* 그룹 내 개별 계좌 리스트 */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-1.5">
                                {activeBarSegment.items.map(item => (
                                    <div key={item.id} className="flex items-center justify-between gap-2 text-[11px] py-0.5">
                                        <div className="flex items-center gap-1.5 min-w-0">
                                            <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: item.shade }} />
                                            <span className="font-bold text-slate-700 dark:text-slate-200 truncate">{item.name}</span>
                                            <span className="text-[9px] font-bold text-slate-400 bg-slate-100 dark:bg-slate-800 px-1 py-0.2 rounded shrink-0">
                                                {item.sectorLabel}
                                            </span>
                                        </div>
                                        <div className="flex items-center gap-1.5 shrink-0 font-mono tabular-nums">
                                            <span className="font-black text-slate-900 dark:text-white">{formatNumber(item.amount, displayMode)}만</span>
                                            <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 w-10 text-right">
                                                {formatPercent(item.groupPct)}%
                                            </span>
                                            <span className="text-[9px] text-slate-400 hidden sm:inline">
                                                (전체 {formatPercent(item.totalPct)}%)
                                            </span>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* 접이식 설정 패널 */}
            {!isEditing && isSettingsExpanded && (
                <div className="border-t border-gray-100 dark:border-gray-800 animate-in fade-in slide-in-from-top-2 duration-200">
                    <div className="p-4 grid grid-cols-1 md:grid-cols-3 gap-6 text-xs">

                        {/* 1열: 기본 설정 */}
                        <div className="space-y-3">
                            <h3 className="text-[10px] font-black text-indigo-500 dark:text-indigo-400 uppercase tracking-wider">기본 설정</h3>
                            <div>
                                <div className="flex items-center justify-between mb-1">
                                    <span className="text-[10px] font-bold text-gray-500 dark:text-gray-400">계산 기준일</span>
                                    <label className="flex items-center gap-1 text-[10px] text-gray-500 cursor-pointer select-none" title="앱을 열 때마다 오늘 날짜로 자동 갱신">
                                        <input type="checkbox" className="w-3 h-3 rounded accent-blue-600" checked={autoUpdateBaseDate} onChange={(e) => setAutoUpdateBaseDate(e.target.checked)} />
                                        자동 갱신
                                    </label>
                                </div>
                                <input type="date" className="w-full border dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-white rounded-lg px-2.5 py-1.5 focus:ring-1 focus:ring-blue-500 outline-none text-xs" value={baseDate} onChange={(e) => setBaseDate(e.target.value)} />
                            </div>

                            <div className="grid grid-cols-2 gap-2">
                                <div>
                                    <span className="text-[10px] font-bold text-gray-500 dark:text-gray-400 block mb-1">월 고정 수입</span>
                                    <div className="flex items-center gap-1">
                                        <input type="number" className="w-full border dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-white rounded-lg px-2 py-1.5 text-right font-black text-xs focus:ring-1 focus:ring-blue-500 outline-none" value={monthlySalary} onChange={(e) => setMonthlySalary(Number(e.target.value))} />
                                        <span className="text-gray-400 font-bold flex-shrink-0">만</span>
                                    </div>
                                </div>
                                <div>
                                    <span className="text-[10px] font-bold text-gray-500 dark:text-gray-400 block mb-1">급여 수입일</span>
                                    <div className="flex items-center gap-1">
                                        <select className="w-full border dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-white rounded-lg px-2 py-1.5 font-bold text-xs focus:ring-1 focus:ring-blue-500 outline-none" value={salaryDay} onChange={(e) => setSalaryDay(Number(e.target.value))}>
                                            {Array.from({ length: 31 }, (_, i) => i + 1).map(d => <option key={d} value={d}>{d}일</option>)}
                                        </select>
                                        {onOpenPaydayModal && (
                                            <button
                                                type="button"
                                                onClick={onOpenPaydayModal}
                                                title="이번 달 월급날 현금흐름(저축·대출·소비) 정산 팝업 열기"
                                                className="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-[10px] whitespace-nowrap transition-colors cursor-pointer"
                                            >
                                                정산
                                            </button>
                                        )}
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* 2열: 목표 시뮬레이션 */}
                        <div className="space-y-3">
                            <h3 className="text-[10px] font-black text-indigo-500 dark:text-indigo-400 uppercase tracking-wider">목표 시뮬레이션</h3>
                            <div className="flex bg-gray-100 dark:bg-gray-800 p-0.5 rounded-lg">
                                <button onClick={() => setGoalMode('months')} className={`flex-1 py-1 rounded-md text-[10px] font-black transition-all ${goalMode === 'months' ? 'bg-indigo-600 text-white shadow' : 'text-gray-500 hover:bg-gray-200 dark:hover:bg-gray-700'}`}>기간 기준</button>
                                <button onClick={() => setGoalMode('amount')} className={`flex-1 py-1 rounded-md text-[10px] font-black transition-all ${goalMode === 'amount' ? 'bg-indigo-600 text-white shadow' : 'text-gray-500 hover:bg-gray-200 dark:hover:bg-gray-700'}`}>금액 기준</button>
                            </div>
                            {goalMode === 'months' ? (
                                <div>
                                    <div className="flex justify-between items-center mb-1">
                                        <span className="text-[10px] font-bold text-gray-500 dark:text-gray-400">목표 예측 기간</span>
                                        <span className="font-black text-indigo-600 dark:text-indigo-400 text-xs">{projectionMonths}개월 ({formatPercent(projectionMonths / 12)}년)</span>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <button
                                            type="button"
                                            onClick={() => setIsPlaying(!isPlaying)}
                                            className={`p-1.5 rounded-lg transition-all flex items-center justify-center shrink-0 shadow-2xs ${
                                                isPlaying 
                                                    ? 'bg-rose-500 hover:bg-rose-600 text-white animate-pulse' 
                                                    : 'bg-indigo-600 hover:bg-indigo-700 text-white'
                                            }`}
                                            title={isPlaying ? "시뮬레이션 일시 정지" : "1~120개월 자산 추이 타임랩스 재생"}
                                        >
                                            {isPlaying ? (
                                                <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 24 24"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>
                                            ) : (
                                                <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
                                            )}
                                        </button>
                                        <input 
                                            type="range" 
                                            min="1" 
                                            max="120" 
                                            className="flex-1 accent-indigo-600 h-1.5 rounded-lg appearance-none cursor-pointer bg-gray-200 dark:bg-gray-700" 
                                            value={projectionMonths} 
                                            onChange={(e) => { setProjectionMonths(Number(e.target.value)); setIsPlaying(false); }} 
                                        />
                                    </div>
                                </div>
                            ) : (
                                <div>
                                    <div className="flex justify-between items-center mb-1">
                                        <span className="text-[10px] font-bold text-gray-500 dark:text-gray-400">목표 순자산</span>
                                        <span className="font-black text-indigo-600 dark:text-indigo-400 text-xs">{formatNumber(targetAmount, displayMode)}만원</span>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <button
                                            type="button"
                                            onClick={() => setIsPlaying(!isPlaying)}
                                            className={`p-1.5 rounded-lg transition-all flex items-center justify-center shrink-0 shadow-2xs ${
                                                isPlaying 
                                                    ? 'bg-rose-500 hover:bg-rose-600 text-white animate-pulse' 
                                                    : 'bg-indigo-600 hover:bg-indigo-700 text-white'
                                            }`}
                                            title={isPlaying ? "시뮬레이션 일시 정지" : "월별 자산 추이 타임랩스 재생 (목표 도달 시뮬레이션)"}
                                        >
                                            {isPlaying ? (
                                                <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 24 24"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>
                                            ) : (
                                                <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
                                            )}
                                        </button>
                                        <input type="range" min="1000" max="500000" step="1000" className="flex-1 accent-indigo-600 h-1.5 rounded-lg appearance-none cursor-pointer bg-gray-200 dark:bg-gray-700" value={targetAmount} onChange={(e) => setTargetAmount(Number(e.target.value))} />
                                        <input type="number" className="w-20 border dark:border-gray-700 bg-white dark:bg-gray-800 rounded-lg px-2 py-1 text-right text-[10px] font-black focus:ring-1 focus:ring-blue-500 outline-none" value={targetAmount} onChange={(e) => setTargetAmount(Number(e.target.value))} />
                                    </div>
                                </div>
                            )}
                            <div>
                                <div className="flex justify-between items-center mb-1">
                                    <span className="text-[10px] font-bold text-gray-500 dark:text-gray-400 flex items-center gap-0.5">
                                        물가 상승률 (연) <TooltipGuide tip="실질 가치 계산에 반영할 연간 물가 상승률입니다." />
                                    </span>
                                    <span className="font-black text-indigo-600 dark:text-indigo-400 text-xs">{inflationRate}%</span>
                                </div>
                                <div className="flex items-center gap-2">
                                    <input type="range" min="0" max="10" step="0.1" className="flex-1 accent-indigo-600 h-1 rounded-lg appearance-none cursor-pointer bg-gray-200 dark:bg-gray-700" value={inflationRate} onChange={(e) => setInflationRate(Number(e.target.value))} />
                                    <input type="number" className="w-14 border dark:border-gray-700 bg-white dark:bg-gray-800 rounded-lg px-2 py-1 text-right text-[10px] font-black focus:ring-1 focus:ring-blue-500 outline-none" value={inflationRate} onChange={(e) => setInflationRate(Number(e.target.value))} />
                                </div>
                            </div>
                        </div>

                        {/* 3열: 데이터 도구 */}
                        <div className="space-y-3">
                            <h3 className="text-[10px] font-black text-indigo-500 dark:text-indigo-400 uppercase tracking-wider">데이터 도구</h3>
                            <div className="grid grid-cols-3 gap-2">
                                <button onClick={onOpenDataManage} title="데이터 내보내기 / 불러오기" className="flex flex-col items-center justify-center py-3 px-1 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 hover:border-emerald-200 transition-all active:scale-95 group">
                                    <svg className="w-5 h-5 mb-1 group-hover:scale-110 transition-transform" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M8 4H6a2 2 0 00-2 2v12a2 2 0 002 2h12a2 2 0 002-2V8a2 2 0 00-2-2h-2m-4-2v8m0 0l-3-3m3 3l3-3" /></svg>
                                    <span className="text-[9px] font-black tracking-tight">백업/복구</span>
                                </button>
                                <button onClick={saveCurrentAsset} title="현재 자산을 히스토리에 저장" className="flex flex-col items-center justify-center py-3 px-1 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/30 hover:border-indigo-200 transition-all active:scale-95 group">
                                    <svg className="w-5 h-5 mb-1 group-hover:scale-110 transition-transform" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" /></svg>
                                    <span className="text-[9px] font-black tracking-tight">히스토리</span>
                                </button>
                                <button onClick={saveScenario} title="현재 계획을 시나리오로 저장" className="flex flex-col items-center justify-center py-3 px-1 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-purple-600 dark:text-purple-400 hover:bg-purple-50 dark:hover:bg-purple-950/30 hover:border-purple-200 transition-all active:scale-95 group">
                                    <svg className="w-5 h-5 mb-1 group-hover:scale-110 transition-transform" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" /></svg>
                                    <span className="text-[9px] font-black tracking-tight">시나리오</span>
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default AssetSummaryCard;
