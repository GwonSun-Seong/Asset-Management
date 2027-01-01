import React, { useState, useMemo, useEffect, useRef } from 'react';

const STORAGE_KEY = 'housing_compare_v2';

// 기본값: 거주 2년, 최근 경기권 아파트 연간 매매가 상승률 실데이터(KB부동산 2025년 경기 +1.43%) 기반 1.4%
const DEFAULT_INPUTS = {
    years: 2,
    investReturnRate: 6.0,
    jeonseDeposit: 35000,
    jeonseLoan: 20000,
    jeonseLoanRate: 3.7,
    jeonseTaxDeduction: true,
    wolseDeposit: 3000,
    monthlyRent: 130,
    wolseTaxCredit: true,
    buyPrice: 60000,
    mortgageLoan: 36000,
    mortgageRate: 3.9,
    mortgageTerm: 30,
    houseGrowthRate: 1.4,
    includeMovingFee: true
};

// 취득세율 (1주택 기준, 지방교육세 포함 근사치)
function calcAcquisitionTax(priceManwon) {
    if (priceManwon <= 0) return 0;
    let rate = 0.011; // 6억 이하 1.1%
    if (priceManwon > 90000) {
        rate = 0.033; // 9억 초과 3.3%
    } else if (priceManwon > 60000) {
        // 6억~9억 선형 구간 (1.1% ~ 3.3%)
        rate = ((priceManwon / 10000) * (2 / 3) - 3) / 100 * 1.1;
    }
    return Math.round(priceManwon * rate);
}

// 중개보수 (단순 법정 상한 근사: 매매 0.4~0.5%, 임대차 0.3~0.4%)
function calcBrokerageFee(priceManwon, isBuy) {
    if (priceManwon <= 0) return 0;
    const rate = isBuy
        ? (priceManwon >= 90000 ? 0.005 : 0.004)
        : (priceManwon >= 60000 ? 0.004 : 0.003);
    return Math.round(priceManwon * rate);
}

// 원리금균등 월 납입액
function calcMonthlyMortgage(loanManwon, annualRatePct, termYears) {
    if (loanManwon <= 0 || termYears <= 0) return 0;
    const n = termYears * 12;
    const r = (annualRatePct / 100) / 12;
    if (r <= 0) return loanManwon / n;
    return (loanManwon * r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1);
}

// M개월 후 주담대 잔액
function calcRemainingMortgage(loanManwon, annualRatePct, termYears, elapsedMonths) {
    if (loanManwon <= 0 || termYears <= 0) return 0;
    const n = termYears * 12;
    if (elapsedMonths >= n) return 0;
    const r = (annualRatePct / 100) / 12;
    if (r <= 0) return loanManwon * (1 - elapsedMonths / n);
    return loanManwon * (Math.pow(1 + r, n) - Math.pow(1 + r, elapsedMonths)) / (Math.pow(1 + r, n) - 1);
}

function formatWonMan(val) {
    const abs = Math.abs(Math.round(val));
    const sign = val < 0 ? '-' : '';
    if (abs >= 10000) {
        const eok = Math.floor(abs / 10000);
        const man = abs % 10000;
        return man > 0 ? `${sign}${eok}억 ${man.toLocaleString()}만` : `${sign}${eok}억`;
    }
    return `${sign}${abs.toLocaleString()}만`;
}

