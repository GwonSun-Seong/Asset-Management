import React, { useState, useMemo } from 'react';

const ASSET_SECTORS = [
    { key: 'deposit', label: '입출금', color: '#3b82f6' },
    { key: 'savings', label: '저축', color: '#10b981' },
    { key: 'investment', label: '투자', color: '#f97316' },
    { key: 'pension', label: '연금', color: '#a855f7' },
    { key: 'realestate', label: '부동산', color: '#f59e0b' },
    { key: 'car', label: '자동차', color: '#06b6d4' },
    { key: 'misc', label: '기타', color: '#6366f1' }
];

function extractSectorTotals(item) {
    if (!item) return null;
    const totals = {};
    let hasData = false;

    if (Array.isArray(item.accounts) && item.accounts.length > 0) {
        item.accounts.forEach(acc => {
            const sec = acc.sec || acc.sector;
            const amt = Number(acc.amount) || 0;
            if (sec && sec !== 'loan' && amt > 0) {
                totals[sec] = (totals[sec] || 0) + amt;
                hasData = true;
            }
        });
    } else if (item.snapshot?.assets && typeof item.snapshot.assets === 'object') {
        Object.keys(item.snapshot.assets).forEach(sec => {
            if (sec === 'loan') return;
            const list = item.snapshot.assets[sec] || [];
            list.forEach(acc => {
                const amt = Number(acc.amount) || 0;
                if (amt > 0) {
                    totals[sec] = (totals[sec] || 0) + amt;
                    hasData = true;
                }
            });
        });
    }

    return hasData ? totals : null;
}

