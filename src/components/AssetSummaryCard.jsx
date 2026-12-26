import React, { useState, useMemo, useEffect } from 'react';
import AnimatedNumber from './AnimatedNumber';

const COMPACT_STORAGE_KEY = 'assetDashboard_summary_compact';

const AssetSummaryCard = (props) => {
    const {
        calculation, assets, currentSectorTotals, projectionMonths, baseMonth, baseDate, setBaseDate,
        displayMode, onToggleDisplayMode, editingPhase, isCalculating, monthlySalary, setMonthlySalary,
        salaryDay, setSalaryDay, autoUpdateBaseDate, setAutoUpdateBaseDate,
        onOpenDataManage, saveCurrentAsset, saveScenario, goalMode, setGoalMode,
        setProjectionMonths, targetAmount, setTargetAmount, inflationRate, setInflationRate,
        onOpenPaydayModal,
        totalMonthlyExpense = 0,
        totalSectorMonthlyContrib = 0,
        assetHistory = [],
        onJumpToSector
    } = props;

    const [isSettingsExpanded, setIsSettingsExpanded] = useState(false);
    const [isCompact, setIsCompact] = useState(() => {
        try { return localStorage.getItem(COMPACT_STORAGE_KEY) === 'true'; } catch { return false; }
    });
    const [isPlaying, setIsPlaying] = useState(false);
    const [hoveredBarGroup, setHoveredBarGroup] = useState(null);
    const [pinnedBarGroup, setPinnedBarGroup] = useState(null);
    const [editingField, setEditingField] = useState(null); // 'salary' | 'inflation' | 'target' | null
    const [draftValue, setDraftValue] = useState('');

    const startInlineEdit = (field, currentVal) => {
        setEditingField(field);
        setDraftValue(String(currentVal ?? ''));
    };

    const commitInlineEdit = () => {
        if (!editingField) return;
        const parsed = Number(draftValue);
        if (Number.isFinite(parsed)) {
            if (editingField === 'salary') setMonthlySalary(Math.max(0, parsed));
            else if (editingField === 'inflation') setInflationRate(Math.max(0, Math.min(30, parsed)));
            else if (editingField === 'target') setTargetAmount(Math.max(0, parsed));
        }
        setEditingField(null);
    };

    const toggleCompact = () => {
        setIsCompact(prev => {
            const next = !prev;
            try { localStorage.setItem(COMPACT_STORAGE_KEY, String(next)); } catch {}
            return next;
        });
    };

    useEffect(() => {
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
    const isHiddenMode = displayMode !== 'amount';

    const getProjectedDate = () => {
        try {
            const [y, m] = (baseDate || baseMonth || '').split('-').map(Number);
            const d = new Date(y || new Date().getFullYear(), (m || 1) - 1, 1);
            d.setMonth(d.getMonth() + projectionMonths);
            return String(d.getFullYear()).slice(2) + '년 ' + String(d.getMonth() + 1).padStart(2, '0') + '월';
        } catch { return ''; }
    };

    const growthPct = calculation.currentGross > 0 ? (calculation.growth / calculation.currentGross * 100) : 0;

    // 1. 직전 히스토리 대비 순자산 증감 (델타) 계산
    const netWorthDelta = useMemo(() => {
        if (!Array.isArray(assetHistory) || assetHistory.length === 0) return null;
        const valid = assetHistory
            .filter(h => h && h.date && (typeof h.net === 'number' || typeof h.netWorth === 'number' || typeof h.totalNet === 'number'))
            .sort((a, b) => new Date(b.date) - new Date(a.date));
        if (valid.length === 0) return null;

        const todayStr = (baseDate || new Date().toISOString().slice(0, 10)).slice(0, 10);
        const refSnap = valid.find(h => String(h.date).slice(0, 10) !== todayStr) || valid[0];
        const prevNet = Number(refSnap.net ?? refSnap.netWorth ?? refSnap.totalNet ?? 0);
        if (!Number.isFinite(prevNet)) return null;
        const diff = Number(calculation.currentNet || 0) - prevNet;
        const pct = prevNet !== 0 ? (diff / Math.abs(prevNet)) * 100 : 0;
        return {
            diff,
            pct,
            date: String(refSnap.date).slice(0, 10)
        };
    }, [assetHistory, calculation.currentNet, baseDate]);

    // 2. 월 현금흐름 · 저축여력 계산
    const salaryNum = Math.max(0, Number(monthlySalary || 0));
    const expenseNum = Math.max(0, Number(totalMonthlyExpense || 0));
    const contribNum = Math.max(0, Number(totalSectorMonthlyContrib || 0));
    const monthlyCashflow = salaryNum - expenseNum;
    const savingsRatePct = salaryNum > 0 ? (monthlyCashflow / salaryNum) * 100 : 0;
    const freeAfterContrib = monthlyCashflow - contribNum;

    const expenseBarPct = salaryNum > 0 ? Math.min(100, (expenseNum / salaryNum) * 100) : 0;
    const contribBarPct = salaryNum > 0 ? Math.min(Math.max(0, 100 - expenseBarPct), (contribNum / salaryNum) * 100) : 0;
    const freeBarPct = Math.max(0, 100 - expenseBarPct - contribBarPct);

    // 3. 실제 시뮬레이션 데이터 기반 미니 스파크라인 생성 (와이드 비율)
    const sparklineData = useMemo(() => {
        const projs = calculation?.monthlyProjections;
        if (!Array.isArray(projs) || projs.length === 0) return null;
        const limit = Math.max(1, Math.min(projectionMonths, projs.length));
        const rawPoints = [Number(calculation.currentGross || 0)];
        for (let i = 0; i < limit; i++) {
            rawPoints.push(Number(projs[i]?.gross ?? 0));
        }
        const maxPts = 28;
        const sampled = rawPoints.length <= maxPts
            ? rawPoints
            : Array.from({ length: maxPts }, (_, idx) => {
                const pos = Math.round((idx / (maxPts - 1)) * (rawPoints.length - 1));
                return rawPoints[pos];
            });

        const minV = Math.min(...sampled);
        const maxV = Math.max(...sampled);
        const span = Math.max(1, maxV - minV);
        const W = 68;
        const H = 26;
        const padX = 2;
        const padY = 3;

        const coords = sampled.map((v, idx) => {
            const x = padX + (idx / Math.max(1, sampled.length - 1)) * (W - padX * 2);
            const y = H - padY - ((v - minV) / span) * (H - padY * 2);
            return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)) };
        });

        const linePath = coords.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x} ${p.y}`).join(' ');
        const areaPath = `${linePath} L${coords[coords.length - 1].x} ${H} L${coords[0].x} ${H} Z`;
        const lastPt = coords[coords.length - 1];
        const isUp = sampled[sampled.length - 1] >= sampled[0];

        return { W, H, linePath, areaPath, lastPt, isUp };
    }, [calculation?.monthlyProjections, calculation?.currentGross, projectionMonths]);

    // 4. 7대 자산 섹터 집계 + 섹터 내 개별 계좌 드릴다운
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
            {/* 상단 컨트롤 바 */}
            {!isEditing && (
                <div className="px-4 py-2.5 border-b border-slate-100 dark:border-slate-800/90 flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-slate-900">
                    <div className="flex items-center gap-2">
                        <span className="text-xs font-black tracking-tight text-slate-900 dark:text-slate-100">자산 요약</span>
                        {calculation?.error ? (
                            <span
                                className="w-2 h-2 rounded-full bg-rose-500 shrink-0 cursor-help"
                                title="실시간 연동 실패"
                                aria-label="실시간 연동 실패"
                            />
                        ) : isCalculating && !isPlaying ? (
                            <span
                                className="w-2 h-2 rounded-full bg-amber-400 animate-pulse shrink-0 cursor-help"
                                title="연결 및 계산 중..."
                                aria-label="연결 및 계산 중"
                            />
                        ) : (
                            <span
                                className="w-2 h-2 rounded-full bg-emerald-500 shrink-0 cursor-help"
                                title="실시간 연동"
                                aria-label="실시간 연동"
                            />
                        )}
                        <span className="hidden sm:inline text-[11px] text-slate-400 font-mono">{baseDate || baseMonth}</span>
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                        <div className="flex items-center bg-slate-100/90 dark:bg-slate-800/90 p-0.5 rounded-lg text-[11px] font-bold">
                            {[
                                { m: 1, lbl: '1개월' },
                                { m: 6, lbl: '6개월' },
                                { m: 12, lbl: '1년' },
                                { m: 36, lbl: '3년' }
                            ].map(opt => (
                                <button
                                    key={opt.m}
                                    type="button"
                                    onClick={() => setProjectionMonths(opt.m)}
                                    className={`px-2 py-0.5 rounded-md transition-all cursor-pointer ${
                                        projectionMonths === opt.m
                                            ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-300 shadow-2xs'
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
                                className={`px-2 py-1 rounded-lg text-[11px] font-bold border transition-all flex items-center gap-1 cursor-pointer ${
                                    isHiddenMode
                                        ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-300 border-blue-200 dark:border-blue-800'
                                        : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200/90 dark:border-slate-700 hover:border-slate-300'
                                }`}
                                title="금액 표시 / 비율(%) 전환"
                            >
                                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24">
                                    {!isHiddenMode ? (
                                        <path strokeLinecap="round" strokeLinejoin="round" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
                                    ) : (
                                        <>
                                            <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                                            <path strokeLinecap="round" strokeLinejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                                        </>
                                    )}
                                </svg>
                                <span className="hidden sm:inline">{!isHiddenMode ? '금액 숨기기' : '금액 표시'}</span>
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={toggleCompact}
                            className={`px-2 py-1 rounded-lg text-[11px] font-bold border transition-all flex items-center gap-1 cursor-pointer ${
                                isCompact
                                    ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800'
                                    : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200/90 dark:border-slate-700 hover:border-slate-300'
                            }`}
                            title={isCompact ? '요약 패널 전체 펼치기' : '1줄 슬림 모드로 축소'}
                        >
                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                                {isCompact ? (
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M4 8V4m0 0h4M4 4l5 5m11-1V4m0 0h-4m4 0l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5l-5-5m5 5v-4m0 4h-4" />
                                ) : (
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h7" />
                                )}
                            </svg>
                            <span className="hidden md:inline">{isCompact ? '펼치기' : '축소'}</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => setIsSettingsExpanded(!isSettingsExpanded)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all flex items-center gap-1 cursor-pointer ${
                                isSettingsExpanded
                                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white'
                                    : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200/90 dark:border-slate-700 hover:border-blue-400'
                            }`}
                        >
                            <span>시뮬레이션 설정</span>
                            <svg className={`w-3 h-3 transition-transform duration-200 ${isSettingsExpanded ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M19 9l-7 7-7-7" /></svg>
                        </button>
                    </div>
                </div>
            )}

            {/* 1줄 축소 모드 */}
            {!isEditing && isCompact ? (
                <div className="px-4 py-2.5 bg-slate-50/40 dark:bg-slate-900 flex flex-wrap items-center justify-between gap-x-5 gap-y-2 text-xs tabular-nums">
                    <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
                        <div className="flex items-baseline gap-1.5">
                            <span className="text-[11px] font-bold text-blue-600 dark:text-blue-400">순자산</span>
                            <span className="text-sm font-black text-slate-900 dark:text-white">
                                <AnimatedNumber value={calculation.currentNet} displayMode={displayMode} formatFn={formatNumber} />만
                            </span>
                            {netWorthDelta && netWorthDelta.diff !== 0 && !isHiddenMode && (
                                <span
                                    title={`${netWorthDelta.date} 기록 대비`}
                                    className={`text-[10px] font-bold ${netWorthDelta.diff > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}`}
                                >
                                    {netWorthDelta.diff > 0 ? '▲' : '▼'}{formatNumber(Math.abs(netWorthDelta.diff))}만
                                </span>
                            )}
                        </div>
                        <span className="hidden sm:inline text-slate-200 dark:text-slate-700">|</span>
                        <div className="flex items-baseline gap-1.5">
                            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">월 저축여력</span>
                            <span className={`text-sm font-black ${monthlyCashflow >= 0 ? 'text-slate-900 dark:text-white' : 'text-rose-600 dark:text-rose-400'}`}>
                                {monthlyCashflow >= 0 ? '+' : ''}<AnimatedNumber value={monthlyCashflow} displayMode={displayMode} formatFn={formatNumber} />만
                            </span>
                            <span className="text-[10px] font-bold text-slate-400">({formatPercent(savingsRatePct)}%)</span>
                        </div>
                        <span className="hidden sm:inline text-slate-200 dark:text-slate-700">|</span>
                        <div className="flex items-baseline gap-1.5">
                            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">{projectionMonths}개월 후</span>
                            <span className="text-sm font-black text-slate-900 dark:text-white">
                                <AnimatedNumber value={calculation.projectedGross} displayMode={displayMode} formatFn={formatNumber} />만
                            </span>
                            <span className={`text-[10px] font-bold ${calculation.growth >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}`}>
                                ({growthPct >= 0 ? '+' : ''}{formatPercent(growthPct)}%)
                            </span>
                        </div>
                        <span className="hidden sm:inline text-slate-200 dark:text-slate-700">|</span>
                        <div className="flex items-baseline gap-1.5">
                            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">부채</span>
                            <span className={`text-sm font-black ${totalLoanAmt > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                                {totalLoanAmt > 0 ? <><AnimatedNumber value={totalLoanAmt} displayMode={displayMode} formatFn={formatNumber} />만</> : '무부채'}
                            </span>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={toggleCompact}
                        className="text-[10px] font-bold text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 transition-colors cursor-pointer"
                    >
                        펼치기 ↓
                    </button>
                </div>
            ) : (
                <>
                    {/* 1행 4열 컴팩트 KPI 스트립 (와이드 화면 여백 최소화 + 순자산 시각 강조) */}
                    <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x divide-slate-100 dark:divide-slate-800 bg-white dark:bg-slate-900">
                        {/* 1. 순자산 (자기자본) — 좌측 은은한 하이라이트로 1순위 강조 */}
                        <div className="p-3.5 sm:p-4 flex flex-col justify-between min-w-0 bg-gradient-to-br from-blue-50/55 via-white to-white dark:from-blue-950/25 dark:via-slate-900 dark:to-slate-900">
                            <div className="flex items-center justify-between gap-1.5 mb-1 min-w-0">
                                <div className="flex items-center gap-1.5 min-w-0">
                                    <span className="w-1.5 h-1.5 rounded-full bg-blue-600 shrink-0" />
                                    <span className="text-[11px] font-black text-blue-600 dark:text-blue-400 truncate">
                                        {isEditing ? '가상 순자산' : '순자산 (자기자본)'}
                                    </span>
                                </div>
                                {netWorthDelta && !isEditing ? (
                                    <span
                                        title={`직전 기록(${netWorthDelta.date}) 대비 ${netWorthDelta.diff >= 0 ? '+' : ''}${formatNumber(netWorthDelta.diff)}만원 (${netWorthDelta.pct >= 0 ? '+' : ''}${formatPercent(netWorthDelta.pct)}%)`}
                                        className={`text-[10px] font-bold px-1.5 py-0.5 rounded tabular-nums shrink-0 ${
                                            netWorthDelta.diff > 0
                                                ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400'
                                                : netWorthDelta.diff < 0
                                                    ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-500'
                                                    : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                                        }`}
                                    >
                                        {isHiddenMode
                                            ? `${netWorthDelta.pct >= 0 ? '+' : ''}${formatPercent(netWorthDelta.pct)}%`
                                            : netWorthDelta.diff === 0
                                                ? '변동없음'
                                                : `${netWorthDelta.diff > 0 ? '▲' : '▼'} ${formatNumber(Math.abs(netWorthDelta.diff))}만`
                                        }
                                    </span>
                                ) : (
                                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-300 tabular-nums shrink-0">
                                        자기자본 {formatPercent(netRatioPct)}%
                                    </span>
                                )}
                            </div>
                            <div className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tabular-nums tracking-tight truncate">
                                <AnimatedNumber value={calculation.currentNet} displayMode={displayMode} formatFn={formatNumber} />
                                <span className="text-xs font-bold text-slate-400 ml-0.5">만원</span>
                            </div>
                            <div className="mt-2 space-y-1">
                                <div className="flex items-center justify-between gap-1 text-[10px] text-slate-400 font-semibold tabular-nums">
                                    <span className="truncate">
                                        총자산 {formatNumber(calculation.currentGross, displayMode)}만 · {totalAccountCount}건
                                    </span>
                                    <span className="font-mono font-bold text-blue-600 dark:text-blue-400 shrink-0">
                                        {targetAmount > 0 ? `목표 ${formatPercent(targetProgressPct)}%` : `${formatPercent(netRatioPct)}%`}
                                    </span>
                                </div>
                                <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                                    <div className="h-full bg-gradient-to-r from-blue-500 to-indigo-500 rounded-full transition-all duration-500" style={{ width: `${targetProgressPct}%` }} />
                                </div>
                            </div>
                        </div>

                        {/* 2. 월 현금흐름 · 저축여력 */}
                        <div className="p-3.5 sm:p-4 flex flex-col justify-between min-w-0">
                            <div className="flex items-center justify-between gap-1 mb-1 min-w-0">
                                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 truncate">월 현금흐름 · 저축여력</span>
                                <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded tabular-nums shrink-0 ${
                                    savingsRatePct >= 30
                                        ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400'
                                        : savingsRatePct >= 10
                                            ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-300'
                                            : savingsRatePct >= 0
                                                ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                                                : 'bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400'
                                }`}>
                                    저축률 {formatPercent(savingsRatePct)}%
                                </span>
                            </div>
                            <div className={`text-xl sm:text-2xl font-black tabular-nums tracking-tight truncate ${
                                monthlyCashflow < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white'
                            }`}>
                                {monthlyCashflow > 0 && !isHiddenMode ? '+' : ''}
                                <AnimatedNumber value={monthlyCashflow} displayMode={displayMode} formatFn={formatNumber} />
                                <span className="text-xs font-bold text-slate-400 ml-0.5">만원/월</span>
                            </div>
                            <div className="mt-2 space-y-1">
                                <div className="flex items-center justify-between gap-1 text-[10px] text-slate-400 font-semibold tabular-nums">
                                    <span className="truncate">
                                        수입 {formatNumber(salaryNum, displayMode)} · 지출 {formatNumber(expenseNum, displayMode)}
                                        {freeAfterContrib < 0 && !isHiddenMode && (
                                            <span className="text-rose-500 font-bold ml-1">(초과 {formatNumber(Math.abs(freeAfterContrib))}만)</span>
                                        )}
                                    </span>
                                    {onOpenPaydayModal && !isEditing && (
                                        <button
                                            type="button"
                                            onClick={onOpenPaydayModal}
                                            title="이번 달 월급날 현금흐름 정산 팝업 열기"
                                            className="text-[10px] font-bold text-blue-600 dark:text-blue-400 hover:underline shrink-0 cursor-pointer"
                                        >
                                            정산
                                        </button>
                                    )}
                                </div>
                                <div
                                    className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex"
                                    title={`고정지출 ${formatNumber(expenseNum)}만 · 월납입/상환 ${formatNumber(contribNum)}만 · 여유 ${formatNumber(Math.max(0, freeAfterContrib))}만`}
                                >
                                    {expenseBarPct > 0 && (
                                        <div className="h-full bg-slate-300 dark:bg-slate-600 transition-all duration-300" style={{ width: `${expenseBarPct}%` }} />
                                    )}
                                    {contribBarPct > 0 && (
                                        <div className={`h-full transition-all duration-300 ${freeAfterContrib < 0 ? 'bg-rose-500' : 'bg-blue-500'}`} style={{ width: `${contribBarPct}%` }} />
                                    )}
                                    {freeBarPct > 0 && (
                                        <div className="h-full bg-emerald-500 transition-all duration-300" style={{ width: `${freeBarPct}%` }} />
                                    )}
                                </div>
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
                                    {sparklineData && (
                                        <svg
                                            className="w-16 h-6 shrink-0 hidden sm:block overflow-visible"
                                            viewBox={`0 0 ${sparklineData.W} ${sparklineData.H}`}
                                            fill="none"
                                            aria-label={`${projectionMonths}개월 예상 자산 추이`}
                                        >
                                            <defs>
                                                <linearGradient id="summarySparkGrad" x1="0" y1="0" x2="0" y2="1">
                                                    <stop offset="0%" stopColor={sparklineData.isUp ? '#10b981' : '#ef4444'} stopOpacity="0.24" />
                                                    <stop offset="100%" stopColor={sparklineData.isUp ? '#10b981' : '#ef4444'} stopOpacity="0" />
                                                </linearGradient>
                                            </defs>
                                            <path d={sparklineData.areaPath} fill="url(#summarySparkGrad)" />
                                            <path
                                                d={sparklineData.linePath}
                                                stroke={sparklineData.isUp ? '#10b981' : '#ef4444'}
                                                strokeWidth="1.8"
                                                strokeLinecap="round"
                                                strokeLinejoin="round"
                                            />
                                            <circle
                                                cx={sparklineData.lastPt.x}
                                                cy={sparklineData.lastPt.y}
                                                r="2.2"
                                                fill={sparklineData.isUp ? '#10b981' : '#ef4444'}
                                            />
                                        </svg>
                                    )}
                                </div>
                                <div className="text-[11px] mt-1.5 flex items-center justify-between gap-1.5 flex-wrap tabular-nums">
                                    <span className={`font-black px-1.5 py-0.5 rounded text-[10px] ${calculation.growth >= 0 ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400' : 'bg-rose-50 dark:bg-rose-950/60 text-rose-500'}`}>
                                        {calculation.growth >= 0 ? '+' : ''}{formatNumber(calculation.growth, displayMode)}만 ({growthPct >= 0 ? '+' : ''}{formatPercent(growthPct)}%)
                                    </span>
                                    <span className="text-[10px] text-slate-400 hidden sm:inline">실질 {formatNumber(calculation.realValue, displayMode)}만</span>
                                </div>
                            </div>
                        ) : <div className="p-4" />}

                        {/* 4. 총부채 · 대출 */}
                        <div className="p-3.5 sm:p-4 flex flex-col justify-between min-w-0">
                            <div className="flex items-center justify-between gap-1 mb-1 min-w-0">
                                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 truncate">총부채 · 대출</span>
                                <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0 ${totalLoanAmt > 0 ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400' : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400'}`}>
                                    {totalLoanAmt > 0 ? `대출 ${loanList.length}건` : '무부채'}
                                </span>
                            </div>
                            <div className={`text-xl sm:text-2xl font-black tabular-nums tracking-tight truncate ${totalLoanAmt > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white'}`}>
                                <AnimatedNumber value={totalLoanAmt} displayMode={displayMode} formatFn={formatNumber} />
                                <span className="text-xs font-bold text-slate-400 ml-0.5">만원</span>
                            </div>
                            <div className="text-[11px] mt-1.5 flex items-center justify-between gap-1 tabular-nums text-slate-400 min-w-0">
                                <span className="truncate">부채비율 {calculation.currentGross > 0 ? formatPercent((totalLoanAmt / calculation.currentGross) * 100) : '0.0'}%</span>
                                {totalLoanAmt > 0 ? (
                                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 shrink-0">
                                        평균 {avgLoanRate.toFixed(2)}%
                                    </span>
                                ) : (
                                    <span className="text-[10px] font-semibold text-emerald-600/80 dark:text-emerald-400/80 shrink-0">이자 부담 없음</span>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* 인터랙티브 드릴다운 누적 자산 비중 바 */}
                    {barSegments.length > 0 && (
                        <div
                            className="px-4 py-2.5 border-t border-slate-100 dark:border-slate-800/90 bg-slate-50/40 dark:bg-slate-900/40 space-y-2"
                            onMouseLeave={() => setHoveredBarGroup(null)}
                        >
                            {/* 1단 메인 누적 바 */}
                            <div className="w-full h-2 rounded-full overflow-hidden flex bg-slate-200/80 dark:bg-slate-800 gap-1">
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
                                            title={`${seg.label}: ${formatNumber(seg.amount, displayMode)}만원 (${formatPercent(seg.pct)}%)`}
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

                            {/* 범례 */}
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px]">
                                {barSegments.map(seg => {
                                    const isActive = activeBarGroupKey === seg.key;
                                    const isPinned = pinnedBarGroup === seg.key;
                                    return (
                                        <button
                                            key={seg.key}
                                            type="button"
                                            onMouseEnter={() => setHoveredBarGroup(seg.key)}
                                            onClick={() => setPinnedBarGroup(prev => prev === seg.key ? null : seg.key)}
                                            className={`flex items-center gap-1.5 px-2 py-0.5 -mx-0.5 rounded-lg tabular-nums transition-all cursor-pointer ${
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

                            {/* 2단 드릴다운 세부 비중 패널 */}
                            {activeBarSegment && activeBarSegment.items.length > 0 && (
                                <div className="mt-1.5 p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-2xs space-y-2.5 animate-in fade-in duration-150">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div className="flex items-center gap-2 min-w-0">
                                            <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: activeBarSegment.color }} />
                                            <span className="text-xs font-black text-slate-900 dark:text-white">
                                                {activeBarSegment.label} 세부 비중
                                            </span>
                                            <span className="text-[11px] font-mono font-bold text-slate-500 dark:text-slate-400 tabular-nums">
                                                {formatNumber(activeBarSegment.amount, displayMode)}만원 · 전체의 {formatPercent(activeBarSegment.pct)}%
                                            </span>
                                        </div>
                                        <div className="flex items-center gap-1.5">
                                            {onJumpToSector && (
                                                <button
                                                    type="button"
                                                    onClick={() => onJumpToSector(activeBarSegment.key)}
                                                    className="text-[10px] font-bold text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/50 px-2 py-0.5 rounded-md border border-blue-200/70 dark:border-blue-800/70 transition-colors cursor-pointer"
                                                >
                                                    이동 →
                                                </button>
                                            )}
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
                                            <div
                                                key={item.id}
                                                onClick={() => onJumpToSector && onJumpToSector(activeBarSegment.key, item.id)}
                                                className={`flex items-center justify-between gap-2 text-[11px] py-0.5 px-1.5 -mx-1.5 rounded-lg transition-colors ${
                                                    onJumpToSector ? 'cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/60' : ''
                                                }`}
                                            >
                                                <div className="flex items-center gap-1.5 min-w-0">
                                                    <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: item.shade }} />
                                                    <span className="font-bold text-slate-700 dark:text-slate-200 truncate">{item.name}</span>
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
                </>
            )}

            {/* 접이식 슬림 시뮬레이션 설정 패널 (좌: 큼직한 핵심 기준값 4칸 / 우: 시뮬레이션 슬라이더 + 빠른 도구) */}
            {!isEditing && isSettingsExpanded && (
                <div className="border-t border-slate-100 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/50 animate-in fade-in slide-in-from-top-2 duration-200 px-4 py-3">
                    <div className="flex flex-col xl:flex-row xl:items-center gap-4">
                        {/* 좌측: 핵심 기본 설정 (중요도에 맞게 큼직하고 여유 있게 배치, 클릭 시 인라인 수정) */}
                        <div className="flex-1 grid grid-cols-2 sm:grid-cols-4 gap-3 min-w-0">
                            {/* 계산 기준일 */}
                            <div className="flex flex-col justify-center px-3 py-2 rounded-xl bg-white dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/70 min-w-0">
                                <div className="flex items-center justify-between gap-1 mb-0.5">
                                    <span className="text-[11px] font-bold text-slate-400">계산 기준일</span>
                                    <label className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer select-none" title="앱을 열 때마다 오늘 날짜로 자동 갱신">
                                        <input type="checkbox" className="w-3 h-3 rounded accent-blue-600" checked={autoUpdateBaseDate} onChange={(e) => setAutoUpdateBaseDate(e.target.checked)} />
                                        자동
                                    </label>
                                </div>
                                <input
                                    type="date"
                                    className="w-full bg-transparent hover:bg-slate-100/80 dark:hover:bg-slate-700/60 text-slate-900 dark:text-white font-mono font-black text-base rounded-md px-1 py-0.5 -ml-1 focus:bg-white dark:focus:bg-slate-800 focus:ring-1 focus:ring-blue-500 outline-none transition-colors cursor-pointer"
                                    value={baseDate}
                                    onChange={(e) => setBaseDate(e.target.value)}
                                />
                            </div>

                            {/* 월 고정 수입 (클릭 시 인라인 편집) */}
                            <div className="flex flex-col justify-center px-3 py-2 rounded-xl bg-white dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/70 min-w-0">
                                <span className="text-[11px] font-bold text-slate-400 mb-0.5">월 고정 수입</span>
                                {editingField === 'salary' ? (
                                    <span className="inline-flex items-center gap-1">
                                        <input
                                            type="number"
                                            autoFocus
                                            className="w-24 px-1.5 py-0.5 text-right text-base font-black bg-white dark:bg-slate-900 border border-blue-400 rounded-md outline-none text-slate-900 dark:text-white tabular-nums"
                                            value={draftValue}
                                            onChange={(e) => setDraftValue(e.target.value)}
                                            onBlur={commitInlineEdit}
                                            onKeyDown={(e) => {
                                                if (e.key === 'Enter') commitInlineEdit();
                                                if (e.key === 'Escape') setEditingField(null);
                                            }}
                                        />
                                        <span className="text-xs font-bold text-slate-400">만원</span>
                                    </span>
                                ) : (
                                    <button
                                        type="button"
                                        onClick={() => startInlineEdit('salary', monthlySalary)}
                                        title="클릭하여 월 고정 수입 수정"
                                        className="text-left text-base font-black text-slate-900 dark:text-white tabular-nums hover:bg-slate-100/80 dark:hover:bg-slate-700/60 hover:text-blue-600 dark:hover:text-blue-400 px-1 py-0.5 -ml-1 rounded-md transition-colors cursor-pointer truncate"
                                    >
                                        {formatNumber(monthlySalary, displayMode)}<span className="text-xs font-bold text-slate-400 ml-0.5">만원</span>
                                    </button>
                                )}
                            </div>

                            {/* 급여 수입일 + 정산 */}
                            <div className="flex flex-col justify-center px-3 py-2 rounded-xl bg-white dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/70 min-w-0">
                                <div className="flex items-center justify-between gap-1 mb-0.5">
                                    <span className="text-[11px] font-bold text-slate-400">급여 수입일</span>
                                    {onOpenPaydayModal && (
                                        <button
                                            type="button"
                                            onClick={onOpenPaydayModal}
                                            title="이번 달 월급날 현금흐름(저축·대출·소비) 정산 팝업 열기"
                                            className="px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-600 text-blue-600 dark:text-blue-300 hover:text-white font-bold text-[10px] transition-colors cursor-pointer"
                                        >
                                            정산
                                        </button>
                                    )}
                                </div>
                                <select
                                    className="w-full bg-transparent hover:bg-slate-100/80 dark:hover:bg-slate-700/60 text-slate-900 dark:text-white font-black text-base rounded-md px-1 py-0.5 -ml-1 focus:bg-white dark:focus:bg-slate-800 focus:ring-1 focus:ring-blue-500 outline-none transition-colors cursor-pointer"
                                    value={salaryDay}
                                    onChange={(e) => setSalaryDay(Number(e.target.value))}
                                >
                                    {Array.from({ length: 31 }, (_, i) => i + 1).map(d => <option key={d} value={d} className="bg-white dark:bg-slate-800">{d}일</option>)}
                                </select>
                            </div>

                            {/* 물가상승률 (슬라이더 없음, 클릭 인라인 수정) */}
                            <div className="flex flex-col justify-center px-3 py-2 rounded-xl bg-white dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/70 min-w-0">
                                <span className="text-[11px] font-bold text-slate-400 inline-flex items-center gap-0.5 mb-0.5">
                                    물가상승률 <TooltipGuide tip="실질 가치 계산에 반영할 연간 물가 상승률입니다." />
                                </span>
                                {editingField === 'inflation' ? (
                                    <span className="inline-flex items-center gap-0.5">
                                        <input
                                            type="number"
                                            step="0.1"
                                            min="0"
                                            max="30"
                                            autoFocus
                                            className="w-16 px-1.5 py-0.5 text-right text-base font-black bg-white dark:bg-slate-900 border border-indigo-400 rounded-md outline-none text-indigo-600 dark:text-indigo-300 tabular-nums"
                                            value={draftValue}
                                            onChange={(e) => setDraftValue(e.target.value)}
                                            onBlur={commitInlineEdit}
                                            onKeyDown={(e) => {
                                                if (e.key === 'Enter') commitInlineEdit();
                                                if (e.key === 'Escape') setEditingField(null);
                                            }}
                                        />
                                        <span className="text-xs font-bold text-slate-400">%</span>
                                    </span>
                                ) : (
                                    <button
                                        type="button"
                                        onClick={() => startInlineEdit('inflation', inflationRate)}
                                        title="클릭하여 연 물가상승률 수정"
                                        className="text-left text-base font-black text-slate-800 dark:text-slate-100 tabular-nums hover:bg-slate-100/80 dark:hover:bg-slate-700/60 hover:text-indigo-600 dark:hover:text-indigo-400 px-1 py-0.5 -ml-1 rounded-md transition-colors cursor-pointer"
                                    >
                                        연 {inflationRate}%
                                    </button>
                                )}
                            </div>
                        </div>

                        {/* 우측: 기존 위치 유지 — 시뮬레이션 슬라이더 + 빠른 데이터 도구 */}
                        <div className="flex flex-wrap items-center gap-2.5 shrink-0 xl:justify-end">
                            <div className="flex items-center gap-2 bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 rounded-xl px-2.5 py-2">
                                <div className="flex bg-slate-100 dark:bg-slate-900 p-0.5 rounded-lg text-[10px] font-black shrink-0">
                                    <button
                                        type="button"
                                        onClick={() => setGoalMode('months')}
                                        className={`px-2 py-0.5 rounded-md transition-all cursor-pointer ${goalMode === 'months' ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-2xs' : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'}`}
                                    >
                                        기간
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setGoalMode('amount')}
                                        className={`px-2 py-0.5 rounded-md transition-all cursor-pointer ${goalMode === 'amount' ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-2xs' : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'}`}
                                    >
                                        금액
                                    </button>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setIsPlaying(!isPlaying)}
                                    className={`p-1 rounded-md transition-all flex items-center justify-center shrink-0 cursor-pointer ${
                                        isPlaying
                                            ? 'bg-rose-500 hover:bg-rose-600 text-white animate-pulse'
                                            : 'bg-indigo-600 hover:bg-indigo-700 text-white'
                                    }`}
                                    title={isPlaying ? '시뮬레이션 일시 정지' : '1~120개월 자산 추이 타임랩스 재생'}
                                >
                                    {isPlaying ? (
                                        <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 24 24"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>
                                    ) : (
                                        <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
                                    )}
                                </button>

                                {goalMode === 'months' ? (
                                    <>
                                        <input
                                            type="range"
                                            min="1"
                                            max="120"
                                            className="w-28 sm:w-40 accent-indigo-600 h-1.5 rounded-lg appearance-none cursor-pointer bg-slate-200 dark:bg-slate-700"
                                            value={projectionMonths}
                                            onChange={(e) => { setProjectionMonths(Number(e.target.value)); setIsPlaying(false); }}
                                        />
                                        <span className="font-black text-indigo-600 dark:text-indigo-400 text-xs tabular-nums shrink-0 min-w-[78px] text-right">
                                            {projectionMonths}개월 <span className="text-[10px] font-bold text-slate-400">({formatPercent(projectionMonths / 12)}년)</span>
                                        </span>
                                    </>
                                ) : (
                                    <>
                                        <input
                                            type="range"
                                            min="1000"
                                            max="500000"
                                            step="1000"
                                            className="w-28 sm:w-40 accent-indigo-600 h-1.5 rounded-lg appearance-none cursor-pointer bg-slate-200 dark:bg-slate-700"
                                            value={targetAmount}
                                            onChange={(e) => setTargetAmount(Number(e.target.value))}
                                        />
                                        <div className="shrink-0 min-w-[82px] text-right">
                                            {editingField === 'target' ? (
                                                <span className="inline-flex items-center gap-0.5">
                                                    <input
                                                        type="number"
                                                        autoFocus
                                                        className="w-18 px-1.5 py-0.5 text-right text-xs font-black bg-white dark:bg-slate-800 border border-indigo-400 rounded outline-none text-indigo-600 dark:text-indigo-300 tabular-nums"
                                                        value={draftValue}
                                                        onChange={(e) => setDraftValue(e.target.value)}
                                                        onBlur={commitInlineEdit}
                                                        onKeyDown={(e) => {
                                                            if (e.key === 'Enter') commitInlineEdit();
                                                            if (e.key === 'Escape') setEditingField(null);
                                                        }}
                                                    />
                                                    <span className="text-[10px] font-bold text-slate-400">만</span>
                                                </span>
                                            ) : (
                                                <button
                                                    type="button"
                                                    onClick={() => startInlineEdit('target', targetAmount)}
                                                    title="클릭하여 목표 순자산 직접 입력"
                                                    className="font-black text-indigo-600 dark:text-indigo-400 text-xs tabular-nums hover:bg-indigo-50 dark:hover:bg-indigo-950/50 px-1.5 py-0.5 rounded transition-colors cursor-pointer"
                                                >
                                                    {formatNumber(targetAmount, displayMode)}만
                                                </button>
                                            )}
                                        </div>
                                    </>
                                )}
                            </div>

                            <div className="flex items-center gap-1.5">
                                <button
                                    type="button"
                                    onClick={onOpenDataManage}
                                    title="데이터 내보내기 / 불러오기"
                                    className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200/90 dark:border-slate-700 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 hover:border-emerald-200 text-[11px] font-bold transition-all cursor-pointer"
                                >
                                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M8 4H6a2 2 0 00-2 2v12a2 2 0 002 2h12a2 2 0 002-2V8a2 2 0 00-2-2h-2m-4-2v8m0 0l-3-3m3 3l3-3" /></svg>
                                    백업/복구
                                </button>
                                <button
                                    type="button"
                                    onClick={saveCurrentAsset}
                                    title="현재 자산을 히스토리에 저장"
                                    className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200/90 dark:border-slate-700 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 hover:border-indigo-200 text-[11px] font-bold transition-all cursor-pointer"
                                >
                                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" /></svg>
                                    히스토리
                                </button>
                                <button
                                    type="button"
                                    onClick={saveScenario}
                                    title="현재 계획을 시나리오로 저장"
                                    className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200/90 dark:border-slate-700 text-purple-600 dark:text-purple-400 hover:bg-purple-50 dark:hover:bg-purple-950/40 hover:border-purple-200 text-[11px] font-bold transition-all cursor-pointer"
                                >
                                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" /></svg>
                                    시나리오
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
