import React, { useState, useMemo } from 'react';

// Squarified Treemap layout (0~100% normalized coordinates)
function computeTreemap(items, x = 0, y = 0, w = 100, h = 100) {
    if (!items.length || w <= 0 || h <= 0) return [];
    const total = items.reduce((s, it) => s + it.value, 0);
    if (total <= 0) return [];

    const sorted = [...items].sort((a, b) => b.value - a.value);
    const rects = [];

    const layoutRow = (row, rowSum, rx, ry, rw, rh, horizontal) => {
        if (horizontal) {
            const rowH = rh * (rowSum / totalRemainingRef.val);
            let curX = rx;
            row.forEach(item => {
                const itemW = rowSum > 0 ? rw * (item.value / rowSum) : 0;
                rects.push({ ...item, x: curX, y: ry, w: itemW, h: rowH });
                curX += itemW;
            });
            return { x: rx, y: ry + rowH, w: rw, h: rh - rowH };
        } else {
            const rowW = rw * (rowSum / totalRemainingRef.val);
            let curY = ry;
            row.forEach(item => {
                const itemH = rowSum > 0 ? rh * (item.value / rowSum) : 0;
                rects.push({ ...item, x: rx, y: curY, w: rowW, h: itemH });
                curY += itemH;
            });
            return { x: rx + rowW, y: ry, w: rw - rowW, h: rh };
        }
    };

    const worstRatio = (row, rowSum, sideLen, areaScale) => {
        if (!row.length || sideLen <= 0 || rowSum <= 0) return Infinity;
        const s2 = sideLen * sideLen;
        const scaledSum = rowSum * areaScale;
        const maxV = row[0].value * areaScale;
        const minV = row[row.length - 1].value * areaScale;
        return Math.max((s2 * maxV) / (scaledSum * scaledSum), (scaledSum * scaledSum) / (s2 * minV));
    };

    let rx = x, ry = y, rw = w, rh = h;
    const totalRemainingRef = { val: total };
    let idx = 0;

    while (idx < sorted.length) {
        const horizontal = rw < rh;
        const sideLen = horizontal ? rw : rh;
        const areaScale = (rw * rh) / Math.max(1e-9, totalRemainingRef.val);

        const row = [sorted[idx]];
        let rowSum = sorted[idx].value;
        idx++;

        while (idx < sorted.length) {
            const next = sorted[idx];
            const curWorst = worstRatio(row, rowSum, sideLen, areaScale);
            const nextWorst = worstRatio([...row, next], rowSum + next.value, sideLen, areaScale);
            if (nextWorst <= curWorst) {
                row.push(next);
                rowSum += next.value;
                idx++;
            } else {
                break;
            }
        }

        const nextBox = layoutRow(row, rowSum, rx, ry, rw, rh, horizontal);
        totalRemainingRef.val = Math.max(0, totalRemainingRef.val - rowSum);
        rx = nextBox.x;
        ry = nextBox.y;
        rw = nextBox.w;
        rh = nextBox.h;
    }

    return rects;
}

function getHeatColor(pct, mode, isKrScheme) {
    if (pct === null || pct === undefined || Number.isNaN(pct)) {
        return { bg: '#475569', text: '#f8fafc' };
    }
    const maxScale = mode === 'total' ? 25 : 3.5;
    const clamped = Math.max(-maxScale, Math.min(maxScale, pct));
    const intensity = Math.abs(clamped) / maxScale;

    if (Math.abs(pct) < 0.05) {
        return { bg: '#334155', text: '#e2e8f0' };
    }

    const isUp = pct > 0;
    // 한국식: 상승 빨강 / 하락 파랑 | 글로벌(Finviz): 상승 초록 / 하락 빨강
    if (isKrScheme) {
        if (isUp) {
            if (intensity > 0.7) return { bg: '#dc2626', text: '#ffffff' };
            if (intensity > 0.35) return { bg: '#ef4444', text: '#ffffff' };
            return { bg: '#b91c1c', text: '#fee2e2' };
        } else {
            if (intensity > 0.7) return { bg: '#1d4ed8', text: '#ffffff' };
            if (intensity > 0.35) return { bg: '#2563eb', text: '#ffffff' };
            return { bg: '#1e40af', text: '#dbeafe' };
        }
    } else {
        if (isUp) {
            if (intensity > 0.7) return { bg: '#059669', text: '#ffffff' };
            if (intensity > 0.35) return { bg: '#10b981', text: '#ffffff' };
            return { bg: '#047857', text: '#d1fae5' };
        } else {
            if (intensity > 0.7) return { bg: '#e11d48', text: '#ffffff' };
            if (intensity > 0.35) return { bg: '#f43f5e', text: '#ffffff' };
            return { bg: '#be123c', text: '#ffe4e6' };
        }
    }
}

