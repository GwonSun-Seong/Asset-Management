import React, { useState, useMemo } from 'react';

const ACCOUNT_PRESETS = [
    { key: 'salary_acc', sector: 'deposit', sectorLabel: '입출금', color: '#3b82f6', name: '월급 · 생활비 통장', defaultRate: 0.1, defaultSelected: true },
    { key: 'parking_acc', sector: 'deposit', sectorLabel: '입출금', color: '#3b82f6', name: '비상금 파킹통장 (CMA)', defaultRate: 3.0, defaultSelected: true },
    { key: 'housing_sub', sector: 'savings', sectorLabel: '저축', color: '#10b981', name: '주택청약종합저축', defaultRate: 3.1, defaultSelected: true },
    { key: 'time_deposit', sector: 'savings', sectorLabel: '저축', color: '#10b981', name: '정기예적금 / 청년도약', defaultRate: 4.0, defaultSelected: false },
    { key: 'direct_stock', sector: 'investment', sectorLabel: '투자', color: '#f97316', name: '국내 · 해외 주식 직투계좌', defaultRate: 8.0, defaultSelected: true },
    { key: 'isa_acc', sector: 'investment', sectorLabel: '투자', color: '#f97316', name: 'ISA 중개형 계좌', defaultRate: 7.5, defaultSelected: true },
    { key: 'pension_fund', sector: 'pension', sectorLabel: '연금', color: '#a855f7', name: '연금저축펀드', defaultRate: 7.0, defaultSelected: false },
    { key: 'irp_dc', sector: 'pension', sectorLabel: '연금', color: '#a855f7', name: '퇴직연금 (IRP / DC)', defaultRate: 6.0, defaultSelected: false },
    { key: 'realestate_home', sector: 'realestate', sectorLabel: '부동산', color: '#f59e0b', name: '전세보증금 / 보유 주택', defaultRate: 2.0, defaultSelected: false },
    { key: 'car_asset', sector: 'car', sectorLabel: '자동차', color: '#06b6d4', name: '보유 차량', defaultRate: -10.0, defaultSelected: false },
    { key: 'jeonse_loan', sector: 'loan', sectorLabel: '대출', color: '#ef4444', name: '전세자금대출', defaultRate: 3.8, defaultSelected: false },
    { key: 'credit_loan', sector: 'loan', sectorLabel: '대출', color: '#ef4444', name: '신용 · 마이너스 대출', defaultRate: 5.0, defaultSelected: false },
];

