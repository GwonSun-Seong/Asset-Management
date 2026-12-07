import React, { useState, useMemo } from 'react';

const parseYearMonth = (ymStr) => {
    if (!ymStr || typeof ymStr !== 'string') return null;
    const parts = ymStr.trim().split('-');
    if (parts.length < 2) return null;
    const y = Number(parts[0]);
    const m = Number(parts[1]);
    if (isNaN(y) || isNaN(m)) return null;
    return { year: y, month: m };
};

const getMonthDiff = (baseYm, targetYm) => {
    const b = parseYearMonth(baseYm);
    const t = parseYearMonth(targetYm);
    if (!b || !t) return null;
    return (t.year - b.year) * 12 + (t.month - b.month);
};

const addMonthsToYm = (baseYm, offsetMonths) => {
    const b = parseYearMonth(baseYm);
    if (!b) return '';
    const totalMonths = b.year * 12 + (b.month - 1) + Number(offsetMonths || 0);
    const y = Math.floor(totalMonths / 12);
    const m = (totalMonths % 12) + 1;
    return `${y}-${String(m).padStart(2, '0')}`;
};

const formatYmKorean = (ymStr, fullYear = true) => {
    const parsed = parseYearMonth(ymStr);
    if (!parsed) return '시점 미정';
    const yr = fullYear ? parsed.year : String(parsed.year).slice(2);
    return `${yr}년 ${parsed.month}월`;
};

const formatRelativeOffset = (offset) => {
    if (offset === null || offset === undefined || isNaN(offset)) return '';
    if (offset === 0) return '이번 달';
    if (offset < 0) return `${Math.abs(offset)}개월 전`;
    const yrs = Math.floor(offset / 12);
    const mos = offset % 12;
    if (yrs > 0 && mos > 0) return `${yrs}년 ${mos}개월 뒤`;
    if (yrs > 0) return `${yrs}년 뒤`;
    return `${mos}개월 뒤`;
};