export default function HousingCompareCalculator({
    currentAppData = null,
    currentCalculation = null,
    addToast = null,
    onUpdateAppDataField = null
}) {
    const [inputs, setInputs] = useState(() => {
        if (currentAppData?.housingCompareConfig && typeof currentAppData.housingCompareConfig === 'object') {
            return { ...DEFAULT_INPUTS, ...currentAppData.housingCompareConfig };
        }
        try {
            const saved = localStorage.getItem(STORAGE_KEY);
            if (saved) return { ...DEFAULT_INPUTS, ...JSON.parse(saved) };
        } catch {}
        return { ...DEFAULT_INPUTS };
    });

    const hasHydratedFromDbRef = useRef(!!currentAppData?.housingCompareConfig);
    const saveTimerRef = useRef(null);
    const lastSavedJsonRef = useRef(JSON.stringify(currentAppData?.housingCompareConfig || null));

    // 클라우드 DB 로드 후 저장된 설정이 있으면 1회 동기화
    useEffect(() => {
        const dbCfg = currentAppData?.housingCompareConfig;
        if (!dbCfg || typeof dbCfg !== 'object') return;
        const dbJson = JSON.stringify(dbCfg);
        if (!hasHydratedFromDbRef.current && dbJson !== lastSavedJsonRef.current) {
            hasHydratedFromDbRef.current = true;
            lastSavedJsonRef.current = dbJson;
            setInputs({ ...DEFAULT_INPUTS, ...dbCfg });
        }
    }, [currentAppData?.housingCompareConfig]);

    // localStorage 즉시 저장 + DB(appData.housingCompareConfig) 디바운스 자동 저장
    useEffect(() => {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(inputs));
        } catch {}
        if (!onUpdateAppDataField) return;
        const nextJson = JSON.stringify(inputs);
        if (nextJson === lastSavedJsonRef.current) return;

        if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
        saveTimerRef.current = setTimeout(() => {
            lastSavedJsonRef.current = nextJson;
            onUpdateAppDataField('housingCompareConfig', inputs);
        }, 450);

        return () => {
            if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
        };
    }, [inputs, onUpdateAppDataField]);

    const updateField = (key, val) => {
        setInputs(prev => ({ ...prev, [key]: val }));
    };

    const handleResetDefaults = () => {
        setInputs({ ...DEFAULT_INPUTS });
        if (addToast) addToast('기본값(거주 2년 · 경기권 연 +1.4%)으로 초기화했습니다.', 'info');
    };

    // 동일 출발 자본 기준 월별 현금흐름·기회비용 시뮬레이션
    const result = useMemo(() => {
        const years = Math.max(1, Math.min(20, Number(inputs.years) || 5));
        const rAnnual = (Number(inputs.investReturnRate) || 0) / 100;
        const rMonthly = Math.pow(1 + rAnnual, 1 / 12) - 1;

        const jeonseDeposit = Math.max(0, Number(inputs.jeonseDeposit) || 0);
        const jeonseLoan = Math.min(jeonseDeposit, Math.max(0, Number(inputs.jeonseLoan) || 0));
        const jeonseLoanRate = Math.max(0, Number(inputs.jeonseLoanRate) || 0);

        const wolseDeposit = Math.max(0, Number(inputs.wolseDeposit) || 0);
        const monthlyRent = Math.max(0, Number(inputs.monthlyRent) || 0);

        const buyPrice = Math.max(0, Number(inputs.buyPrice) || 0);
        const mortgageLoan = Math.min(buyPrice, Math.max(0, Number(inputs.mortgageLoan) || 0));
        const mortgageRate = Math.max(0, Number(inputs.mortgageRate) || 0);
        const mortgageTerm = Math.max(5, Math.min(40, Number(inputs.mortgageTerm) || 30));
        const houseGrowthRate = (Number(inputs.houseGrowthRate) || 0) / 100;

        // 초기 부대비용
        const jeonseBrokerage = calcBrokerageFee(jeonseDeposit, false);
        const jeonseGuarantee = Math.round(jeonseLoan * 0.0012 * 2); // 보증보험 근사(2년 기준)
        const jeonseUpfront = jeonseBrokerage + jeonseGuarantee + (inputs.includeMovingFee ? 150 : 0);

        const wolseConverted = wolseDeposit + monthlyRent * 100;
        const wolseUpfront = calcBrokerageFee(wolseConverted, false) + (inputs.includeMovingFee ? 150 : 0);

        const acqTax = calcAcquisitionTax(buyPrice);
        const buyBrokerage = calcBrokerageFee(buyPrice, true);
        const buyUpfront = acqTax + buyBrokerage + (inputs.includeMovingFee ? 200 : 0);

        const jeonseEquity = Math.max(0, jeonseDeposit - jeonseLoan) + jeonseUpfront;
        const wolseEquity = wolseDeposit + wolseUpfront;
        const buyEquity = Math.max(0, buyPrice - mortgageLoan) + buyUpfront;

        // 공정 비교용 동일 시작 자본 (현재 순자산과 각 옵션 최대 필요자기자본 중 큰 값)
        const myNet = Math.max(0, Number(currentCalculation?.currentNet) || 0);
        const baseCapital = Math.max(myNet, jeonseEquity, wolseEquity, buyEquity, 10000);

        // 월별 현금유출
        const annualJeonseInterest = jeonseLoan * (jeonseLoanRate / 100);
        // 전세대출(주택임차차입금) 원리금 상환액 40% 소득공제 (연 400만 한도, 지방소득세 포함 한계세율 16.5% 기준 환급 추정)
        const jeonseDeductionAmt = inputs.jeonseTaxDeduction !== false ? Math.min(annualJeonseInterest * 0.4, 400) : 0;
        const annualJeonseTaxBenefit = jeonseDeductionAmt * 0.165;
        const jeonseMonthlyOut = Math.max(0, (annualJeonseInterest - annualJeonseTaxBenefit) / 12);
        const annualWolseTaxBenefit = inputs.wolseTaxCredit ? Math.min(monthlyRent * 12, 1000) * 0.15 : 0;
        const wolseMonthlyOut = Math.max(0, monthlyRent - annualWolseTaxBenefit / 12);
        const mortgageMonthlyPay = calcMonthlyMortgage(mortgageLoan, mortgageRate, mortgageTerm);
        const annualHoldingTax = buyPrice * 0.0018; // 재산세 등 연간 보유세 근사 (0.18%)
        const buyMonthlyOut = mortgageMonthlyPay + annualHoldingTax / 12;

        // 1년~maxYears(최대 15년 또는 선택연차)까지 연도별 순자산 시뮬레이션
        const maxHorizon = Math.max(years, 10);
        const yearlySeries = [];

        let jCash = baseCapital - jeonseEquity;
        let wCash = baseCapital - wolseEquity;
        let bCash = baseCapital - buyEquity;
        let baseNoHousing = baseCapital;

        let jInterestTotal = 0;
        let wRentTotal = 0;
        let bInterestTotal = 0;
        let bHoldingTaxTotal = 0;
        let prevRemMortgage = mortgageLoan;

        let snapAtYears = null;

        for (let m = 1; m <= maxHorizon * 12; m++) {
            baseNoHousing = baseNoHousing * (1 + rMonthly);

            jCash = jCash * (1 + rMonthly) - jeonseMonthlyOut;
            wCash = wCash * (1 + rMonthly) - wolseMonthlyOut;
            bCash = bCash * (1 + rMonthly) - buyMonthlyOut;

            const remM = calcRemainingMortgage(mortgageLoan, mortgageRate, mortgageTerm, m);
            const principalPaid = Math.max(0, prevRemMortgage - remM);
            const interestPaid = Math.max(0, mortgageMonthlyPay - principalPaid);
            prevRemMortgage = remM;

            if (m <= years * 12) {
                jInterestTotal += jeonseMonthlyOut;
                wRentTotal += wolseMonthlyOut;
                bInterestTotal += interestPaid;
                bHoldingTaxTotal += annualHoldingTax / 12;
            }

            if (m % 12 === 0) {
                const yr = m / 12;
                const futureHouse = buyPrice * Math.pow(1 + houseGrowthRate, yr);
                const sellBrokerage = calcBrokerageFee(futureHouse, true);

                const jNet = jCash + jeonseDeposit - jeonseLoan;
                const wNet = wCash + wolseDeposit;
                const bNet = bCash + futureHouse - remM - sellBrokerage;

                const jCost = baseNoHousing - jNet;
                const wCost = baseNoHousing - wNet;
                const bCost = baseNoHousing - bNet;

                const point = {
                    year: yr,
                    jeonseNet: Math.round(jNet),
                    wolseNet: Math.round(wNet),
                    buyNet: Math.round(bNet),
                    jeonseCost: Math.round(jCost),
                    wolseCost: Math.round(wCost),
                    buyCost: Math.round(bCost),
                    futureHouse: Math.round(futureHouse),
                    remMortgage: Math.round(remM),
                    sellBrokerage
                };
                yearlySeries.push(point);
                if (yr === years) snapAtYears = point;
            }
        }

        // 매매가 전세·월세를 이기기 위한 최소 연평균 집값 상승률(손익분기 상승률) 역산
        const bestRentNetAtY = Math.max(snapAtYears.jeonseNet, snapAtYears.wolseNet);
        // bNet = bCashAtY + buyPrice*(1+g)^Y*(1 - sellRate) - remM_Y >= bestRentNetAtY
        const sellRate = buyPrice >= 90000 ? 0.005 : 0.004;
        const bCashAtY = snapAtYears.buyNet - snapAtYears.futureHouse + snapAtYears.remMortgage + snapAtYears.sellBrokerage;
        const neededHouseValue = (bestRentNetAtY - bCashAtY + snapAtYears.remMortgage) / (1 - sellRate);
        const breakEvenGrowthPct = buyPrice > 0 && neededHouseValue > 0
            ? (Math.pow(neededHouseValue / buyPrice, 1 / years) - 1) * 100
            : 0;

        // 손익분기 연차 (매매가 전세/월세를 역전하는 첫 연차)
        const buyWinsYear = yearlySeries.find(p => p.buyNet >= p.jeonseNet && p.buyNet >= p.wolseNet)?.year || null;

        const options = [
            {
                id: 'jeonse',
                name: '전세',
                badgeColor: 'bg-emerald-500',
                textColor: 'text-emerald-600 dark:text-emerald-400',
                bgLight: 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/60',
                netWorth: snapAtYears.jeonseNet,
                totalCost: snapAtYears.jeonseCost,
                monthlyAvgCost: Math.round(snapAtYears.jeonseCost / (years * 12)),
                monthlyCashOut: Math.round(jeonseMonthlyOut),
                requiredEquity: Math.round(jeonseEquity),
                breakdown: [
                    { label: '초기 부대비용(복비·보증 등)', value: jeonseUpfront },
                    { label: `${years}년 대출이자 합계`, value: Math.round(jInterestTotal) },
                    { label: '자기자본·현금 기회비용', value: Math.round(snapAtYears.jeonseCost - jeonseUpfront - jInterestTotal) }
                ]
            },
            {
                id: 'wolse',
                name: '월세',
                badgeColor: 'bg-amber-500',
                textColor: 'text-amber-600 dark:text-amber-400',
                bgLight: 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800/60',
                netWorth: snapAtYears.wolseNet,
                totalCost: snapAtYears.wolseCost,
                monthlyAvgCost: Math.round(snapAtYears.wolseCost / (years * 12)),
                monthlyCashOut: Math.round(wolseMonthlyOut),
                requiredEquity: Math.round(wolseEquity),
                breakdown: [
                    { label: '초기 부대비용(복비·이사)', value: wolseUpfront },
                    { label: `${years}년 누적 월세(공제 반영)`, value: Math.round(wRentTotal) },
                    { label: '보증금·월세 기회비용', value: Math.round(snapAtYears.wolseCost - wolseUpfront - wRentTotal) }
                ]
            },
            {
                id: 'buy',
                name: '매매',
                badgeColor: 'bg-indigo-600',
                textColor: 'text-indigo-600 dark:text-indigo-400',
                bgLight: 'bg-indigo-50 dark:bg-indigo-950/30 border-indigo-200 dark:border-indigo-800/60',
                netWorth: snapAtYears.buyNet,
                totalCost: snapAtYears.buyCost,
                monthlyAvgCost: Math.round(snapAtYears.buyCost / (years * 12)),
                monthlyCashOut: Math.round(buyMonthlyOut),
                requiredEquity: Math.round(buyEquity),
                breakdown: [
                    { label: '취득세·매입/매도 부대비용', value: buyUpfront + snapAtYears.sellBrokerage },
                    { label: `${years}년 대출이자 + 보유세`, value: Math.round(bInterestTotal + bHoldingTaxTotal) },
                    { label: `집값 상승분 (연 ${inputs.houseGrowthRate}%)`, value: -Math.round(snapAtYears.futureHouse - buyPrice) }
                ]
            }
        ];

        const ranked = [...options].sort((a, b) => a.totalCost - b.totalCost);
        const winner = ranked[0];
        const runnerUp = ranked[1];
        const gapToSecond = runnerUp.totalCost - winner.totalCost;

        return {
            years,
            baseCapital: Math.round(baseCapital),
            options,
            winner,
            runnerUp,
            gapToSecond,
            yearlySeries,
            breakEvenGrowthPct,
            buyWinsYear,
            acqTax,
            mortgageMonthlyPay: Math.round(mortgageMonthlyPay)
        };
    }, [inputs, currentCalculation?.currentNet]);

    // SVG 차트 계산 (3개 카드 높이와 자연스럽게 맞춘 비율)
    const chartSvg = useMemo(() => {
        const series = result.yearlySeries;
        if (!series || series.length === 0) return null;
        const W = 420;
        const H = 225;
        const padL = 54;
        const padR = 14;
        const padT = 16;
        const padB = 24;

        const allVals = series.flatMap(p => [p.jeonseCost, p.wolseCost, p.buyCost]);
        const minV = Math.min(...allVals, 0);
        const maxV = Math.max(...allVals, 1000);
        const range = Math.max(100, maxV - minV);

        const xOf = (idx) => padL + (idx / Math.max(1, series.length - 1)) * (W - padL - padR);
        const yOf = (val) => padT + (1 - (val - minV) / range) * (H - padT - padB);

        const makePath = (key) => series.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${xOf(idx).toFixed(1)} ${yOf(p[key]).toFixed(1)}`).join(' ');

        const yTicks = [0, 0.25, 0.5, 0.75, 1].map(t => {
            const v = minV + t * range;
            return { y: yOf(v), label: formatWonMan(v) };
        });

        const selectedIdx = series.findIndex(p => p.year === result.years);

        return {
            W, H, padL, padR, padT, padB,
            yTicks,
            xOf,
            yOf,
            selectedIdx,
            zeroY: minV < 0 && maxV > 0 ? yOf(0) : null,
            paths: {
                jeonse: makePath('jeonseCost'),
                wolse: makePath('wolseCost'),
                buy: makePath('buyCost')
            }
        };
    }, [result]);

    return (
        <div className="space-y-4">
            {/* 상단 헤더 + 핵심 결론 배너 */}
            <div className="bg-white dark:bg-slate-850 rounded-3xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-3.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                        <div className="flex items-center gap-2">
                            <span className="text-xl">🏠</span>
                            <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white tracking-tight">
                                전세 vs 월세 vs 매매 손익분기 계산기
                            </h2>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            동일 자본 기준 보증금·자기자본 기회비용(투자수익률), 대출이자, 취득·보유세, 집값 상승률을 반영해 실질 주거비용을 비교합니다.
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={handleResetDefaults}
                        className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[11px] font-bold text-slate-600 dark:text-slate-300 transition-colors cursor-pointer shrink-0 self-start sm:self-center"
                    >
                        기본값 초기화
                    </button>
                </div>

                {/* 핵심 결론 배너 */}
                <div className={`p-4 rounded-2xl border ${result.winner.bgLight} flex flex-col lg:flex-row lg:items-center justify-between gap-3`}>
                    <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                            <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-black text-white ${result.winner.badgeColor}`}>
                                {result.years}년 거주 최적 선택
                            </span>
                            <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                                2위({result.runnerUp.name}) 대비 <strong className="text-slate-900 dark:text-white">{formatWonMan(result.gapToSecond)}원 유리</strong>
                            </span>
                        </div>
                        <div className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
                            <span className={result.winner.textColor}>{result.winner.name}</span>가 가장 유리합니다
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-300 font-medium">
                            {result.years}년 실질 주거비용 <strong className="tabular-nums">{formatWonMan(result.winner.totalCost)}원</strong>
                            {' '}(월 환산 <strong className="tabular-nums">{formatWonMan(result.winner.monthlyAvgCost)}원</strong>)
                        </p>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 shrink-0">
                        <div className="px-3.5 py-2.5 rounded-xl bg-white/85 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-700/70">
                            <div className="text-[10px] font-bold text-slate-400">매매 손익분기 집값 상승률</div>
                            <div className="text-base font-black text-indigo-600 dark:text-indigo-400 tabular-nums mt-0.5">
                                연 {result.breakEvenGrowthPct >= 0 ? '+' : ''}{result.breakEvenGrowthPct.toFixed(2)}%
                            </div>
                            <div className="text-[10px] text-slate-500 dark:text-slate-400">이 이상 오르면 매매 승</div>
                        </div>
                        <div className="px-3.5 py-2.5 rounded-xl bg-white/85 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-700/70">
                            <div className="text-[10px] font-bold text-slate-400">매매 역전 시점</div>
                            <div className="text-base font-black text-slate-900 dark:text-white tabular-nums mt-0.5">
                                {result.buyWinsYear ? `${result.buyWinsYear}년차부터` : '10년 내 미역전'}
                            </div>
                            <div className="text-[10px] text-slate-500 dark:text-slate-400">현재 상승률 연 {inputs.houseGrowthRate}% 기준</div>
                        </div>
                    </div>
                </div>
            </div>

            {/* 공통 슬라이더 3카드 */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="bg-white dark:bg-slate-850 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 space-y-2">
                    <div className="flex items-center justify-between">
                        <label className="text-xs font-bold text-slate-600 dark:text-slate-300">거주 예정 기간</label>
                        <span className="text-sm font-black text-indigo-600 dark:text-indigo-400 tabular-nums">{inputs.years}년</span>
                    </div>
                    <input
                        type="range"
                        min="1"
                        max="15"
                        step="1"
                        value={inputs.years}
                        onChange={(e) => updateField('years', Number(e.target.value))}
                        className="w-full accent-indigo-600 cursor-pointer"
                    />
                    <div className="flex justify-between text-[10px] text-slate-400 font-semibold">
                        <span>1년</span><span>5년</span><span>10년</span><span>15년</span>
                    </div>
                </div>

                <div className="bg-white dark:bg-slate-850 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 space-y-2">
                    <div className="flex items-center justify-between">
                        <label className="text-xs font-bold text-slate-600 dark:text-slate-300">여유자금 투자수익률 (기회비용)</label>
                        <span className="text-sm font-black text-emerald-600 dark:text-emerald-400 tabular-nums">연 {Number(inputs.investReturnRate).toFixed(1)}%</span>
                    </div>
                    <input
                        type="range"
                        min="0"
                        max="12"
                        step="0.5"
                        value={inputs.investReturnRate}
                        onChange={(e) => updateField('investReturnRate', Number(e.target.value))}
                        className="w-full accent-emerald-600 cursor-pointer"
                    />
                    <div className="flex justify-between text-[10px] text-slate-400 font-semibold">
                        <span>0%</span><span>예금 3%</span><span>지수 7%</span><span>12%</span>
                    </div>
                </div>

                <div className="bg-white dark:bg-slate-850 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 space-y-2">
                    <div className="flex items-center justify-between">
                        <label className="text-xs font-bold text-slate-600 dark:text-slate-300">연평균 집값 상승률 가정</label>
                        <span className={`text-sm font-black tabular-nums ${Number(inputs.houseGrowthRate) >= 0 ? 'text-rose-500' : 'text-blue-500'}`}>
                            연 {Number(inputs.houseGrowthRate) >= 0 ? '+' : ''}{Number(inputs.houseGrowthRate).toFixed(1)}%
                        </span>
                    </div>
                    <input
                        type="range"
                        min="-4"
                        max="8"
                        step="0.1"
                        value={inputs.houseGrowthRate}
                        onChange={(e) => updateField('houseGrowthRate', Number(e.target.value))}
                        className="w-full accent-rose-500 cursor-pointer"
                    />
                    <div className="flex justify-between text-[10px] text-slate-400 font-semibold">
                        <span>-4%</span><span>보합 0%</span><span>경기 최근 1.4%</span><span>+8%</span>
                    </div>
                </div>
            </div>

            {/* 전세 · 월세 · 매매 (동일 리듬·높이 정렬) + 맨 우측 그래프 */}
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-[1fr_1fr_1fr_1.35fr] gap-3 items-stretch">
                {/* 전세 카드 */}
                <div className={`bg-white dark:bg-slate-850 rounded-2xl p-4 border-2 transition-all flex flex-col gap-3 ${result.winner.id === 'jeonse' ? 'border-emerald-400 dark:border-emerald-600 shadow-md' : 'border-slate-200/80 dark:border-slate-800'}`}>
                    <div className="flex items-center justify-between h-6">
                        <div className="flex items-center gap-2">
                            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>
                            <h3 className="font-black text-sm text-slate-900 dark:text-white">전세</h3>
                        </div>
                        {result.winner.id === 'jeonse' && (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-500 text-white text-[9px] font-black">BEST</span>
                        )}
                    </div>

                    {/* 입력부 (3단 고정 리듬) */}
                    <div className="space-y-2 text-xs">
                        <div>
                            <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">전세 보증금 (만원)</label>
                            <input type="number" value={inputs.jeonseDeposit} onChange={(e) => updateField('jeonseDeposit', Number(e.target.value))} className="mt-1 w-full px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-bold text-slate-900 dark:text-white tabular-nums" />
                        </div>
                        <div className="grid grid-cols-2 gap-1.5">
                            <div>
                                <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">대출 (만)</label>
                                <input type="number" value={inputs.jeonseLoan} onChange={(e) => updateField('jeonseLoan', Number(e.target.value))} className="mt-1 w-full px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-bold text-slate-900 dark:text-white tabular-nums" />
                            </div>
                            <div>
                                <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">금리 (연%)</label>
                                <input type="number" step="0.1" value={inputs.jeonseLoanRate} onChange={(e) => updateField('jeonseLoanRate', Number(e.target.value))} className="mt-1 w-full px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-bold text-slate-900 dark:text-white tabular-nums" />
                            </div>
                        </div>
                        <label className="flex items-center gap-1.5 text-[11px] font-bold text-slate-600 dark:text-slate-300 cursor-pointer h-5">
                            <input
                                type="checkbox"
                                checked={inputs.jeonseTaxDeduction !== false}
                                onChange={(e) => updateField('jeonseTaxDeduction', e.target.checked)}
                                className="rounded border-slate-300 text-emerald-500"
                            />
                            <span className="truncate">전세대출 소득공제 (40%, 400만)</span>
                        </label>
                    </div>

                    {/* 핵심 요약 박스 */}
                    <div className="p-3 rounded-xl bg-emerald-50/55 dark:bg-emerald-950/25 border border-emerald-100 dark:border-emerald-900/50 space-y-1">
                        <div className="flex items-baseline justify-between gap-1">
                            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">{result.years}년 실질비용</span>
                            <span className="text-base font-black text-emerald-600 dark:text-emerald-400 tabular-nums">{formatWonMan(result.options[0].totalCost)}원</span>
                        </div>
                        <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-400">
                            <span>월 현금유출</span>
                            <span className="font-bold text-slate-800 dark:text-slate-200 tabular-nums">{result.options[0].monthlyCashOut.toLocaleString()}만/월</span>
                        </div>
                        <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-400">
                            <span>필요 자기자본</span>
                            <span className="font-bold text-slate-800 dark:text-slate-200 tabular-nums">{formatWonMan(result.options[0].requiredEquity)}원</span>
                        </div>
                    </div>

                    {/* 세부 내역 3줄 */}
                    <div className="pt-1 space-y-1 mt-auto">
                        {result.options[0].breakdown.map((b, i) => (
                            <div key={i} className="flex justify-between text-[11px] gap-1">
                                <span className="text-slate-400 truncate">{b.label}</span>
                                <span className="font-semibold text-slate-700 dark:text-slate-300 tabular-nums shrink-0">{formatWonMan(b.value)}</span>
                            </div>
                        ))}
                    </div>
                </div>

                {/* 월세 카드 */}
                <div className={`bg-white dark:bg-slate-850 rounded-2xl p-4 border-2 transition-all flex flex-col gap-3 ${result.winner.id === 'wolse' ? 'border-amber-400 dark:border-amber-600 shadow-md' : 'border-slate-200/80 dark:border-slate-800'}`}>
                    <div className="flex items-center justify-between h-6">
                        <div className="flex items-center gap-2">
                            <span className="w-2.5 h-2.5 rounded-full bg-amber-500"></span>
                            <h3 className="font-black text-sm text-slate-900 dark:text-white">월세</h3>
                        </div>
                        {result.winner.id === 'wolse' && (
                            <span className="px-2 py-0.5 rounded-full bg-amber-500 text-white text-[9px] font-black">BEST</span>
                        )}
                    </div>

                    {/* 입력부 (3단 고정 리듬) */}
                    <div className="space-y-2 text-xs">
                        <div>
                            <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">월세 보증금 (만원)</label>
                            <input type="number" value={inputs.wolseDeposit} onChange={(e) => updateField('wolseDeposit', Number(e.target.value))} className="mt-1 w-full px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-bold text-slate-900 dark:text-white tabular-nums" />
                        </div>
                        <div>
                            <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">월세 (만원/월)</label>
                            <input type="number" value={inputs.monthlyRent} onChange={(e) => updateField('monthlyRent', Number(e.target.value))} className="mt-1 w-full px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-bold text-slate-900 dark:text-white tabular-nums" />
                        </div>
                        <label className="flex items-center gap-1.5 text-[11px] font-bold text-slate-600 dark:text-slate-300 cursor-pointer h-5">
                            <input
                                type="checkbox"
                                checked={!!inputs.wolseTaxCredit}
                                onChange={(e) => updateField('wolseTaxCredit', e.target.checked)}
                                className="rounded border-slate-300 text-amber-500"
                            />
                            <span className="truncate">월세 세액공제 (연 1,000만 15%)</span>
                        </label>
                    </div>

                    {/* 핵심 요약 박스 */}
                    <div className="p-3 rounded-xl bg-amber-50/55 dark:bg-amber-950/25 border border-amber-100 dark:border-amber-900/50 space-y-1">
                        <div className="flex items-baseline justify-between gap-1">
                            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">{result.years}년 실질비용</span>
                            <span className="text-base font-black text-amber-600 dark:text-amber-400 tabular-nums">{formatWonMan(result.options[1].totalCost)}원</span>
                        </div>
                        <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-400">
                            <span>월 실질 현금유출</span>
                            <span className="font-bold text-slate-800 dark:text-slate-200 tabular-nums">{result.options[1].monthlyCashOut.toLocaleString()}만/월</span>
                        </div>
                        <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-400">
                            <span>필요 자기자본</span>
                            <span className="font-bold text-slate-800 dark:text-slate-200 tabular-nums">{formatWonMan(result.options[1].requiredEquity)}원</span>
                        </div>
                    </div>

                    {/* 세부 내역 3줄 */}
                    <div className="pt-1 space-y-1 mt-auto">
                        {result.options[1].breakdown.map((b, i) => (
                            <div key={i} className="flex justify-between text-[11px] gap-1">
                                <span className="text-slate-400 truncate">{b.label}</span>
                                <span className="font-semibold text-slate-700 dark:text-slate-300 tabular-nums shrink-0">{formatWonMan(b.value)}</span>
                            </div>
                        ))}
                    </div>
                </div>

                {/* 매매 카드 */}
                <div className={`bg-white dark:bg-slate-850 rounded-2xl p-4 border-2 transition-all flex flex-col gap-3 ${result.winner.id === 'buy' ? 'border-indigo-500 dark:border-indigo-500 shadow-md' : 'border-slate-200/80 dark:border-slate-800'}`}>
                    <div className="flex items-center justify-between h-6">
                        <div className="flex items-center gap-2">
                            <span className="w-2.5 h-2.5 rounded-full bg-indigo-600"></span>
                            <h3 className="font-black text-sm text-slate-900 dark:text-white">매매</h3>
                        </div>
                        {result.winner.id === 'buy' && (
                            <span className="px-2 py-0.5 rounded-full bg-indigo-600 text-white text-[9px] font-black">BEST</span>
                        )}
                    </div>

                    {/* 입력부 (3단 고정 리듬) */}
                    <div className="space-y-2 text-xs">
                        <div>
                            <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">매매가 (만) · 취득세 약 {formatWonMan(result.acqTax)}</label>
                            <input type="number" value={inputs.buyPrice} onChange={(e) => updateField('buyPrice', Number(e.target.value))} className="mt-1 w-full px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-bold text-slate-900 dark:text-white tabular-nums" />
                        </div>
                        <div className="grid grid-cols-3 gap-1.5">
                            <div>
                                <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">대출</label>
                                <input type="number" value={inputs.mortgageLoan} onChange={(e) => updateField('mortgageLoan', Number(e.target.value))} className="mt-1 w-full px-2 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-bold text-slate-900 dark:text-white tabular-nums" />
                            </div>
                            <div>
                                <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">금리%</label>
                                <input type="number" step="0.1" value={inputs.mortgageRate} onChange={(e) => updateField('mortgageRate', Number(e.target.value))} className="mt-1 w-full px-2 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-bold text-slate-900 dark:text-white tabular-nums" />
                            </div>
                            <div>
                                <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">만기년</label>
                                <input type="number" value={inputs.mortgageTerm} onChange={(e) => updateField('mortgageTerm', Number(e.target.value))} className="mt-1 w-full px-2 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-bold text-slate-900 dark:text-white tabular-nums" />
                            </div>
                        </div>
                        <div className="flex items-center text-[11px] font-semibold text-slate-400 h-5 truncate">
                            원리금균등 상환 · 연 보유세 0.18% 반영
                        </div>
                    </div>

                    {/* 핵심 요약 박스 */}
                    <div className="p-3 rounded-xl bg-indigo-50/55 dark:bg-indigo-950/25 border border-indigo-100 dark:border-indigo-900/50 space-y-1">
                        <div className="flex items-baseline justify-between gap-1">
                            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">{result.years}년 실질비용</span>
                            <span className="text-base font-black text-indigo-600 dark:text-indigo-400 tabular-nums">
                                {result.options[2].totalCost < 0 ? `${formatWonMan(Math.abs(result.options[2].totalCost))}원 순익` : `${formatWonMan(result.options[2].totalCost)}원`}
                            </span>
                        </div>
                        <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-400">
                            <span>월 현금유출</span>
                            <span className="font-bold text-slate-800 dark:text-slate-200 tabular-nums">{result.options[2].monthlyCashOut.toLocaleString()}만/월</span>
                        </div>
                        <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-400">
                            <span>필요 자기자본</span>
                            <span className="font-bold text-slate-800 dark:text-slate-200 tabular-nums">{formatWonMan(result.options[2].requiredEquity)}원</span>
                        </div>
                    </div>

                    {/* 세부 내역 3줄 */}
                    <div className="pt-1 space-y-1 mt-auto">
                        {result.options[2].breakdown.map((b, i) => (
                            <div key={i} className="flex justify-between text-[11px] gap-1">
                                <span className="text-slate-400 truncate">{b.label}</span>
                                <span className={`font-semibold tabular-nums shrink-0 ${b.value < 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-700 dark:text-slate-300'}`}>{formatWonMan(b.value)}</span>
                            </div>
                        ))}
                    </div>
                </div>

                {/* 맨 우측: 연차별 실질 누적 주거비용 비교 그래프 */}
                {chartSvg && (
                    <div className="bg-white dark:bg-slate-850 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col justify-between gap-2">
                        <div className="space-y-1">
                            <div className="flex items-center justify-between gap-2 h-6">
                                <h3 className="text-sm font-black text-slate-900 dark:text-white">연차별 누적 실질 주거비용</h3>
                                <div className="flex items-center gap-2 text-[10px] font-bold shrink-0">
                                    <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400"><span className="w-2 h-1 rounded bg-emerald-500 inline-block"></span>전세</span>
                                    <span className="flex items-center gap-1 text-amber-600 dark:text-amber-400"><span className="w-2 h-1 rounded bg-amber-500 inline-block"></span>월세</span>
                                    <span className="flex items-center gap-1 text-indigo-600 dark:text-indigo-400"><span className="w-2 h-1 rounded bg-indigo-600 inline-block"></span>매매</span>
                                </div>
                            </div>
                            <p className="text-[10px] text-slate-400">낮을수록 유리 · 0원 미만은 집값 상승으로 순자산 증가</p>
                        </div>

                        <div className="w-full flex-1 flex items-center">
                            <svg viewBox={`0 0 ${chartSvg.W} ${chartSvg.H}`} className="w-full h-auto">
                                {chartSvg.yTicks.map((t, i) => (
                                    <g key={i}>
                                        <line x1={chartSvg.padL} y1={t.y} x2={chartSvg.W - chartSvg.padR} y2={t.y} stroke="currentColor" className="text-slate-100 dark:text-slate-800" strokeWidth="1" />
                                        <text x={chartSvg.padL - 6} y={t.y + 3} textAnchor="end" className="fill-slate-400 text-[9px] font-semibold">{t.label}</text>
                                    </g>
                                ))}
                                {chartSvg.zeroY !== null && (
                                    <line x1={chartSvg.padL} y1={chartSvg.zeroY} x2={chartSvg.W - chartSvg.padR} y2={chartSvg.zeroY} stroke="#94a3b8" strokeDasharray="4 3" strokeWidth="1" />
                                )}
                                {chartSvg.selectedIdx >= 0 && (
                                    <line
                                        x1={chartSvg.xOf(chartSvg.selectedIdx)}
                                        y1={chartSvg.padT}
                                        x2={chartSvg.xOf(chartSvg.selectedIdx)}
                                        y2={chartSvg.H - chartSvg.padB}
                                        stroke="#6366f1"
                                        strokeDasharray="3 3"
                                        strokeWidth="1.5"
                                        opacity="0.55"
                                    />
                                )}
                                <path d={chartSvg.paths.jeonse} fill="none" stroke="#10b981" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                                <path d={chartSvg.paths.wolse} fill="none" stroke="#f59e0b" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                                <path d={chartSvg.paths.buy} fill="none" stroke="#4f46e5" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                                {chartSvg.selectedIdx >= 0 && (() => {
                                    const pt = result.yearlySeries[chartSvg.selectedIdx];
                                    const cx = chartSvg.xOf(chartSvg.selectedIdx);
                                    return (
                                        <g>
                                            <circle cx={cx} cy={chartSvg.yOf(pt.jeonseCost)} r="3.5" fill="#10b981" stroke="#fff" strokeWidth="1.2" />
                                            <circle cx={cx} cy={chartSvg.yOf(pt.wolseCost)} r="3.5" fill="#f59e0b" stroke="#fff" strokeWidth="1.2" />
                                            <circle cx={cx} cy={chartSvg.yOf(pt.buyCost)} r="3.5" fill="#4f46e5" stroke="#fff" strokeWidth="1.2" />
                                        </g>
                                    );
                                })()}
                                {result.yearlySeries.map((p, idx) => (
                                    <text key={p.year} x={chartSvg.xOf(idx)} y={chartSvg.H - 8} textAnchor="middle" className={`text-[9px] font-bold ${p.year === result.years ? 'fill-indigo-600 dark:fill-indigo-400' : 'fill-slate-400'}`}>
                                        {p.year}년
                                    </text>
                                ))}
                            </svg>
                        </div>

                        <div className="grid grid-cols-3 gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800 text-center text-[10px]">
                            <div className="py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900/60">
                                <div className="text-slate-400 font-bold">전세 {result.years}년</div>
                                <div className="font-black text-emerald-600 dark:text-emerald-400 tabular-nums">{formatWonMan(result.options[0].totalCost)}</div>
                            </div>
                            <div className="py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900/60">
                                <div className="text-slate-400 font-bold">월세 {result.years}년</div>
                                <div className="font-black text-amber-600 dark:text-amber-400 tabular-nums">{formatWonMan(result.options[1].totalCost)}</div>
                            </div>
                            <div className="py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900/60">
                                <div className="text-slate-400 font-bold">매매 {result.years}년</div>
                                <div className="font-black text-indigo-600 dark:text-indigo-400 tabular-nums">{formatWonMan(result.options[2].totalCost)}</div>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