export default function QuickOnboardingModal({
    isOpen,
    onClose,
    onComplete,
    onBackupCurrent,
    hasExistingUserData = false
}) {
    const [step, setStep] = useState(1);
    const [slideDir, setSlideDir] = useState('right');
    const goToStep = (nextStep) => {
        if (nextStep === step) return;
        setSlideDir(nextStep > step ? 'right' : 'left');
        setStep(nextStep);
    };

    // Step 1: 월 현금흐름
    const [monthlySalary, setMonthlySalary] = useState('350');
    const [salaryDay, setSalaryDay] = useState('25');
    const [expLiving, setExpLiving] = useState('80');
    const [expHousing, setExpHousing] = useState('35');
    const [expEtc, setExpEtc] = useState('15');

    // Step 2: 보유 계좌 선택 + 간편 잔액
    const [selectedMap, setSelectedMap] = useState(() => {
        const init = {};
        ACCOUNT_PRESETS.forEach(p => {
            init[p.key] = {
                selected: p.defaultSelected,
                amount: '',
                monthlyContrib: ''
            };
        });
        return init;
    });

    // Step 3: 샘플 비우기 옵션
    const [clearSampleHistory, setClearSampleHistory] = useState(true);

    const summary = useMemo(() => {
        const sal = Math.max(0, Number(monthlySalary) || 0);
        const totalExp = Math.max(0, (Number(expLiving) || 0) + (Number(expHousing) || 0) + (Number(expEtc) || 0));
        const monthlyMargin = sal - totalExp;
        const savingsRate = sal > 0 ? Math.max(0, (monthlyMargin / sal) * 100) : 0;

        let gross = 0;
        let loan = 0;
        let selectedCount = 0;
        ACCOUNT_PRESETS.forEach(p => {
            const st = selectedMap[p.key];
            if (!st?.selected) return;
            selectedCount += 1;
            const amt = Math.max(0, Number(st.amount) || 0);
            if (p.sector === 'loan') loan += amt;
            else gross += amt;
        });
        return {
            sal,
            totalExp,
            monthlyMargin,
            savingsRate,
            gross: Math.round(gross),
            loan: Math.round(loan),
            net: Math.round(gross - loan),
            selectedCount
        };
    }, [monthlySalary, expLiving, expHousing, expEtc, selectedMap]);

    if (!isOpen) return null;

    const toggleAccount = (key) => {
        setSelectedMap(prev => ({
            ...prev,
            [key]: { ...prev[key], selected: !prev[key].selected }
        }));
    };

    const updateAccountField = (key, field, value) => {
        setSelectedMap(prev => ({
            ...prev,
            [key]: { ...prev[key], [field]: value }
        }));
    };

    const buildFreshAppData = () => {
        const now = new Date();
        const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
        const baseMonth = today.slice(0, 7);
        const incomeSource = window.MONTHLY_INCOME_SOURCE || '월 고정수입';

        const assets = {
            deposit: [],
            savings: [],
            investment: [],
            pension: [],
            realestate: [],
            car: [],
            loan: [],
            misc: []
        };

        let ts = Date.now();
        ACCOUNT_PRESETS.forEach(p => {
            const st = selectedMap[p.key];
            if (!st?.selected) return;
            const amt = Math.max(0, Number(st.amount) || 0);
            const contrib = Math.max(0, Number(st.monthlyContrib) || 0);
            if (p.sector === 'loan') {
                assets.loan.push({
                    id: ts++,
                    name: p.name,
                    amount: amt,
                    rate: p.defaultRate,
                    feeRate: 0,
                    monthlyContrib: contrib,
                    repaymentType: '원리금균등',
                    loanTerm: 24,
                    loanStartDate: baseMonth,
                    repaymentAccount: 'salary',
                    memo: ''
                });
            } else {
                assets[p.sector].push({
                    id: ts++,
                    name: p.name,
                    amount: amt,
                    rate: p.defaultRate,
                    feeRate: 0,
                    monthlyContrib: contrib,
                    monthlyContributionFrom: incomeSource,
                    memo: ''
                });
            }
        });

        // 최소 1개 입출금 계좌 보장 (현금흐름 기준 계좌)
        if (assets.deposit.length === 0) {
            assets.deposit.push({
                id: ts++,
                name: '월급 · 생활비 통장',
                amount: 0,
                rate: 0.1,
                feeRate: 0,
                monthlyContrib: 0,
                monthlyContributionFrom: incomeSource,
                memo: ''
            });
        }

        const mainAccount = assets.deposit[0].name;
        const residualAccount = assets.deposit[1]?.name || mainAccount;

        const monthlyExpenses = [
            { name: '식비 · 생활비', amount: Math.max(0, Number(expLiving) || 0), day: 15 },
            { name: '주거 · 관리비 · 공과금', amount: Math.max(0, Number(expHousing) || 0), day: 25 },
            { name: '통신 · 교통 · 구독', amount: Math.max(0, Number(expEtc) || 0), day: 10 }
        ].filter(e => e.amount > 0);

        const defaultBase = window.publicDefaultData || {};
        return {
            ...defaultBase,
            isDemo: false,
            baseDate: today,
            baseMonth,
            salaryDay: Math.max(1, Math.min(31, Number(salaryDay) || 25)),
            monthlySalary: Math.max(0, Number(monthlySalary) || 0),
            assets,
            monthlyExpenses: monthlyExpenses.length > 0 ? monthlyExpenses : [{ name: '생활비', amount: 0, day: 15 }],
            expenseEvents: [],
            oneTimeEvents: [],
            futurePhases: [],
            mainCashFlowAccount: mainAccount,
            residualAccount,
            memo: '',
            rebalancingAlerts: defaultBase.rebalancingAlerts || {
                deposit: { warning: 5, danger: 10 },
                savings: { warning: 5, danger: 10 },
                investment: { warning: 5, danger: 10 },
                pension: { warning: 5, danger: 10 },
                realestate: { warning: 5, danger: 10 },
                car: { warning: 5, danger: 10 },
                misc: { warning: 5, danger: 10 }
            },
            rebalancingTargets: defaultBase.rebalancingTargets || { deposit: 10, savings: 20, investment: 55, pension: 15, realestate: 0, car: 0, misc: 0 }
        };
    };

    const handleFinish = (openScreenshotAfter = false) => {
        const freshAppData = buildFreshAppData();
        onComplete({
            appData: freshAppData,
            clearSampleHistory,
            openScreenshotAfter,
            summary
        });
    };

    return (
        <div className="fixed inset-0 z-[140] bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200">
            <div className="w-full max-w-2xl max-h-[92vh] flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden">
                {/* 헤더 + 3단계 프로그레스 */}
                <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
                    <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-blue-600 text-white flex items-center justify-center text-base shadow-sm shrink-0">✨</span>
                        <div className="min-w-0">
                            <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white truncate">30초 만에 내 자산으로 시작하기</h2>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                {step === 1 && '1/3 단계 · 월 실수령액과 대략적인 고정지출만 입력하세요'}
                                {step === 2 && '2/3 단계 · 보유 중인 계좌를 고르고 잔액을 입력하거나 비워두세요'}
                                {step === 3 && '3/3 단계 · 요약 확인 후 내 대시보드로 바로 시작합니다'}
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                        title="닫기"
                    >
                        ✕
                    </button>
                </div>

                {/* 단계 바 */}
                <div className="px-5 pt-3 pb-1 flex items-center gap-2 shrink-0">
                    {[
                        { num: 1, label: '월 현금흐름' },
                        { num: 2, label: '보유 계좌' },
                        { num: 3, label: '완료' }
                    ].map(s => (
                        <button
                            key={s.num}
                            type="button"
                            onClick={() => goToStep(s.num)}
                            className={`flex-1 flex items-center gap-1.5 py-1.5 px-2.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                                step === s.num
                                    ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 ring-1 ring-indigo-300/80 dark:ring-indigo-700'
                                    : step > s.num
                                        ? 'bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400'
                                        : 'bg-slate-50 dark:bg-slate-800/50 text-slate-400'
                            }`}
                        >
                            <span className={`w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-black ${
                                step === s.num ? 'bg-indigo-600 text-white' : step > s.num ? 'bg-emerald-500 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-500'
                            }`}>
                                {step > s.num ? '✓' : s.num}
                            </span>
                            <span className="truncate">{s.label}</span>
                        </button>
                    ))}
                </div>

                {/* 본문 */}
                <div className="flex-1 overflow-y-auto overflow-x-hidden p-5 custom-scrollbar">
                    <div
                        key={`step-${step}`}
                        className={`space-y-4 animate-in fade-in ${slideDir === 'right' ? 'slide-in-from-right' : 'slide-in-from-left'} duration-200`}
                    >
                    {step === 1 && (
                        <>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                <div className="sm:col-span-2">
                                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">월 실수령액 (만원)</label>
                                    <input
                                        type="number"
                                        min="0"
                                        value={monthlySalary}
                                        onChange={(e) => setMonthlySalary(e.target.value)}
                                        placeholder="예: 350"
                                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-base font-black tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">월급날 (일)</label>
                                    <input
                                        type="number"
                                        min="1"
                                        max="31"
                                        value={salaryDay}
                                        onChange={(e) => setSalaryDay(e.target.value)}
                                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-base font-black tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                    />
                                </div>
                            </div>

                            <div className="pt-2">
                                <div className="text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">월 고정지출 간편 입력 (만원 · 나중에 상세 수정 가능)</div>
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70">
                                        <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">식비 · 생활비</label>
                                        <input
                                            type="number"
                                            min="0"
                                            value={expLiving}
                                            onChange={(e) => setExpLiving(e.target.value)}
                                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-sm font-bold tabular-nums"
                                        />
                                    </div>
                                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70">
                                        <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">주거 · 관리비</label>
                                        <input
                                            type="number"
                                            min="0"
                                            value={expHousing}
                                            onChange={(e) => setExpHousing(e.target.value)}
                                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-sm font-bold tabular-nums"
                                        />
                                    </div>
                                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70">
                                        <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">통신 · 교통 · 구독</label>
                                        <input
                                            type="number"
                                            min="0"
                                            value={expEtc}
                                            onChange={(e) => setExpEtc(e.target.value)}
                                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-sm font-bold tabular-nums"
                                        />
                                    </div>
                                </div>
                            </div>

                            {/* 실시간 월 저축 여력 미리보기 */}
                            <div className="p-3.5 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/70 dark:border-indigo-800/60 flex flex-wrap items-center justify-between gap-2">
                                <div>
                                    <div className="text-[11px] font-bold text-indigo-700 dark:text-indigo-300">예상 월 저축 · 투자 가능 여력</div>
                                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                        수입 {summary.sal.toLocaleString()}만 - 고정지출 {summary.totalExp.toLocaleString()}만
                                    </div>
                                </div>
                                <div className="text-right tabular-nums">
                                    <div className={`text-lg font-black ${summary.monthlyMargin >= 0 ? 'text-indigo-700 dark:text-indigo-300' : 'text-rose-600 dark:text-rose-400'}`}>
                                        {summary.monthlyMargin >= 0 ? '+' : ''}{summary.monthlyMargin.toLocaleString()}만원
                                    </div>
                                    <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                                        저축률 약 {summary.savingsRate.toFixed(0)}%
                                    </div>
                                </div>
                            </div>
                        </>
                    )}

                    {step === 2 && (
                        <>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                                사용 중인 계좌를 클릭해 선택하세요. 금액은 지금 대략 적거나 비워두고(0원) 나중에 스크린샷 AI로 채워도 됩니다.
                            </p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                {ACCOUNT_PRESETS.map(p => {
                                    const st = selectedMap[p.key];
                                    return (
                                        <div
                                            key={p.key}
                                            className={`p-3 rounded-xl border transition-all ${
                                                st.selected
                                                    ? 'border-indigo-300 dark:border-indigo-700 bg-indigo-50/30 dark:bg-indigo-950/20 shadow-2xs'
                                                    : 'border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 opacity-75 hover:opacity-100'
                                            }`}
                                        >
                                            <div className="flex items-center justify-between gap-2">
                                                <button
                                                    type="button"
                                                    onClick={() => toggleAccount(p.key)}
                                                    className="flex items-center gap-2 text-left flex-1 min-w-0 cursor-pointer"
                                                >
                                                    <span className={`w-4 h-4 rounded flex items-center justify-center text-[10px] font-black shrink-0 ${
                                                        st.selected ? 'bg-indigo-600 text-white' : 'border border-slate-300 dark:border-slate-600'
                                                    }`}>
                                                        {st.selected ? '✓' : ''}
                                                    </span>
                                                    <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: p.color }}></span>
                                                    <span className="text-xs font-extrabold text-slate-800 dark:text-slate-100 truncate">{p.name}</span>
                                                </button>
                                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 shrink-0">
                                                    {p.sectorLabel}
                                                </span>
                                            </div>
                                            {st.selected && (
                                                <div className="mt-2.5 grid grid-cols-2 gap-2">
                                                    <div>
                                                        <label className="block text-[10px] text-slate-400 mb-0.5">현재 잔액 (만원)</label>
                                                        <input
                                                            type="number"
                                                            min="0"
                                                            placeholder="0"
                                                            value={st.amount}
                                                            onChange={(e) => updateAccountField(p.key, 'amount', e.target.value)}
                                                            className="w-full px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-white tabular-nums"
                                                        />
                                                    </div>
                                                    <div>
                                                        <label className="block text-[10px] text-slate-400 mb-0.5">{p.sector === 'loan' ? '월 상환액 (만원)' : '월 납입액 (만원)'}</label>
                                                        <input
                                                            type="number"
                                                            min="0"
                                                            placeholder="0"
                                                            value={st.monthlyContrib}
                                                            onChange={(e) => updateAccountField(p.key, 'monthlyContrib', e.target.value)}
                                                            className="w-full px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-white tabular-nums"
                                                        />
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        </>
                    )}

                    {step === 3 && (
                        <>
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                                <div className="p-3 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/70 dark:border-indigo-800/60">
                                    <div className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400">시작 순자산</div>
                                    <div className="text-base font-black text-slate-900 dark:text-white tabular-nums mt-0.5">{summary.net.toLocaleString()}만</div>
                                </div>
                                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700">
                                    <div className="text-[10px] font-bold text-slate-500">총자산 / 부채</div>
                                    <div className="text-xs font-extrabold text-slate-800 dark:text-slate-200 tabular-nums mt-1">
                                        {summary.gross.toLocaleString()}만 / -{summary.loan.toLocaleString()}만
                                    </div>
                                </div>
                                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700">
                                    <div className="text-[10px] font-bold text-slate-500">생성 계좌</div>
                                    <div className="text-base font-black text-slate-900 dark:text-white tabular-nums mt-0.5">{summary.selectedCount}개</div>
                                </div>
                                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700">
                                    <div className="text-[10px] font-bold text-slate-500">월 저축 여력</div>
                                    <div className="text-base font-black text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5">
                                        {summary.monthlyMargin >= 0 ? '+' : ''}{summary.monthlyMargin.toLocaleString()}만
                                    </div>
                                </div>
                            </div>

                            <label className="flex items-start gap-2.5 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={clearSampleHistory}
                                    onChange={(e) => setClearSampleHistory(e.target.checked)}
                                    className="mt-0.5 w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500"
                                />
                                <div>
                                    <div className="text-xs font-extrabold text-slate-800 dark:text-slate-100">
                                        샘플 히스토리 · 시나리오 비우고 오늘 첫 스냅샷으로 시작
                                    </div>
                                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                        기존 데모 기록을 지우고 오늘 날짜 기준 내 첫 자산 기록 1건으로 깔끔하게 출발합니다.
                                    </div>
                                </div>
                            </label>

                            {hasExistingUserData && (
                                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 flex flex-wrap items-center justify-between gap-2">
                                    <span className="text-[11px] font-bold text-amber-800 dark:text-amber-300">
                                        ⚠️ 현재 입력된 기존 데이터를 새 설정으로 교체합니다.
                                    </span>
                                    {onBackupCurrent && (
                                        <button
                                            type="button"
                                            onClick={onBackupCurrent}
                                            className="text-[11px] font-black text-amber-700 dark:text-amber-300 underline cursor-pointer"
                                        >
                                            💾 기존 데이터 먼저 JSON 백업
                                        </button>
                                    )}
                                </div>
                            )}

                            <div className="space-y-2 pt-1">
                                <button
                                    type="button"
                                    onClick={() => handleFinish(false)}
                                    className="w-full py-3 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-black shadow-md shadow-indigo-500/20 transition-all cursor-pointer flex items-center justify-center gap-2"
                                >
                                    <span>🚀</span>
                                    <span>내 대시보드 바로 시작하기</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => handleFinish(true)}
                                    className="w-full py-2.5 px-4 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60 text-xs sm:text-sm font-extrabold transition-colors cursor-pointer flex items-center justify-center gap-2"
                                >
                                    <span>📸</span>
                                    <span>시작 후 스크린샷 AI로 계좌 금액 자동 채우기</span>
                                </button>
                            </div>
                        </>
                    )}
                    </div>
                </div>

                {/* 하단 네비게이션 */}
                <div className="px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0 bg-slate-50/50 dark:bg-slate-900/60">
                    {step > 1 ? (
                        <button
                            type="button"
                            onClick={() => goToStep(step - 1)}
                            className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                        >
                            ← 이전
                        </button>
                    ) : (
                        <button
                            type="button"
                            onClick={onClose}
                            className="px-3 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer"
                        >
                            샘플 계속 둘러보기
                        </button>
                    )}

                    {step < 3 && (
                        <button
                            type="button"
                            onClick={() => goToStep(step + 1)}
                            className="px-5 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-black hover:opacity-90 transition-opacity cursor-pointer"
                        >
                            다음 단계 →
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
}