export default function HistoryAnalyticsExtras({
    assetHistory = [],
    historyPeriod = 'all',
    historyViewMode = 'net',
    appData = null,
    displayMode = 'won',
    formatNumber = (n) => Math.round(n).toLocaleString()
}) {
    const [activeView, setActiveView] = useState('mdd'); // null | 'sector' | 'mdd' | 'monthly'
    const [sectorScaleMode, setSectorScaleMode] = useState('amount'); // 'amount' | 'percent'
    const [monthlyScaleMode, setMonthlyScaleMode] = useState('amount'); // 'amount' | 'percent'
    const [hoverIdx, setHoverIdx] = useState(null);

    // 기간 필터링된 정렬 히스토리
    const filteredHistory = useMemo(() => {
        if (!Array.isArray(assetHistory) || assetHistory.length === 0) return [];
        const sorted = [...assetHistory]
            .filter(item => item && item.date)
            .sort((a, b) => new Date(a.date) - new Date(b.date));

        if (historyPeriod === 'all' || sorted.length === 0) return sorted;
        const latestDate = new Date(sorted[sorted.length - 1].date);
        const cutoff = new Date(latestDate);
        if (historyPeriod === '1y') cutoff.setFullYear(cutoff.getFullYear() - 1);
        else if (historyPeriod === '3y') cutoff.setFullYear(cutoff.getFullYear() - 3);
        const res = sorted.filter(item => new Date(item.date) >= cutoff);
        return res.length >= 2 ? res : sorted;
    }, [assetHistory, historyPeriod]);

    // 1. 섹터별 누적 영역 데이터
    const sectorSeries = useMemo(() => {
        const points = [];
        filteredHistory.forEach(item => {
            const totals = extractSectorTotals(item);
            if (!totals) return;
            const sum = ASSET_SECTORS.reduce((s, sec) => s + (totals[sec.key] || 0), 0);
            if (sum > 0) {
                points.push({ date: item.date, totals, sum });
            }
        });

        // 최신 실시간 appData가 마지막 스냅샷 이후이거나 보강 필요 시 반영
        if (appData?.assets) {
            const liveTotals = {};
            let liveSum = 0;
            ASSET_SECTORS.forEach(sec => {
                const amt = (appData.assets[sec.key] || []).reduce((s, a) => s + Math.max(0, Number(a.amount) || 0), 0);
                if (amt > 0) {
                    liveTotals[sec.key] = amt;
                    liveSum += amt;
                }
            });
            if (liveSum > 0) {
                const todayStr = new Date().toISOString().slice(0, 10);
                const last = points[points.length - 1];
                if (!last || last.date < todayStr) {
                    points.push({ date: todayStr, totals: liveTotals, sum: liveSum, isLive: true });
                }
            }
        }

        const activeSectors = ASSET_SECTORS.filter(sec => points.some(p => (p.totals[sec.key] || 0) > 0));
        const maxSum = Math.max(...points.map(p => p.sum), 1);
        return { points, activeSectors, maxSum };
    }, [filteredHistory, appData?.assets]);

    // 2. MDD (역대 낙폭 · Underwater) 데이터
    const mddData = useMemo(() => {
        if (filteredHistory.length < 2) return null;
        const valKey = historyViewMode === 'gross' ? 'grossWorth' : 'netWorth';

        let runningPeak = -Infinity;
        let peakDate = filteredHistory[0].date;
        let maxDrawdownPct = 0;
        let maxDrawdownAmt = 0;
        let mddDate = filteredHistory[0].date;
        let longestRecoveryDays = 0;
        let inDrawdownStart = null;

        const points = filteredHistory.map(item => {
            const val = Number(item[valKey] ?? item.netWorth) || 0;
            if (val >= runningPeak) {
                if (inDrawdownStart) {
                    const days = Math.round((new Date(item.date) - new Date(inDrawdownStart)) / 86400000);
                    if (days > longestRecoveryDays) longestRecoveryDays = days;
                    inDrawdownStart = null;
                }
                runningPeak = val;
                peakDate = item.date;
            } else if (!inDrawdownStart && runningPeak > 0) {
                inDrawdownStart = peakDate;
            }

            const ddAmt = runningPeak > 0 ? val - runningPeak : 0;
            const ddPct = runningPeak > 0 ? ((val - runningPeak) / runningPeak) * 100 : 0;

            if (ddPct < maxDrawdownPct) {
                maxDrawdownPct = ddPct;
                maxDrawdownAmt = ddAmt;
                mddDate = item.date;
            }

            return { date: item.date, val, peak: runningPeak, ddAmt, ddPct };
        });

        // 현재까지 미회복 상태라면 진행 중인 회복 일수 반영
        let ongoingRecoveryDays = 0;
        if (inDrawdownStart) {
            const lastDate = filteredHistory[filteredHistory.length - 1].date;
            ongoingRecoveryDays = Math.max(0, Math.round((new Date(lastDate) - new Date(inDrawdownStart)) / 86400000));
            if (ongoingRecoveryDays > longestRecoveryDays) longestRecoveryDays = ongoingRecoveryDays;
        }

        const currentPoint = points[points.length - 1];
        const minScalePct = Math.min(-5, Math.floor(maxDrawdownPct * 1.15));

        return {
            points,
            maxDrawdownPct,
            maxDrawdownAmt,
            mddDate,
            longestRecoveryDays,
            ongoingRecoveryDays,
            currentDdPct: currentPoint?.ddPct || 0,
            currentDdAmt: currentPoint?.ddAmt || 0,
            minScalePct
        };
    }, [filteredHistory, historyViewMode]);

    // 3. 월별 순증감 매트릭스 (연도 × 1~12월)
    const monthlyMatrix = useMemo(() => {
        if (!Array.isArray(assetHistory) || assetHistory.length < 2) return null;
        const valKey = historyViewMode === 'gross' ? 'grossWorth' : 'netWorth';
        const sorted = [...assetHistory]
            .filter(item => item && item.date)
            .sort((a, b) => new Date(a.date) - new Date(b.date));

        // 각 월(YYYY-MM)의 마지막 기록 추출
        const monthEndMap = new Map();
        sorted.forEach(item => {
            const ym = String(item.date).slice(0, 7);
            const val = Number(item[valKey] ?? item.netWorth) || 0;
            monthEndMap.set(ym, { ym, date: item.date, val });
        });

        const monthEntries = Array.from(monthEndMap.values()).sort((a, b) => a.ym.localeCompare(b.ym));
        if (monthEntries.length < 2) return null;

        const yearRowsMap = new Map();
        let bestMonth = null;
        let worstMonth = null;
        let diffSum = 0;
        let diffCount = 0;
        let maxAbsDiff = 1;

        for (let i = 1; i < monthEntries.length; i++) {
            const prev = monthEntries[i - 1];
            const cur = monthEntries[i];
            const diff = cur.val - prev.val;
            const pct = prev.val > 0 ? (diff / prev.val) * 100 : 0;
            const year = cur.ym.slice(0, 4);
            const monthIdx = Number(cur.ym.slice(5, 7)) - 1;

            if (!yearRowsMap.has(year)) {
                yearRowsMap.set(year, { year, months: Array(12).fill(null), yearTotal: 0 });
            }
            const row = yearRowsMap.get(year);
            row.months[monthIdx] = { ym: cur.ym, diff, pct, val: cur.val };
            row.yearTotal += diff;

            diffSum += diff;
            diffCount++;
            if (Math.abs(diff) > maxAbsDiff) maxAbsDiff = Math.abs(diff);
            if (!bestMonth || diff > bestMonth.diff) bestMonth = { ym: cur.ym, diff, pct };
            if (!worstMonth || diff < worstMonth.diff) worstMonth = { ym: cur.ym, diff, pct };
        }

        const rows = Array.from(yearRowsMap.values()).sort((a, b) => b.year.localeCompare(a.year));

        // 아웃라이어 1달 때문에 나머지 달이 전부 흐려지지 않도록 P85(상위 15%) 기준 상대 스케일 산출
        const absDiffs = [];
        const absPcts = [];
        rows.forEach(r => r.months.forEach(c => {
            if (!c) return;
            absDiffs.push(Math.abs(c.diff));
            absPcts.push(Math.abs(c.pct));
        }));
        absDiffs.sort((a, b) => a - b);
        absPcts.sort((a, b) => a - b);
        const pickP85 = (arr) => {
            if (!arr.length) return 1;
            const idx = Math.min(arr.length - 1, Math.floor(arr.length * 0.85));
            return Math.max(arr[idx] || arr[arr.length - 1] || 1, 0.01);
        };

        return {
            rows,
            bestMonth,
            worstMonth,
            avgMonthlyDiff: diffCount > 0 ? diffSum / diffCount : 0,
            maxAbsDiff,
            p85AbsDiff: pickP85(absDiffs),
            p85AbsPct: pickP85(absPcts)
        };
    }, [assetHistory, historyViewMode]);

    if (!Array.isArray(assetHistory) || assetHistory.length < 2) return null;

    const tabs = [
        { id: 'mdd', label: '역대 낙폭 (MDD)' },
        { id: 'monthly', label: '월별 순증감' }
    ];

    return (
        <div className="mt-4 mx-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900/70 overflow-hidden">
            {/* 상단 심층 분석 탭 바 */}
            <div className="px-4 py-2.5 bg-slate-50/80 dark:bg-slate-800/40 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1 flex-wrap">
                    {tabs.map(t => {
                        const isActive = activeView === t.id;
                        return (
                            <button
                                key={t.id}
                                type="button"
                                onClick={() => {
                                    setHoverIdx(null);
                                    setActiveView(isActive ? null : t.id);
                                }}
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                                    isActive
                                        ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                                        : 'text-slate-500 dark:text-slate-400 hover:bg-slate-200/60 dark:hover:bg-slate-800 hover:text-slate-800 dark:hover:text-slate-200'
                                }`}
                            >
                                {t.label}
                            </button>
                        );
                    })}
                </div>
                {activeView && (
                    <button
                        type="button"
                        onClick={() => setActiveView(null)}
                        className="text-[11px] font-bold text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                    >
                        접기
                    </button>
                )}
            </div>

            {/* 1. 역대 낙폭 (MDD · Underwater) 뷰 */}
            {activeView === 'mdd' && mddData && (
                <div className="p-4 space-y-3.5">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <div className="px-3.5 py-2.5 rounded-xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800">
                            <div className="text-[10px] font-bold text-slate-400">역대 최대 낙폭 (MDD)</div>
                            <div className="text-sm sm:text-base font-mono font-black text-rose-500 dark:text-rose-400 tabular-nums mt-0.5">
                                {mddData.maxDrawdownPct.toFixed(2)}%
                                <span className="text-[11px] font-semibold text-slate-400 ml-1.5">
                                    ({formatNumber(mddData.maxDrawdownAmt, displayMode)}만)
                                </span>
                            </div>
                            <div className="text-[10px] font-mono text-slate-400 mt-0.5">{mddData.mddDate}</div>
                        </div>

                        <div className="px-3.5 py-2.5 rounded-xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800">
                            <div className="text-[10px] font-bold text-slate-400">최장 전고점 회복 기간</div>
                            <div className="text-sm sm:text-base font-mono font-black text-slate-900 dark:text-white tabular-nums mt-0.5">
                                {mddData.longestRecoveryDays > 0 ? `${mddData.longestRecoveryDays}일` : '낙폭 없음'}
                            </div>
                            <div className="text-[10px] text-slate-400 mt-0.5">
                                {mddData.ongoingRecoveryDays > 0 ? `현재 회복 ${mddData.ongoingRecoveryDays}일째 진행` : '전고점 회복 완료'}
                            </div>
                        </div>

                        <div className="px-3.5 py-2.5 rounded-xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800">
                            <div className="text-[10px] font-bold text-slate-400">현재 고점 대비</div>
                            <div className={`text-sm sm:text-base font-mono font-black tabular-nums mt-0.5 ${
                                mddData.currentDdPct >= -0.05 ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'
                            }`}>
                                {mddData.currentDdPct >= -0.05 ? '0.00% (신고가)' : `${mddData.currentDdPct.toFixed(2)}%`}
                            </div>
                            <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                                {mddData.currentDdAmt < 0 ? `고점 대비 ${formatNumber(mddData.currentDdAmt, displayMode)}만` : '역대 최고 구간'}
                            </div>
                        </div>
                    </div>

                    {/* Underwater SVG 차트 (100% 풀폭 + 커서 추적 플로팅 툴팁 + X축 날짜) */}
                    <div className="relative rounded-xl bg-slate-50/50 dark:bg-slate-950/40 border border-slate-200/60 dark:border-slate-800 p-3 sm:p-4">
                        {(() => {
                            const pts = mddData.points;
                            const w = 1000;
                            const h = 120;
                            const minP = mddData.minScalePct;
                            const toX = (i) => (i / Math.max(1, pts.length - 1)) * w;
                            const toY = (pct) => Math.min(h - 4, Math.max(4, (pct / minP) * (h - 12) + 4));

                            const linePath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(i).toFixed(1)} ${toY(p.ddPct).toFixed(1)}`).join(' ');
                            const areaPath = `M 0 4 ${pts.map((p, i) => `L ${toX(i).toFixed(1)} ${toY(p.ddPct).toFixed(1)}`).join(' ')} L ${w} 4 Z`;
                            const activePt = hoverIdx !== null && pts[hoverIdx] ? pts[hoverIdx] : null;
                            const hoverLeftPct = hoverIdx !== null ? (hoverIdx / Math.max(1, pts.length - 1)) * 100 : 0;
                            const hoverTopPct = activePt ? (toY(activePt.ddPct) / h) * 100 : 0;
                            const xTickIndices = [0, 0.25, 0.5, 0.75, 1].map(r => Math.round(r * (pts.length - 1)));

                            return (
                                <div className="space-y-2">
                                    <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 tabular-nums">
                                        <span>0% (전고점 기준선)</span>
                                        <span>최저 {mddData.maxDrawdownPct.toFixed(1)}%</span>
                                    </div>
                                    <div
                                        className="relative w-full h-[120px] cursor-crosshair select-none"
                                        onMouseLeave={() => setHoverIdx(null)}
                                        onMouseMove={(e) => {
                                            const rect = e.currentTarget.getBoundingClientRect();
                                            const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                                            setHoverIdx(Math.round(ratio * (pts.length - 1)));
                                        }}
                                    >
                                        <svg
                                            viewBox={`0 0 ${w} ${h}`}
                                            preserveAspectRatio="none"
                                            className="w-full h-full block"
                                        >
                                            <defs>
                                                <linearGradient id="mddUnderwaterGrad" x1="0" y1="0" x2="0" y2="1">
                                                    <stop offset="0%" stopColor="#f43f5e" stopOpacity="0.12" />
                                                    <stop offset="100%" stopColor="#f43f5e" stopOpacity="0.45" />
                                                </linearGradient>
                                            </defs>
                                            <line x1={0} y1={4} x2={w} y2={4} stroke="currentColor" className="text-slate-300 dark:text-slate-700" strokeDasharray="4 4" strokeWidth={1} vectorEffect="non-scaling-stroke" />
                                            <path d={areaPath} fill="url(#mddUnderwaterGrad)" />
                                            <path d={linePath} fill="none" stroke="#f43f5e" strokeWidth={1.8} vectorEffect="non-scaling-stroke" />
                                        </svg>

                                        {/* HTML 기반 수직 크로스헤어 + 원형 포인트 + 커서 추적 플로팅 툴팁 */}
                                        {hoverIdx !== null && activePt && (
                                            <>
                                                <div
                                                    className="pointer-events-none absolute top-0 bottom-0 border-l border-dashed border-slate-400/80 dark:border-slate-500"
                                                    style={{ left: `${hoverLeftPct}%` }}
                                                />
                                                <div
                                                    className="pointer-events-none absolute w-2.5 h-2.5 -ml-[5px] -mt-[5px] rounded-full bg-rose-500 ring-2 ring-white dark:ring-slate-900 shadow-xs"
                                                    style={{ left: `${hoverLeftPct}%`, top: `${hoverTopPct}%` }}
                                                />
                                                <div
                                                    className="pointer-events-none absolute -top-2 z-20 px-2.5 py-1.5 rounded-lg bg-slate-900/95 text-white text-[11px] font-mono shadow-lg border border-slate-700/80 whitespace-nowrap tabular-nums"
                                                    style={{
                                                        left: `${hoverLeftPct}%`,
                                                        transform: hoverLeftPct > 78 ? 'translate(-100%, -100%)' : hoverLeftPct < 22 ? 'translate(0%, -100%)' : 'translate(-50%, -100%)'
                                                    }}
                                                >
                                                    <div className="text-[10px] text-slate-400">{activePt.date}</div>
                                                    <div className="font-black text-rose-400">
                                                        {activePt.ddPct.toFixed(2)}%{' '}
                                                        <span className="text-slate-300 font-semibold">({formatNumber(activePt.ddAmt, displayMode)}만)</span>
                                                    </div>
                                                </div>
                                            </>
                                        )}
                                    </div>
                                    {/* X축 날짜 눈금 */}
                                    <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 tabular-nums pt-1 border-t border-slate-200/60 dark:border-slate-800">
                                        {xTickIndices.map((ti, idx) => (
                                            <span key={idx}>{pts[ti]?.date?.slice(2) || ''}</span>
                                        ))}
                                    </div>
                                </div>
                            );
                        })()}
                    </div>
                </div>
            )}

            {/* 2. 월별 순증감 히트맵 매트릭스 뷰 */}
            {activeView === 'monthly' && (
                <div className="p-4 space-y-3.5">
                    {monthlyMatrix ? (
                        <>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                                <div className="px-3.5 py-2.5 rounded-xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800">
                                    <div className="text-[10px] font-bold text-slate-400">월평균 순증감</div>
                                    <div className={`text-sm sm:text-base font-mono font-black tabular-nums mt-0.5 ${
                                        monthlyMatrix.avgMonthlyDiff >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'
                                    }`}>
                                        {monthlyMatrix.avgMonthlyDiff >= 0 ? '+' : ''}{formatNumber(monthlyMatrix.avgMonthlyDiff, displayMode)}만
                                    </div>
                                </div>
                                {monthlyMatrix.bestMonth && (
                                    <div className="px-3.5 py-2.5 rounded-xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800">
                                        <div className="text-[10px] font-bold text-slate-400">최고의 달 ({monthlyMatrix.bestMonth.ym})</div>
                                        <div className="text-sm sm:text-base font-mono font-black text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5">
                                            +{formatNumber(monthlyMatrix.bestMonth.diff, displayMode)}만
                                            <span className="text-[11px] font-semibold text-slate-400 ml-1">({monthlyMatrix.bestMonth.pct >= 0 ? '+' : ''}{monthlyMatrix.bestMonth.pct.toFixed(1)}%)</span>
                                        </div>
                                    </div>
                                )}
                                {monthlyMatrix.worstMonth && (
                                    <div className="px-3.5 py-2.5 rounded-xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800">
                                        <div className="text-[10px] font-bold text-slate-400">가장 아쉬운 달 ({monthlyMatrix.worstMonth.ym})</div>
                                        <div className={`text-sm sm:text-base font-mono font-black tabular-nums mt-0.5 ${
                                            monthlyMatrix.worstMonth.diff >= 0 ? 'text-slate-700 dark:text-slate-200' : 'text-rose-500 dark:text-rose-400'
                                        }`}>
                                            {monthlyMatrix.worstMonth.diff >= 0 ? '+' : ''}{formatNumber(monthlyMatrix.worstMonth.diff, displayMode)}만
                                            <span className="text-[11px] font-semibold text-slate-400 ml-1">({monthlyMatrix.worstMonth.pct >= 0 ? '+' : ''}{monthlyMatrix.worstMonth.pct.toFixed(1)}%)</span>
                                        </div>
                                    </div>
                                )}
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
                                <span className="text-slate-400">
                                    월별 상대 크기에 따라 색상 강도가 자동 조절됩니다 (차이 적음 = 연함 / 변동 큼 = 진함)
                                </span>
                                <div className="flex items-center gap-2">
                                    <div className="flex bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg">
                                        <button
                                            type="button"
                                            onClick={() => setMonthlyScaleMode('amount')}
                                            className={`px-2 py-0.5 rounded font-bold cursor-pointer ${
                                                monthlyScaleMode === 'amount'
                                                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs'
                                                    : 'text-slate-500'
                                            }`}
                                        >
                                            금액 강도
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setMonthlyScaleMode('percent')}
                                            className={`px-2 py-0.5 rounded font-bold cursor-pointer ${
                                                monthlyScaleMode === 'percent'
                                                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs'
                                                    : 'text-slate-500'
                                            }`}
                                        >
                                            증감률(%) 강도
                                        </button>
                                    </div>
                                </div>
                            </div>

                            <div className="overflow-x-auto custom-scrollbar">
                                <table className="w-full min-w-[680px] border-collapse text-center font-mono tabular-nums">
                                    <thead>
                                        <tr className="text-[10px] font-bold text-slate-400 border-b border-slate-200 dark:border-slate-800">
                                            <th className="py-2 px-2 text-left w-14">연도</th>
                                            {Array.from({ length: 12 }).map((_, m) => (
                                                <th key={m} className="py-2 px-1">{m + 1}월</th>
                                            ))}
                                            <th className="py-2 px-2 text-right w-24">연간 합계</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-[11px]">
                                        {monthlyMatrix.rows.map(row => (
                                            <tr key={row.year}>
                                                <td className="py-2 px-2 text-left font-black text-slate-700 dark:text-slate-200">{row.year}</td>
                                                {row.months.map((cell, mIdx) => {
                                                    if (!cell) {
                                                        return <td key={mIdx} className="py-1.5 px-1 text-slate-300 dark:text-slate-700">—</td>;
                                                    }
                                                    const rawVal = monthlyScaleMode === 'percent' ? Math.abs(cell.pct) : Math.abs(cell.diff);
                                                    const refScale = monthlyScaleMode === 'percent' ? monthlyMatrix.p85AbsPct : monthlyMatrix.p85AbsDiff;
                                                    const norm = Math.min(1, rawVal / Math.max(0.01, refScale));
                                                    const isPos = cell.diff >= 0;

                                                    // 5단계 히트맵 강도 (거의 변동 없음 = 매우 연함 ~ 상위 큰 변동 = 진한 솔리드 + 흰 글씨)
                                                    let bgStyle, mainTextClass, subTextClass;
                                                    if (norm < 0.12) {
                                                        bgStyle = isPos ? 'rgba(16, 185, 129, 0.05)' : 'rgba(244, 63, 94, 0.05)';
                                                        mainTextClass = 'text-slate-500 dark:text-slate-400';
                                                        subTextClass = 'text-slate-400 dark:text-slate-500';
                                                    } else if (norm < 0.35) {
                                                        bgStyle = isPos ? 'rgba(16, 185, 129, 0.14)' : 'rgba(244, 63, 94, 0.14)';
                                                        mainTextClass = isPos ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300';
                                                        subTextClass = isPos ? 'text-emerald-600/80 dark:text-emerald-400/80' : 'text-rose-600/80 dark:text-rose-400/80';
                                                    } else if (norm < 0.65) {
                                                        bgStyle = isPos ? 'rgba(16, 185, 129, 0.32)' : 'rgba(244, 63, 94, 0.30)';
                                                        mainTextClass = isPos ? 'text-emerald-900 dark:text-emerald-100' : 'text-rose-900 dark:text-rose-100';
                                                        subTextClass = isPos ? 'text-emerald-800/90 dark:text-emerald-200/90' : 'text-rose-800/90 dark:text-rose-200/90';
                                                    } else if (norm < 0.90) {
                                                        bgStyle = isPos ? '#10b981' : '#f43f5e';
                                                        mainTextClass = 'text-white';
                                                        subTextClass = 'text-white/85';
                                                    } else {
                                                        bgStyle = isPos ? '#047857' : '#be123c';
                                                        mainTextClass = 'text-white';
                                                        subTextClass = 'text-white/90';
                                                    }

                                                    return (
                                                        <td key={mIdx} className="p-1">
                                                            <div
                                                                style={{ backgroundColor: bgStyle }}
                                                                className="rounded-md py-1 px-1 flex flex-col items-center justify-center transition-colors"
                                                                title={`${cell.ym}: ${isPos ? '+' : ''}${formatNumber(cell.diff, displayMode)}만원 (${isPos ? '+' : ''}${cell.pct.toFixed(1)}%)`}
                                                            >
                                                                <span className={`text-[10px] font-bold leading-tight ${mainTextClass}`}>
                                                                    {displayMode === 'percent'
                                                                        ? `${isPos ? '+' : ''}${cell.pct.toFixed(1)}%`
                                                                        : `${isPos ? '+' : ''}${Math.round(cell.diff).toLocaleString()}`}
                                                                </span>
                                                                {displayMode !== 'percent' && (
                                                                    <span className={`text-[9px] leading-tight ${subTextClass}`}>
                                                                        {isPos ? '+' : ''}{cell.pct.toFixed(1)}%
                                                                    </span>
                                                                )}
                                                            </div>
                                                        </td>
                                                    );
                                                })}
                                                <td className={`py-2 px-2 text-right font-black ${
                                                    row.yearTotal >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500 dark:text-rose-400'
                                                }`}>
                                                    {row.yearTotal >= 0 ? '+' : ''}{formatNumber(row.yearTotal, displayMode)}만
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </>
                    ) : (
                        <div className="py-6 text-center text-xs text-slate-400">
                            월별 순증감을 비교하려면 최소 2개월 이상의 히스토리 기록이 필요합니다.
                        </div>
                    )}
                </div>
            )}

            {/* 3. 섹터별 누적 영역 차트 (Stacked Area) 뷰 */}
            {activeView === 'sector' && (
                <div className="p-4 space-y-3">
                    {sectorSeries.points.length >= 2 ? (
                        <>
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2.5 flex-wrap text-[11px]">
                                    {sectorSeries.activeSectors.map(sec => (
                                        <span key={sec.key} className="flex items-center gap-1 font-bold text-slate-600 dark:text-slate-300">
                                            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: sec.color }} />
                                            {sec.label}
                                        </span>
                                    ))}
                                </div>
                                <div className="flex bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg text-[10px]">
                                    <button
                                        type="button"
                                        onClick={() => setSectorScaleMode('amount')}
                                        className={`px-2 py-0.5 rounded font-bold cursor-pointer ${
                                            sectorScaleMode === 'amount'
                                                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs'
                                                : 'text-slate-500'
                                        }`}
                                    >
                                        금액 추이
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setSectorScaleMode('percent')}
                                        className={`px-2 py-0.5 rounded font-bold cursor-pointer ${
                                            sectorScaleMode === 'percent'
                                                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs'
                                                : 'text-slate-500'
                                        }`}
                                    >
                                        100% 비중
                                    </button>
                                </div>
                            </div>

                            <div className="relative rounded-xl bg-slate-50/50 dark:bg-slate-950/40 border border-slate-200/60 dark:border-slate-800 p-3 sm:p-4">
                                {(() => {
                                    const { points, activeSectors, maxSum } = sectorSeries;
                                    const w = 1000;
                                    const h = 160;
                                    const toX = (i) => (i / Math.max(1, points.length - 1)) * w;
                                    const toY = (val, sum) => {
                                        const ratio = sectorScaleMode === 'percent' ? (sum > 0 ? val / sum : 0) : (val / maxSum);
                                        return h - Math.max(0, Math.min(1, ratio)) * (h - 8) - 4;
                                    };

                                    const cumulative = points.map(p => {
                                        let acc = 0;
                                        const bands = {};
                                        activeSectors.forEach(sec => {
                                            const v = p.totals[sec.key] || 0;
                                            bands[sec.key] = { y0: acc, y1: acc + v, v };
                                            acc += v;
                                        });
                                        return bands;
                                    });

                                    const activePt = hoverIdx !== null && points[hoverIdx] ? points[hoverIdx] : null;
                                    const hoverLeftPct = hoverIdx !== null ? (hoverIdx / Math.max(1, points.length - 1)) * 100 : 0;
                                    const xTickIndices = [0, 0.25, 0.5, 0.75, 1].map(r => Math.round(r * (points.length - 1)));

                                    return (
                                        <div className="space-y-2">
                                            <div
                                                className="relative w-full h-[160px] cursor-crosshair select-none"
                                                onMouseLeave={() => setHoverIdx(null)}
                                                onMouseMove={(e) => {
                                                    const rect = e.currentTarget.getBoundingClientRect();
                                                    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                                                    setHoverIdx(Math.round(ratio * (points.length - 1)));
                                                }}
                                            >
                                                <svg
                                                    viewBox={`0 0 ${w} ${h}`}
                                                    preserveAspectRatio="none"
                                                    className="w-full h-full block"
                                                >
                                                    {activeSectors.map(sec => {
                                                        const topEdge = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(i).toFixed(1)} ${toY(cumulative[i][sec.key].y1, p.sum).toFixed(1)}`).join(' ');
                                                        const bottomEdge = [...points].reverse().map((p, revIdx) => {
                                                            const i = points.length - 1 - revIdx;
                                                            return `L ${toX(i).toFixed(1)} ${toY(cumulative[i][sec.key].y0, p.sum).toFixed(1)}`;
                                                        }).join(' ');
                                                        return (
                                                            <path
                                                                key={sec.key}
                                                                d={`${topEdge} ${bottomEdge} Z`}
                                                                fill={sec.color}
                                                                fillOpacity={0.8}
                                                                stroke={sec.color}
                                                                strokeWidth={0.8}
                                                                vectorEffect="non-scaling-stroke"
                                                            />
                                                        );
                                                    })}
                                                </svg>

                                                {hoverIdx !== null && activePt && (
                                                    <>
                                                        <div
                                                            className="pointer-events-none absolute top-0 bottom-0 border-l border-dashed border-slate-900/70 dark:border-white/80"
                                                            style={{ left: `${hoverLeftPct}%` }}
                                                        />
                                                        <div
                                                            className="pointer-events-none absolute -top-2 z-20 px-3 py-2 rounded-lg bg-slate-900/95 text-white text-[10px] font-mono shadow-xl border border-slate-700/80 whitespace-nowrap tabular-nums space-y-1"
                                                            style={{
                                                                left: `${hoverLeftPct}%`,
                                                                transform: hoverLeftPct > 72 ? 'translate(-100%, -100%)' : hoverLeftPct < 28 ? 'translate(0%, -100%)' : 'translate(-50%, -100%)'
                                                            }}
                                                        >
                                                            <div className="font-bold text-slate-200 border-b border-slate-800 pb-1">
                                                                {activePt.date}{activePt.isLive ? ' (현재)' : ''} · 총 {formatNumber(activePt.sum, displayMode)}만
                                                            </div>
                                                            <div className="grid grid-cols-2 gap-x-3 gap-y-0.5">
                                                                {activeSectors.map(sec => {
                                                                    const v = activePt.totals[sec.key] || 0;
                                                                    if (v <= 0) return null;
                                                                    const pct = activePt.sum > 0 ? ((v / activePt.sum) * 100).toFixed(1) : '0.0';
                                                                    return (
                                                                        <span key={sec.key} className="flex items-center gap-1">
                                                                            <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: sec.color }} />
                                                                            <span className="text-slate-300">{sec.label}</span>
                                                                            <span className="font-bold text-white ml-auto">{pct}%</span>
                                                                        </span>
                                                                    );
                                                                })}
                                                            </div>
                                                        </div>
                                                    </>
                                                )}
                                            </div>
                                            <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 tabular-nums pt-1 border-t border-slate-200/60 dark:border-slate-800">
                                                {xTickIndices.map((ti, idx) => (
                                                    <span key={idx}>{points[ti]?.date?.slice(2) || ''}</span>
                                                ))}
                                            </div>
                                        </div>
                                    );
                                })()}
                            </div>
                        </>
                    ) : (
                        <div className="py-6 text-center text-xs text-slate-400">
                            섹터 상세가 포함된 스냅샷이 2개 이상 쌓이면 섹터별 비중 추이가 자동으로 표시됩니다.
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