export default function PortfolioHeatmap({
    appData = null,
    displayMode = 'won',
    formatNumber = (n) => Math.round(n).toLocaleString()
}) {
    const [metricMode, setMetricMode] = useState('daily'); // 'daily' | 'total'
    const [isKrScheme, setIsKrScheme] = useState(false); // false: Finviz(초록↑/빨강↓), true: 한국식(빨강↑/파랑↓)
    const [hoveredItem, setHoveredItem] = useState(null);

    const { holdings, totalValue, weightedDailyPct, weightedTotalPct, hasAvgPrice } = useMemo(() => {
        const map = new Map();
        const assets = appData?.assets || {};

        Object.keys(assets).forEach(sec => {
            if (sec === 'loan') return;
            (assets[sec] || []).forEach(asset => {
                if (!Array.isArray(asset.linkedItems)) return;
                asset.linkedItems.forEach(item => {
                    const shares = parseFloat(item.shares) || 0;
                    const curPrice = parseFloat(item.currentPrice) || 0;
                    if (!item.ticker || shares <= 0 || curPrice <= 0) return;

                    let basePrice = parseFloat(item.basePrice);
                    if (isNaN(basePrice) || basePrice <= 0) {
                        const ch = parseFloat(item.change) || 0;
                        basePrice = curPrice - ch;
                    }
                    if (isNaN(basePrice) || basePrice <= 0) basePrice = curPrice;

                    const avgPrice = parseFloat(item.avgPrice) || 0;
                    const valMan = (curPrice * shares) / 10000;
                    const baseValMan = (basePrice * shares) / 10000;
                    const costMan = avgPrice > 0 ? (avgPrice * shares) / 10000 : 0;

                    const key = item.ticker.toUpperCase();
                    if (!map.has(key)) {
                        map.set(key, {
                            ticker: key,
                            name: item.name || key,
                            category: item.category || '개별주',
                            value: 0,
                            baseVal: 0,
                            costVal: 0,
                            fallbackDailyPct: item.changePct !== undefined ? parseFloat(item.changePct) || 0 : null
                        });
                    }
                    const entry = map.get(key);
                    entry.value += valMan;
                    entry.baseVal += baseValMan;
                    entry.costVal += costMan;
                });
            });
        });

        const list = Array.from(map.values()).filter(it => it.value > 0);
        const total = list.reduce((s, it) => s + it.value, 0);
        const totalBase = list.reduce((s, it) => s + it.baseVal, 0);
        const totalCost = list.reduce((s, it) => s + (it.costVal > 0 ? it.costVal : 0), 0);
        const totalValWithCost = list.reduce((s, it) => s + (it.costVal > 0 ? it.value : 0), 0);

        const enriched = list.map(it => {
            const dailyPct = it.baseVal > 0 && Math.abs(it.value - it.baseVal) > 1e-6
                ? ((it.value - it.baseVal) / it.baseVal) * 100
                : (it.fallbackDailyPct ?? 0);
            const dailyProfit = it.value - it.baseVal;
            const totalPct = it.costVal > 0 ? ((it.value - it.costVal) / it.costVal) * 100 : null;
            const totalProfit = it.costVal > 0 ? it.value - it.costVal : null;
            const weightPct = total > 0 ? (it.value / total) * 100 : 0;
            return {
                ...it,
                dailyPct,
                dailyProfit,
                totalPct,
                totalProfit,
                weightPct
            };
        });

        return {
            holdings: enriched,
            totalValue: total,
            weightedDailyPct: totalBase > 0 ? ((total - totalBase) / totalBase) * 100 : 0,
            weightedTotalPct: totalCost > 0 ? ((totalValWithCost - totalCost) / totalCost) * 100 : null,
            hasAvgPrice: totalCost > 0
        };
    }, [appData?.assets]);

    const rects = useMemo(() => {
        // 비중 1.0% 미만 극소 종목이 2개 이상이면 '기타 (N종목)' 1개 타일로 깔끔하게 통합 (이름 없는 % 전용 타일 원천 방지)
        const major = [];
        const minor = [];
        holdings.forEach(it => {
            if (it.weightPct < 1.0 && holdings.length > 10) minor.push(it);
            else major.push(it);
        });

        let displayList = major;
        if (minor.length >= 2) {
            const minorVal = minor.reduce((s, it) => s + it.value, 0);
            const minorBase = minor.reduce((s, it) => s + it.baseVal, 0);
            const minorCost = minor.reduce((s, it) => s + (it.costVal > 0 ? it.costVal : 0), 0);
            const minorValWithCost = minor.reduce((s, it) => s + (it.costVal > 0 ? it.value : 0), 0);
            displayList = [
                ...major,
                {
                    ticker: `기타 ${minor.length}종목`,
                    name: `기타 (${minor.length}종목)`,
                    category: '기타',
                    value: minorVal,
                    baseVal: minorBase,
                    costVal: minorCost,
                    weightPct: totalValue > 0 ? (minorVal / totalValue) * 100 : 0,
                    dailyPct: minorBase > 0 ? ((minorVal - minorBase) / minorBase) * 100 : 0,
                    dailyProfit: minorVal - minorBase,
                    totalPct: minorCost > 0 ? ((minorValWithCost - minorCost) / minorCost) * 100 : null,
                    totalProfit: minorCost > 0 ? minorValWithCost - minorCost : null,
                    isGroup: true,
                    subNames: minor.map(m => m.name).join(', ')
                }
            ];
        } else if (minor.length === 1) {
            displayList = [...major, ...minor];
        }

        return computeTreemap(displayList, 0, 0, 100, 100);
    }, [holdings, totalValue]);

    if (holdings.length === 0) return null;

    const activeDetail = hoveredItem || rects[0];
    const activePct = activeDetail
        ? (metricMode === 'total' ? activeDetail.totalPct : activeDetail.dailyPct)
        : 0;

    return (
        <div className="bg-white dark:bg-slate-900/70 rounded-2xl p-4 sm:p-5 border border-slate-200/80 dark:border-slate-800 space-y-3.5">
            {/* 헤더 & 컨트롤 */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5 flex-wrap">
                    <h4 className="text-sm font-black text-slate-900 dark:text-white tracking-tight">
                        보유 종목 수익률 · 비중 히트맵
                    </h4>
                    <span className="text-[11px] font-mono text-slate-400 dark:text-slate-500 tabular-nums">
                        {holdings.length}종목 · 면적=비중 / 색상={metricMode === 'total' ? '총 수익률' : '당일 변동'}
                    </span>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                    {/* 당일 vs 총수익률 토글 */}
                    <div className="flex bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg text-[11px]">
                        <button
                            type="button"
                            onClick={() => setMetricMode('daily')}
                            className={`px-2.5 py-1 rounded-md font-bold transition-all cursor-pointer ${
                                metricMode === 'daily'
                                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs'
                                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                            }`}
                        >
                            당일 ({weightedDailyPct >= 0 ? '+' : ''}{weightedDailyPct.toFixed(2)}%)
                        </button>
                        <button
                            type="button"
                            disabled={!hasAvgPrice}
                            onClick={() => setMetricMode('total')}
                            title={hasAvgPrice ? '평단가 대비 총 수익률' : '평단가가 입력된 종목이 없습니다'}
                            className={`px-2.5 py-1 rounded-md font-bold transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                                metricMode === 'total'
                                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs'
                                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                            }`}
                        >
                            총수익률{weightedTotalPct !== null ? ` (${weightedTotalPct >= 0 ? '+' : ''}${weightedTotalPct.toFixed(1)}%)` : ''}
                        </button>
                    </div>

                    {/* 컬러 스킴 토글 */}
                    <button
                        type="button"
                        onClick={() => setIsKrScheme(prev => !prev)}
                        className="px-2 py-1 rounded-lg text-[10px] font-bold border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600 transition-colors cursor-pointer"
                        title="상승/하락 색상 테마 전환"
                    >
                        {isKrScheme ? '한국식 (빨강↑)' : '글로벌 (초록↑)'}
                    </button>
                </div>
            </div>

            {/* 히트맵 캔버스 */}
            <div className="relative w-full h-[360px] sm:h-[420px] rounded-xl overflow-hidden bg-slate-900 border border-slate-200/80 dark:border-slate-800 select-none">
                {rects.map((rect) => {
                    const pct = metricMode === 'total' ? rect.totalPct : rect.dailyPct;
                    const { bg, text } = getHeatColor(pct, metricMode, isKrScheme);
                    const isHovered = hoveredItem?.ticker === rect.ticker;
                    const pctLabel = pct !== null ? `${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%` : '—';
                    const pctShort = pct !== null ? `${pct >= 0 ? '+' : ''}${pct.toFixed(1)}%` : '—';

                    // 모든 표시 타일은 반드시 '종목명 + 수익률'을 함께 표시 (이름 없는 퍼센티지 단독 출력 금지)
                    const layoutType =
                        rect.h >= 22 && rect.w >= 13
                            ? 'large'
                            : rect.h >= 12.5 && rect.w >= 8
                                ? 'medium'
                                : rect.h >= 6.5 && rect.w >= 7
                                    ? 'wide-row'
                                    : 'blank';

                    return (
                        <div
                            key={rect.ticker}
                            onMouseEnter={() => setHoveredItem(rect)}
                            onMouseLeave={() => setHoveredItem(null)}
                            onClick={() => setHoveredItem(isHovered ? null : rect)}
                            style={{
                                left: `${rect.x}%`,
                                top: `${rect.y}%`,
                                width: `${rect.w}%`,
                                height: `${rect.h}%`,
                                backgroundColor: bg,
                                color: text
                            }}
                            className={`absolute p-1 sm:p-1.5 border border-slate-950/60 flex flex-col items-center justify-center text-center overflow-hidden transition-all duration-150 cursor-pointer ${
                                isHovered ? 'brightness-115 z-20 ring-2 ring-white/80' : 'hover:brightness-110'
                            }`}
                            title={`${rect.name}${rect.isGroup ? ` [${rect.subNames}]` : ` (${rect.ticker})`} · 비중 ${rect.weightPct.toFixed(1)}% · ${pct !== null ? pctLabel : '평단가 미입력'}`}
                        >
                            {layoutType === 'large' && (
                                <div className="w-full px-1 flex flex-col items-center justify-center gap-0.5 min-w-0">
                                    <div className="text-xs sm:text-sm font-black leading-tight truncate max-w-full">
                                        {rect.name}
                                    </div>
                                    <div className="text-[10px] font-mono opacity-80 leading-tight truncate max-w-full">
                                        {rect.isGroup ? `합산 비중 ${rect.weightPct.toFixed(1)}%` : `${rect.ticker} · ${rect.weightPct.toFixed(1)}%`}
                                    </div>
                                    <div className="text-sm sm:text-base font-mono font-black leading-tight tabular-nums mt-0.5">
                                        {pctLabel}
                                    </div>
                                </div>
                            )}
                            {layoutType === 'medium' && (
                                <div className="w-full px-0.5 flex flex-col items-center justify-center gap-0.5 min-w-0">
                                    <div className="text-[11px] font-bold leading-tight truncate max-w-full">
                                        {rect.name}
                                    </div>
                                    <div className="text-[11px] font-mono font-black leading-tight tabular-nums">
                                        {pctShort}
                                    </div>
                                </div>
                            )}
                            {layoutType === 'wide-row' && (
                                <div className="w-full px-1 flex items-center justify-center gap-1 min-w-0">
                                    <span className="text-[10px] font-bold leading-none truncate">
                                        {rect.name}
                                    </span>
                                    <span className="text-[10px] font-mono font-black leading-none tabular-nums shrink-0">
                                        {pctShort}
                                    </span>
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>

            {/* 하단 인터랙티브 상세 바 + 색상 스케일 범례 */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1 text-xs">
                {activeDetail ? (
                    <div className="flex items-center gap-2.5 flex-wrap min-w-0">
                        <span className="font-black text-slate-900 dark:text-white truncate">{activeDetail.name}</span>
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                            {activeDetail.ticker}
                        </span>
                        <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                            평가 <b className="text-slate-800 dark:text-slate-200">{formatNumber(activeDetail.value, displayMode)}만</b> ({activeDetail.weightPct.toFixed(1)}%)
                        </span>
                        <span className="font-mono text-[11px] font-black tabular-nums text-slate-700 dark:text-slate-200">
                            {metricMode === 'total' ? '총수익률' : '당일'}{' '}
                            {activePct !== null ? `${activePct >= 0 ? '+' : ''}${activePct.toFixed(2)}%` : '미입력'}
                        </span>
                    </div>
                ) : <div />}

                {/* 색상 범례 */}
                <div className="flex items-center gap-1 text-[10px] font-mono text-slate-400 shrink-0 tabular-nums">
                    <span>{metricMode === 'total' ? '-25%' : '-3%'}</span>
                    <span className="w-3.5 h-2.5 rounded-xs" style={{ backgroundColor: isKrScheme ? '#1d4ed8' : '#e11d48' }} />
                    <span className="w-3.5 h-2.5 rounded-xs" style={{ backgroundColor: isKrScheme ? '#1e40af' : '#be123c' }} />
                    <span className="w-3.5 h-2.5 rounded-xs bg-slate-700" />
                    <span className="w-3.5 h-2.5 rounded-xs" style={{ backgroundColor: isKrScheme ? '#b91c1c' : '#047857' }} />
                    <span className="w-3.5 h-2.5 rounded-xs" style={{ backgroundColor: isKrScheme ? '#dc2626' : '#059669' }} />
                    <span>{metricMode === 'total' ? '+25%' : '+3%'}</span>
                </div>
            </div>
        </div>
    );
}