export default function LifeEventTimelineBoard({
    appData = {},
    calculation = {},
    assets = {},
    incomeEvents = [],
    expenseEvents = [],
    formatNumber = (v) => Number(v || 0).toLocaleString(),
    displayMode = 'normal',
    onStartEditingPhase = null,
    editingPhase = null
}) {
    const [horizonMonths, setHorizonMonths] = useState(120); // 36(3년) | 60(5년) | 120(10년)
    const [selectedFilter, setSelectedFilter] = useState('all'); // 'all' | 'phase' | 'loan' | 'event' | 'milestone'
    const [activeItem, setActiveItem] = useState(null);
    const [isChronoExpanded, setIsChronoExpanded] = useState(false);

    const baseYm = useMemo(() => {
        if (appData?.baseDate && appData.baseDate.length >= 7) return appData.baseDate.slice(0, 7);
        if (appData?.baseMonth && appData.baseMonth.length >= 7) return appData.baseMonth.slice(0, 7);
        const now = new Date();
        return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    }, [appData?.baseDate, appData?.baseMonth]);

    const monthlyProjections = calculation?.monthlyProjections || [];

    // 특정 개월 수(offset)의 예상 순자산 반환 (시뮬레이션 기간 내일 때만 정확히 반환)
    const getProjectedNetAt = (offset) => {
        if (offset < 0 || offset >= monthlyProjections.length) return null;
        return monthlyProjections[offset]?.net ?? null;
    };

    // 1. 타임라인 분기점(Phases) 트랙
    const phaseItems = useMemo(() => {
        const phases = Array.isArray(appData?.futurePhases) ? appData.futurePhases : [];
        const sorted = [...phases]
            .map((p, originalIdx) => ({ ...p, originalIdx }))
            .filter(p => p.startDate)
            .sort((a, b) => (a.startDate > b.startDate ? 1 : -1));

        const items = [];
        const firstPhaseOffset = sorted.length > 0 ? Math.max(0, getMonthDiff(baseYm, sorted[0].startDate) ?? horizonMonths) : horizonMonths;

        items.push({
            id: 'phase-base',
            category: 'phase',
            title: '기본 재무 계획 (현재 적용 중)',
            startYm: baseYm,
            endYm: sorted.length > 0 ? sorted[0].startDate : addMonthsToYm(baseYm, horizonMonths),
            startOffset: 0,
            endOffset: Math.min(horizonMonths, firstPhaseOffset),
            badge: '현재 구간',
            detail: displayMode === 'percent' ? '월 급여 *** 기준' : `월 급여 ${(Number(appData?.monthlySalary) || 0).toLocaleString()}만원 기준`,
            originalIdx: null
        });

        sorted.forEach((p, idx) => {
            const startOff = getMonthDiff(baseYm, p.startDate);
            if (startOff === null) return;
            const nextP = sorted[idx + 1];
            const endOff = nextP ? (getMonthDiff(baseYm, nextP.startDate) ?? horizonMonths) : horizonMonths;

            const phaseSalary = p.data?.monthlySalary !== undefined ? Number(p.data.monthlySalary) : null;
            const phaseExpenses = Array.isArray(p.data?.monthlyExpenses)
                ? p.data.monthlyExpenses.reduce((s, e) => s + Number(e.amount || 0), 0)
                : null;

            const changeDesc = [];
            if (phaseSalary !== null) changeDesc.push(displayMode === 'percent' ? '월급 ***' : `월급 ${phaseSalary.toLocaleString()}만`);
            if (phaseExpenses !== null) changeDesc.push(displayMode === 'percent' ? '고정지출 ***' : `고정지출 ${phaseExpenses.toLocaleString()}만`);

            items.push({
                id: `phase-${p.originalIdx}`,
                category: 'phase',
                title: p.name || `분기점 #${idx + 1} (${formatYmKorean(p.startDate)})`,
                startYm: p.startDate,
                endYm: nextP ? nextP.startDate : addMonthsToYm(baseYm, horizonMonths),
                startOffset: Math.max(0, startOff),
                endOffset: Math.max(Math.max(0, startOff) + 1, Math.min(horizonMonths, endOff)),
                rawStartOffset: startOff,
                badge: `${formatYmKorean(p.startDate)} 시작`,
                detail: changeDesc.length > 0 ? changeDesc.join(' · ') : '자산·수입·지출 계획 전환',
                netWorthAtStart: getProjectedNetAt(Math.max(0, startOff)),
                originalIdx: p.originalIdx
            });
        });

        return items;
    }, [appData, baseYm, horizonMonths, monthlyProjections]);

    // 2. 대출 상환 & 완제 해방일 트랙
    const loanItems = useMemo(() => {
        const loans = Array.isArray(assets?.loan) ? assets.loan : [];
        return loans
            .map((loan, idx) => {
                const currentBalance = Number(loan.amount) || 0;
                const payment = Math.abs(Number(loan.monthlyContrib) || 0);
                const rate = Number(loan.rate) || 0;
                const method = loan.repaymentMethod || '원리금균등상환';
                if (currentBalance <= 0 && payment <= 0) return null;

                const startYm = (loan.loanStartDate && loan.loanStartDate.length >= 7)
                    ? loan.loanStartDate.slice(0, 7)
                    : baseYm;
                const startOff = getMonthDiff(baseYm, startYm) ?? 0;

                // 1순위: 시뮬레이션 프로젝션에서 실제로 해당 대출 잔액이 0원이 되는 달 탐색
                let payoffOffset = null;
                for (let m = 0; m < monthlyProjections.length; m++) {
                    const loanDetails = monthlyProjections[m]?.sectorDetails?.loan || [];
                    const found = loanDetails.find(d => d.name === loan.name);
                    if (found && Number(found.amount) <= 0.5 && m > Math.max(0, startOff)) {
                        payoffOffset = m;
                        break;
                    }
                }

                // 2순위: 만기 개월수(maturityMonth / loanPeriod) 또는 잔액/월상환액 기반 계산
                if (payoffOffset === null) {
                    const periodMonths = Number(loan.maturityMonth ?? loan.loanPeriod) || 0;
                    if (periodMonths > 0 && loan.loanStartDate) {
                        const targetEndOff = startOff + periodMonths;
                        if (targetEndOff > 0) payoffOffset = targetEndOff;
                    }
                    if (payoffOffset === null && payment > 0 && !method.includes('만기일시')) {
                        const monthlyRate = rate / 100 / 12;
                        const monthlyInterest = currentBalance * monthlyRate;
                        if (payment > monthlyInterest) {
                            if (monthlyRate > 0) {
                                const n = -Math.log(1 - (currentBalance * monthlyRate) / payment) / Math.log(1 + monthlyRate);
                                if (isFinite(n) && n > 0) payoffOffset = Math.ceil(n);
                            } else {
                                payoffOffset = Math.ceil(currentBalance / payment);
                            }
                        }
                    }
                }

                const isPayoffKnown = payoffOffset !== null && payoffOffset > 0 && payoffOffset <= 360;
                const endOffset = isPayoffKnown ? payoffOffset : horizonMonths;
                const payoffYm = isPayoffKnown ? addMonthsToYm(baseYm, payoffOffset) : null;

                return {
                    id: `loan-${idx}-${loan.name}`,
                    category: 'loan',
                    title: loan.name || `대출 #${idx + 1}`,
                    method,
                    currentBalance,
                    payment,
                    rate,
                    startYm,
                    payoffYm,
                    startOffset: Math.max(0, startOff),
                    endOffset,
                    isPayoffKnown,
                    freedMonthlyCash: payment,
                    netWorthAtPayoff: isPayoffKnown ? getProjectedNetAt(endOffset) : null,
                    badge: isPayoffKnown
                        ? `${formatYmKorean(payoffYm)} 완제 (월 +${formatNumber(payment, displayMode)}만)`
                        : `${method} · 월 ${formatNumber(payment, displayMode)}만`,
                    detail: `현재 잔액 ${formatNumber(currentBalance, displayMode)}만원 · 금리 ${rate}% · ${method}`
                };
            })
            .filter(Boolean);
    }, [assets?.loan, baseYm, horizonMonths, monthlyProjections, formatNumber, displayMode]);

    // 3. 비정기 목돈 수입 & 지출 이벤트 트랙
    const cashEventItems = useMemo(() => {
        const list = [];
        const processEvents = (arr, type) => {
            (Array.isArray(arr) ? arr : []).forEach((ev, idx) => {
                const startYm = ev.startMonth || ev.startDate || ev.date || '';
                const startOff = getMonthDiff(baseYm, startYm);
                if (startOff === null) return;
                const rawEndYm = ev.endMonth || ev.endDate || startYm;
                const endOff = rawEndYm ? (getMonthDiff(baseYm, rawEndYm) ?? startOff) : startOff;
                const isRange = Boolean(ev.isRange || (endOff > startOff));
                const endYm = isRange ? rawEndYm : startYm;
                const amount = Number(ev.amount) || 0;
                const monthsCount = Math.max(1, endOff - startOff + 1);
                const totalAmount = isRange ? amount * monthsCount : amount;

                list.push({
                    id: `${type}-ev-${idx}-${ev.name}`,
                    category: 'event',
                    eventType: type, // 'income' | 'expense'
                    title: ev.name || (type === 'income' ? '목돈 유입' : '목돈 지출'),
                    amount,
                    totalAmount,
                    isRange,
                    monthsCount,
                    startYm,
                    endYm,
                    startOffset: startOff,
                    endOffset: Math.max(startOff, endOff),
                    netWorthAtEvent: getProjectedNetAt(Math.max(0, startOff)),
                    badge: `${type === 'income' ? '+' : '-'}${formatNumber(totalAmount, displayMode)}만원`,
                    detail: isRange
                        ? `${formatYmKorean(startYm)} ~ ${formatYmKorean(endYm)} (${monthsCount}개월간 매월 ${formatNumber(amount, displayMode)}만원)`
                        : `${formatYmKorean(startYm)} 일시 ${type === 'income' ? '수입' : '지출'} ${formatNumber(amount, displayMode)}만원`
                });
            });
        };

        processEvents(incomeEvents, 'income');
        processEvents(expenseEvents, 'expense');
        return list.sort((a, b) => a.startOffset - b.startOffset);
    }, [incomeEvents, expenseEvents, baseYm, monthlyProjections, formatNumber, displayMode]);

    // 4. 순자산 돌파 마일스톤 자동 감지
    const milestoneItems = useMemo(() => {
        if (!Array.isArray(monthlyProjections) || monthlyProjections.length === 0) return [];
        const currentNet = Number(monthlyProjections[0]?.net) || 0;
        const thresholds = [5000, 10000, 20000, 30000, 50000, 70000, 100000, 150000, 200000, 300000];
        const targetAmt = Number(appData?.targetAmount) || 0;
        if (targetAmt > currentNet && !thresholds.includes(targetAmt)) {
            thresholds.push(targetAmt);
            thresholds.sort((a, b) => a - b);
        }

        const results = [];
        thresholds.forEach((th) => {
            if (th <= currentNet) return;
            const hitIdx = monthlyProjections.findIndex(p => Number(p.net) >= th);
            if (hitIdx > 0 && hitIdx <= horizonMonths) {
                const hitProj = monthlyProjections[hitIdx];
                const ym = addMonthsToYm(baseYm, hitIdx);
                const isUserGoal = th === targetAmt;
                const eokLabel = displayMode === 'percent'
                    ? '***'
                    : (th >= 10000
                        ? `${(th / 10000).toFixed(th % 10000 === 0 ? 0 : 1)}억원`
                        : `${th.toLocaleString()}만원`);

                results.push({
                    id: `milestone-${th}`,
                    category: 'milestone',
                    title: isUserGoal ? (displayMode === 'percent' ? '목표 순자산 달성' : `목표 순자산 ${eokLabel} 달성`) : (displayMode === 'percent' ? '순자산 목표 돌파' : `순자산 ${eokLabel} 돌파`),
                    threshold: th,
                    isUserGoal,
                    startYm: ym,
                    startOffset: hitIdx,
                    endOffset: hitIdx,
                    netWorthAtEvent: hitProj.net,
                    badge: displayMode === 'percent' ? '순자산 ***' : `순자산 ${formatNumber(hitProj.net, displayMode)}만원`,
                    detail: displayMode === 'percent' ? `${formatYmKorean(ym)} (${formatRelativeOffset(hitIdx)}) 예상 목표 돌파` : `${formatYmKorean(ym)} (${formatRelativeOffset(hitIdx)}) 예상 순자산 ${eokLabel} 돌파`
                });
            }
        });
        return results;
    }, [monthlyProjections, appData?.targetAmount, baseYm, horizonMonths, formatNumber, displayMode]);

    // 5. 연대기순(Chronological) 통합 마일스톤 카드 리스트
    const chronologicalRoadmap = useMemo(() => {
        const combined = [];

        phaseItems.forEach(p => {
            if (p.id === 'phase-base') return;
            if (p.rawStartOffset >= -1 && p.rawStartOffset <= horizonMonths) {
                combined.push({
                    id: p.id,
                    category: 'phase',
                    categoryLabel: '분기점 전환',
                    tone: 'indigo',
                    offset: p.rawStartOffset,
                    ym: p.startYm,
                    title: p.title,
                    subtitle: p.detail,
                    impactBadge: '계획 전환',
                    netWorth: p.netWorthAtStart,
                    fallbackRightLabel: '설정한 분기 계획 적용',
                    rawItem: p
                });
            }
        });

        loanItems.forEach(l => {
            if (l.isPayoffKnown && l.endOffset >= 0 && l.endOffset <= horizonMonths) {
                combined.push({
                    id: `${l.id}-payoff`,
                    category: 'loan',
                    categoryLabel: '대출 완제',
                    tone: 'emerald',
                    offset: l.endOffset,
                    ym: l.payoffYm,
                    title: `${l.title} 상환 완료`,
                    subtitle: `매월 납입하던 ${formatNumber(l.payment, displayMode)}만원이 가용 현금흐름으로 전환됩니다.`,
                    impactBadge: `월 +${formatNumber(l.payment, displayMode)}만원 여유`,
                    netWorth: l.netWorthAtPayoff,
                    fallbackRightLabel: `원금 ${formatNumber(l.currentBalance, displayMode)}만 완제`,
                    rawItem: l
                });
            }
        });

        cashEventItems.forEach(ev => {
            if (ev.endOffset >= 0 && ev.startOffset <= horizonMonths) {
                const isInc = ev.eventType === 'income';
                combined.push({
                    id: ev.id,
                    category: 'event',
                    categoryLabel: isInc ? '수입 이벤트' : '지출 이벤트',
                    tone: isInc ? 'blue' : 'rose',
                    offset: Math.max(0, ev.startOffset),
                    ym: ev.startYm,
                    title: ev.title,
                    subtitle: ev.detail,
                    impactBadge: ev.badge,
                    netWorth: ev.netWorthAtEvent,
                    fallbackRightLabel: ev.isRange ? `${ev.monthsCount}개월 반복` : '일시 반영',
                    rawItem: ev
                });
            }
        });

        milestoneItems.forEach(m => {
            combined.push({
                id: m.id,
                category: 'milestone',
                categoryLabel: m.isUserGoal ? '목표 달성' : '자산 돌파',
                tone: 'amber',
                offset: m.startOffset,
                ym: m.startYm,
                title: m.title,
                subtitle: m.detail,
                impactBadge: m.badge,
                netWorth: m.netWorthAtEvent,
                fallbackRightLabel: '',
                rawItem: m
            });
        });

        return combined.sort((a, b) => a.offset - b.offset);
    }, [phaseItems, loanItems, cashEventItems, milestoneItems, horizonMonths, formatNumber, displayMode]);

    const filteredRoadmap = useMemo(() => {
        if (selectedFilter === 'all') return chronologicalRoadmap;
        return chronologicalRoadmap.filter(item => item.category === selectedFilter);
    }, [chronologicalRoadmap, selectedFilter]);

    // 눈금 표시용 5등분 체크포인트 (절대 겹치지 않는 균등 분할)
    const rulerCheckpoints = useMemo(() => {
        const steps = 5;
        const points = [];
        for (let i = 0; i <= steps; i++) {
            const m = Math.round((horizonMonths / steps) * i);
            const ym = addMonthsToYm(baseYm, m);
            const yrShort = ym.slice(2, 4);
            points.push({
                offset: m,
                pct: (m / horizonMonths) * 100,
                label: m === 0 ? '현재' : `'${yrShort}년 (+${Math.round((m / 12) * 10) / 10}년)`
            });
        }
        return points;
    }, [baseYm, horizonMonths]);

    const toneStyleMap = {
        indigo: {
            badge: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/50 dark:text-indigo-300',
            border: 'border-indigo-200 dark:border-indigo-800/60',
            impact: 'text-indigo-600 dark:text-indigo-400'
        },
        emerald: {
            badge: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300',
            border: 'border-emerald-200 dark:border-emerald-800/60',
            impact: 'text-emerald-600 dark:text-emerald-400'
        },
        blue: {
            badge: 'bg-blue-100 text-blue-700 dark:bg-blue-900/50 dark:text-blue-300',
            border: 'border-blue-200 dark:border-blue-800/60',
            impact: 'text-blue-600 dark:text-blue-400'
        },
        rose: {
            badge: 'bg-rose-100 text-rose-700 dark:bg-rose-900/50 dark:text-rose-300',
            border: 'border-rose-200 dark:border-rose-800/60',
            impact: 'text-rose-600 dark:text-rose-400'
        },
        amber: {
            badge: 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300',
            border: 'border-amber-200 dark:border-amber-800/60',
            impact: 'text-amber-600 dark:text-amber-400'
        }
    };

    const visibleChrono = isChronoExpanded ? filteredRoadmap : filteredRoadmap.slice(0, 6);
    const hiddenChronoCount = Math.max(0, filteredRoadmap.length - 6);

    const visibleCashEvents = cashEventItems.filter(e => e.endOffset >= 0 && e.startOffset <= horizonMonths);
    const visiblePhases = phaseItems.filter(p => p.startOffset <= horizonMonths);

    const renderGridLines = () => (
        <div className="pointer-events-none absolute inset-y-0 left-3 right-3 z-0">
            {rulerCheckpoints.map((pt, i) => (
                <div
                    key={i}
                    style={{ left: `${pt.pct}%` }}
                    className={`absolute top-0 bottom-0 border-l ${
                        i === 0
                            ? 'border-blue-400/50 dark:border-blue-500/40'
                            : 'border-slate-200/70 dark:border-slate-800/80'
                    }`}
                />
            ))}
        </div>
    );

    return (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-2xs overflow-hidden">
            {/* 1. 상단 헤더 */}
            <div className="px-4 sm:px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white tracking-tight">
                            미래 생애주기 · 대출 완제 · 목돈 일정
                        </h3>
                        <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 tabular-nums">
                            기준 {formatYmKorean(baseYm)}
                        </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        분기점, 대출 완제일, 비정기 목돈 일정과 순자산 돌파 시점을 한 타임라인에서 확인합니다.
                    </p>
                </div>

                {/* 조회 기간 세그먼트 */}
                <div className="flex items-center bg-slate-100/90 dark:bg-slate-800/80 p-0.5 rounded-lg self-start sm:self-auto shrink-0">
                    {[
                        { months: 36, label: '3년' },
                        { months: 60, label: '5년' },
                        { months: 120, label: '10년' }
                    ].map(opt => (
                        <button
                            key={opt.months}
                            type="button"
                            onClick={() => setHorizonMonths(opt.months)}
                            className={`px-3 py-1 rounded-md text-xs font-bold transition-all cursor-pointer ${
                                horizonMonths === opt.months
                                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs'
                                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                            }`}
                        >
                            {opt.label}
                        </button>
                    ))}
                </div>
            </div>

            <div className="p-4 sm:p-6 space-y-6">
                {/* 2. 상단 4대 KPI 스트립 (미니멀 헤어라인 카드) */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                    <div className="px-3.5 py-3 rounded-xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800">
                        <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500 dark:text-slate-400">
                            <span className="w-1.5 h-1.5 rounded-full bg-indigo-500" />
                            <span>미래 분기점</span>
                        </div>
                        <div className="text-base sm:text-lg font-mono font-black text-slate-900 dark:text-white mt-1 tabular-nums">
                            {Math.max(0, phaseItems.length - 1)}<span className="text-xs font-bold text-slate-400 ml-0.5">건</span>
                        </div>
                        <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5 truncate">
                            {phaseItems.length > 1 ? `첫 전환 ${formatYmKorean(phaseItems[1].startYm)}` : '분기점 추가 가능'}
                        </div>
                    </div>

                    <div className="px-3.5 py-3 rounded-xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800">
                        <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500 dark:text-slate-400">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                            <span>대출 완제 예정</span>
                        </div>
                        <div className="text-base sm:text-lg font-mono font-black text-slate-900 dark:text-white mt-1 tabular-nums">
                            {loanItems.filter(l => l.isPayoffKnown && l.endOffset <= horizonMonths).length}<span className="text-xs font-bold text-slate-400 ml-0.5">건</span>
                        </div>
                        <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5 truncate">
                            {loanItems.some(l => l.isPayoffKnown)
                                ? `최단 ${formatYmKorean(loanItems.filter(l => l.isPayoffKnown).sort((a, b) => a.endOffset - b.endOffset)[0].payoffYm)}`
                                : `보유 대출 ${loanItems.length}건`}
                        </div>
                    </div>

                    <div className="px-3.5 py-3 rounded-xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800">
                        <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500 dark:text-slate-400">
                            <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
                            <span>비정기 수입 · 지출</span>
                        </div>
                        <div className="text-base sm:text-lg font-mono font-black text-slate-900 dark:text-white mt-1 tabular-nums">
                            {cashEventItems.length}<span className="text-xs font-bold text-slate-400 ml-0.5">건</span>
                        </div>
                        <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5 truncate">
                            수입 {incomeEvents.length} · 지출 {expenseEvents.length}
                        </div>
                    </div>

                    <div className="px-3.5 py-3 rounded-xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800">
                        <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500 dark:text-slate-400">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                            <span>순자산 돌파</span>
                        </div>
                        <div className="text-base sm:text-lg font-mono font-black text-slate-900 dark:text-white mt-1 tabular-nums">
                            {milestoneItems.length}<span className="text-xs font-bold text-slate-400 ml-0.5">회</span>
                        </div>
                        <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5 truncate">
                            {milestoneItems.length > 0 ? `첫 돌파 ${formatYmKorean(milestoneItems[0].startYm)}` : '기간 내 돌파 없음'}
                        </div>
                    </div>
                </div>

                {/* 3. 2컬럼 스플릿 간트 타임라인 (Linear / Notion 스타일) */}
                <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                            <h4 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white">
                                향후 {horizonMonths / 12}년 구간별 진행 타임라인
                            </h4>
                            <div className="hidden sm:flex items-center gap-3 ml-2 text-[11px] text-slate-400 dark:text-slate-500">
                                <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-xs bg-indigo-500" />분기점</span>
                                <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-xs bg-emerald-500" />대출 상환</span>
                                <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-xs bg-blue-500" />수입</span>
                                <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-xs bg-rose-500" />지출</span>
                            </div>
                        </div>
                        <span className="text-[11px] text-slate-400 dark:text-slate-500 hidden md:inline">
                            행을 클릭하면 상세 내용을 확인할 수 있습니다
                        </span>
                    </div>

                    <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900/70 overflow-hidden divide-y divide-slate-100 dark:divide-slate-800/80">
                        {/* 타임라인 눈금 헤더 (좌측 라벨 | 우측 시간축) */}
                        <div className="flex flex-col md:flex-row bg-slate-50/90 dark:bg-slate-800/50 select-none">
                            <div className="hidden md:flex items-center px-4 py-2.5 md:w-[235px] lg:w-[265px] shrink-0 border-r border-slate-200/70 dark:border-slate-800 text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                                항목 · 상세
                            </div>
                            <div className="flex-1 px-3 py-2.5">
                                <div className="relative h-4 text-[10px] sm:text-[11px] font-mono font-bold text-slate-500 dark:text-slate-400">
                                    {rulerCheckpoints.map((pt, i) => {
                                        const isFirst = i === 0;
                                        const isLast = i === rulerCheckpoints.length - 1;
                                        return (
                                            <span
                                                key={i}
                                                style={{ left: `${pt.pct}%` }}
                                                className={`absolute top-0 whitespace-nowrap tabular-nums ${
                                                    isFirst
                                                        ? 'translate-x-0 text-blue-600 dark:text-blue-400 font-black'
                                                        : isLast
                                                            ? '-translate-x-full text-slate-700 dark:text-slate-200'
                                                            : '-translate-x-1/2'
                                                }`}
                                            >
                                                {pt.label}
                                            </span>
                                        );
                                    })}
                                </div>
                            </div>
                        </div>

                        {/* 그룹 1: 분기점 구간 */}
                        <div className="bg-slate-50/50 dark:bg-slate-800/25 px-4 py-1.5 flex items-center gap-2 text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                            <span className="w-1.5 h-1.5 rounded-full bg-indigo-500" />
                            <span>분기점 구간</span>
                        </div>
                        {visiblePhases.map((p) => {
                            const clampedStart = Math.max(0, Math.min(horizonMonths, p.startOffset));
                            const clampedEnd = Math.max(clampedStart, Math.min(horizonMonths, p.endOffset));
                            const leftPct = (clampedStart / horizonMonths) * 100;
                            const widthPct = Math.max(2, ((clampedEnd - clampedStart) / horizonMonths) * 100);
                            const clampedWidth = Math.min(100 - leftPct, widthPct);
                            const isSelected = activeItem?.id === p.id;
                            const rangeText = `${formatYmKorean(p.startYm)} ~ ${p.endOffset >= horizonMonths ? '계속' : formatYmKorean(p.endYm)}`;

                            return (
                                <div
                                    key={p.id}
                                    onClick={() => setActiveItem(isSelected ? null : p)}
                                    className={`flex flex-col md:flex-row md:items-center cursor-pointer transition-colors ${
                                        isSelected
                                            ? 'bg-indigo-50/60 dark:bg-indigo-950/30'
                                            : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/35'
                                    }`}
                                >
                                    <div className="px-4 pt-2.5 pb-1 md:py-2.5 md:w-[235px] lg:w-[265px] shrink-0 md:border-r md:border-slate-100 md:dark:border-slate-800/80 min-w-0">
                                        <div className="flex items-center justify-between md:block gap-2">
                                            <div className="text-xs font-bold text-slate-900 dark:text-white truncate">{p.title}</div>
                                            <div className="text-[10px] font-mono text-slate-400 dark:text-slate-500 truncate mt-0.5 tabular-nums">
                                                {rangeText}
                                            </div>
                                        </div>
                                    </div>
                                    <div className="flex-1 relative px-3 py-2.5 md:py-3 min-h-[38px] flex items-center">
                                        {renderGridLines()}
                                        <div className="relative w-full h-5 z-10">
                                            <div
                                                className="absolute top-0 bottom-0 rounded-md bg-indigo-500/85 dark:bg-indigo-500/80 hover:bg-indigo-600 transition-all flex items-center px-2 overflow-hidden shadow-2xs"
                                                style={{ left: `${leftPct}%`, width: `${clampedWidth}%` }}
                                                title={`${p.title} (${rangeText})`}
                                            >
                                                {clampedWidth >= 18 && (
                                                    <span className="text-[10px] font-mono font-bold text-white/95 truncate tabular-nums">
                                                        {rangeText}
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            );
                        })}

                        {/* 그룹 2: 대출 상환 및 완제 */}
                        <div className="bg-slate-50/50 dark:bg-slate-800/25 px-4 py-1.5 flex items-center gap-2 text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                            <span>대출 상환 · 완제</span>
                        </div>
                        {loanItems.length > 0 ? loanItems.map((loan) => {
                            const clampedStart = Math.max(0, Math.min(horizonMonths, loan.startOffset));
                            const clampedEnd = Math.max(clampedStart, Math.min(horizonMonths, loan.endOffset));
                            const leftPct = (clampedStart / horizonMonths) * 100;
                            const widthPct = Math.max(2, ((clampedEnd - clampedStart) / horizonMonths) * 100);
                            const clampedWidth = Math.min(100 - leftPct, widthPct);
                            const isFinishedWithinHorizon = loan.isPayoffKnown && loan.endOffset <= horizonMonths;
                            const isSelected = activeItem?.id === loan.id;

                            return (
                                <div
                                    key={loan.id}
                                    onClick={() => setActiveItem(isSelected ? null : loan)}
                                    className={`flex flex-col md:flex-row md:items-center cursor-pointer transition-colors ${
                                        isSelected
                                            ? 'bg-emerald-50/60 dark:bg-emerald-950/30'
                                            : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/35'
                                    }`}
                                >
                                    <div className="px-4 pt-2.5 pb-1 md:py-2.5 md:w-[235px] lg:w-[265px] shrink-0 md:border-r md:border-slate-100 md:dark:border-slate-800/80 min-w-0">
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="text-xs font-bold text-slate-900 dark:text-white truncate">{loan.title}</span>
                                            {isFinishedWithinHorizon && (
                                                <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 shrink-0 tabular-nums">
                                                    완제
                                                </span>
                                            )}
                                        </div>
                                        <div className="text-[10px] font-mono text-slate-400 dark:text-slate-500 truncate mt-0.5 tabular-nums">
                                            잔액 {formatNumber(loan.currentBalance, displayMode)}만 · 월 {formatNumber(loan.payment, displayMode)}만 ({loan.rate}%)
                                        </div>
                                    </div>
                                    <div className="flex-1 relative px-3 py-2.5 md:py-3 min-h-[38px] flex items-center">
                                        {renderGridLines()}
                                        <div className="relative w-full h-5 z-10 flex items-center">
                                            <div
                                                className={`absolute top-0 bottom-0 rounded-md transition-all flex items-center px-2 overflow-hidden ${
                                                    isFinishedWithinHorizon
                                                        ? 'bg-emerald-500/85 dark:bg-emerald-500/80'
                                                        : 'bg-slate-400/70 dark:bg-slate-600/80'
                                                }`}
                                                style={{ left: `${leftPct}%`, width: `${clampedWidth}%` }}
                                                title={loan.badge}
                                            >
                                                {clampedWidth >= 18 && (
                                                    <span className="text-[10px] font-mono font-bold text-white/95 truncate tabular-nums">
                                                        {isFinishedWithinHorizon ? `${formatYmKorean(loan.payoffYm)} 완제` : '만기 이후 지속'}
                                                    </span>
                                                )}
                                            </div>
                                            {isFinishedWithinHorizon && clampedWidth < 18 && (
                                                <span
                                                    className="absolute text-[10px] font-mono font-bold text-emerald-600 dark:text-emerald-400 whitespace-nowrap pl-1.5 tabular-nums"
                                                    style={{ left: `${Math.min(82, leftPct + clampedWidth)}%` }}
                                                >
                                                    {formatYmKorean(loan.payoffYm)} 완제
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            );
                        }) : (
                            <div className="px-4 py-3 text-xs text-slate-400 text-center">
                                등록된 대출 항목이 없습니다 (무차입 상태)
                            </div>
                        )}

                        {/* 그룹 3: 비정기 수입 · 지출 일정 */}
                        <div className="bg-slate-50/50 dark:bg-slate-800/25 px-4 py-1.5 flex items-center gap-2 text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                            <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                            <span>비정기 목돈 수입 · 지출</span>
                        </div>
                        {visibleCashEvents.length > 0 ? visibleCashEvents.map((ev) => {
                            const isInc = ev.eventType === 'income';
                            const clampedStart = Math.max(0, Math.min(horizonMonths, ev.startOffset));
                            const clampedEnd = Math.max(clampedStart, Math.min(horizonMonths, ev.endOffset));
                            const leftPct = (clampedStart / horizonMonths) * 100;
                            const widthPct = ev.isRange
                                ? Math.max(2.5, ((clampedEnd - clampedStart + 1) / horizonMonths) * 100)
                                : 0;
                            const clampedWidth = Math.min(100 - leftPct, widthPct);
                            const isSelected = activeItem?.id === ev.id;
                            const placeLabelLeft = leftPct > 72;

                            return (
                                <div
                                    key={ev.id}
                                    onClick={() => setActiveItem(isSelected ? null : ev)}
                                    className={`flex flex-col md:flex-row md:items-center cursor-pointer transition-colors ${
                                        isSelected
                                            ? (isInc ? 'bg-blue-50/60 dark:bg-blue-950/30' : 'bg-rose-50/60 dark:bg-rose-950/30')
                                            : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/35'
                                    }`}
                                >
                                    <div className="px-4 pt-2.5 pb-1 md:py-2.5 md:w-[235px] lg:w-[265px] shrink-0 md:border-r md:border-slate-100 md:dark:border-slate-800/80 min-w-0">
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="text-xs font-bold text-slate-900 dark:text-white truncate">{ev.title}</span>
                                            <span className={`text-[10px] font-mono font-bold shrink-0 tabular-nums ${
                                                isInc ? 'text-blue-600 dark:text-blue-400' : 'text-rose-500 dark:text-rose-400'
                                            }`}>
                                                {ev.badge}
                                            </span>
                                        </div>
                                        <div className="text-[10px] font-mono text-slate-400 dark:text-slate-500 truncate mt-0.5 tabular-nums">
                                            {formatYmKorean(ev.startYm)}{ev.isRange ? ` ~ ${formatYmKorean(ev.endYm)}` : ' 일시'}
                                        </div>
                                    </div>
                                    <div className="flex-1 relative px-3 py-2.5 md:py-3 min-h-[38px] flex items-center">
                                        {renderGridLines()}
                                        <div className="relative w-full h-5 z-10 flex items-center">
                                            {ev.isRange ? (
                                                <div
                                                    className={`absolute top-0 bottom-0 rounded-md flex items-center px-2 overflow-hidden ${
                                                        isInc ? 'bg-blue-500/85' : 'bg-rose-500/85'
                                                    }`}
                                                    style={{ left: `${leftPct}%`, width: `${clampedWidth}%` }}
                                                    title={ev.detail}
                                                >
                                                    {clampedWidth >= 14 && (
                                                        <span className="text-[10px] font-mono font-bold text-white truncate tabular-nums">
                                                            {ev.badge}
                                                        </span>
                                                    )}
                                                </div>
                                            ) : (
                                                <div
                                                    className="absolute top-1/2 -translate-y-1/2 flex items-center"
                                                    style={{ left: `${Math.min(98, leftPct)}%` }}
                                                    title={ev.detail}
                                                >
                                                    <span className={`w-2.5 h-2.5 rotate-45 rounded-[2px] -ml-1.25 shrink-0 ring-2 ring-white dark:ring-slate-900 ${
                                                        isInc ? 'bg-blue-500' : 'bg-rose-500'
                                                    }`} />
                                                    <span
                                                        className={`absolute whitespace-nowrap text-[10px] font-mono font-bold px-1.5 py-0.5 rounded tabular-nums ${
                                                            placeLabelLeft ? 'right-3' : 'left-3'
                                                        } ${
                                                            isInc
                                                                ? 'bg-blue-50 dark:bg-blue-950/70 text-blue-600 dark:text-blue-300'
                                                                : 'bg-rose-50 dark:bg-rose-950/70 text-rose-600 dark:text-rose-300'
                                                        }`}
                                                    >
                                                        {ev.badge}
                                                    </span>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            );
                        }) : (
                            <div className="px-4 py-3 text-xs text-slate-400 text-center">
                                조회 구간 내 예정된 비정기 수입·지출 이벤트가 없습니다.
                            </div>
                        )}
                    </div>

                    {/* 선택된 항목 인라인 상세 바 */}
                    {activeItem && (
                        <div className="px-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="space-y-0.5 min-w-0">
                                <div className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-2 flex-wrap">
                                    <span>{activeItem.title}</span>
                                    <span className="text-[11px] font-mono font-bold text-blue-600 dark:text-blue-400 tabular-nums">
                                        {activeItem.badge}
                                    </span>
                                </div>
                                <p className="text-xs text-slate-500 dark:text-slate-400">{activeItem.detail}</p>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                                {activeItem.category === 'phase' && activeItem.originalIdx !== null && onStartEditingPhase && (
                                    <button
                                        type="button"
                                        disabled={editingPhase !== null}
                                        onClick={() => onStartEditingPhase(activeItem.originalIdx)}
                                        className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-500 text-white text-xs font-bold disabled:opacity-50 cursor-pointer transition-colors"
                                    >
                                        분기점 편집
                                    </button>
                                )}
                                <button
                                    type="button"
                                    onClick={() => setActiveItem(null)}
                                    className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 text-slate-500 text-xs font-bold border border-slate-200 dark:border-slate-700 hover:text-slate-800 dark:hover:text-white cursor-pointer transition-colors"
                                >
                                    닫기
                                </button>
                            </div>
                        </div>
                    )}
                </div>

                {/* 4. 다가오는 주요 일정 (연대기순 카드 그리드) */}
                <div className="space-y-3.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                            <h4 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white">
                                다가오는 주요 재무 일정
                            </h4>
                            <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
                                현재 시점부터 시간순으로 정렬된 마일스톤입니다.
                            </p>
                        </div>

                        {/* 카테고리 필터 */}
                        <div className="flex flex-wrap items-center gap-1">
                            {[
                                { id: 'all', label: `전체 ${chronologicalRoadmap.length}` },
                                { id: 'phase', label: '분기점' },
                                { id: 'loan', label: '대출 완제' },
                                { id: 'event', label: '수입·지출' },
                                { id: 'milestone', label: '자산 돌파' }
                            ].map(f => (
                                <button
                                    key={f.id}
                                    type="button"
                                    onClick={() => setSelectedFilter(f.id)}
                                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                                        selectedFilter === f.id
                                            ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                                            : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                                    }`}
                                >
                                    {f.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    {visibleChrono.length > 0 ? (
                        <>
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                                {visibleChrono.map((item) => {
                                    const style = toneStyleMap[item.tone] || toneStyleMap.indigo;
                                    return (
                                        <div
                                            key={item.id}
                                            className="p-3.5 rounded-xl bg-white dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 transition-colors flex flex-col justify-between gap-2.5"
                                        >
                                            <div className="space-y-1.5">
                                                <div className="flex items-center justify-between gap-2">
                                                    <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${style.badge}`}>
                                                        {item.categoryLabel}
                                                    </span>
                                                    <span className="text-[11px] font-mono font-bold text-slate-500 dark:text-slate-400 tabular-nums">
                                                        {formatYmKorean(item.ym)} · {formatRelativeOffset(item.offset)}
                                                    </span>
                                                </div>
                                                <div className="text-xs sm:text-sm font-black text-slate-900 dark:text-white leading-snug">
                                                    {item.title}
                                                </div>
                                                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                                                    {item.subtitle}
                                                </p>
                                            </div>

                                            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                                                <span className={`font-mono font-black tabular-nums ${style.impact}`}>
                                                    {item.impactBadge}
                                                </span>
                                                {item.netWorth !== null && item.netWorth !== undefined ? (
                                                    <span className="text-[11px] font-mono text-slate-400 dark:text-slate-500 tabular-nums">
                                                        순자산 <b className="text-slate-700 dark:text-slate-200">{formatNumber(item.netWorth, displayMode)}만</b>
                                                    </span>
                                                ) : item.fallbackRightLabel ? (
                                                    <span className="text-[11px] text-slate-400 dark:text-slate-500">
                                                        {item.fallbackRightLabel}
                                                    </span>
                                                ) : null}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>

                            {hiddenChronoCount > 0 && (
                                <button
                                    type="button"
                                    onClick={() => setIsChronoExpanded(prev => !prev)}
                                    className="w-full py-2 rounded-xl bg-slate-100/80 hover:bg-slate-200/70 dark:bg-slate-800/70 dark:hover:bg-slate-800 text-xs font-bold text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
                                >
                                    {isChronoExpanded ? '주요 일정 6개만 보기' : `나머지 ${hiddenChronoCount}개 일정 더 보기 (전체 ${filteredRoadmap.length}개)`}
                                </button>
                            )}
                        </>
                    ) : (
                        <div className="py-8 text-center text-xs text-slate-400">
                            선택한 조건에 해당하는 미래 이벤트가 없습니다.
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
