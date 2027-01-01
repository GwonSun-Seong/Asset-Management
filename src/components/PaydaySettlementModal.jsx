import React, { useState, useMemo, useEffect, useRef } from 'react';

const shiftYm = (ymStr, deltaMonths) => {
    const [y, m] = String(ymStr || '').split('-').map(Number);
    const d = new Date(y || new Date().getFullYear(), (m || 1) - 1 + deltaMonths, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

const formatYmKorean = (ymStr) => {
    const [y, m] = String(ymStr || '').split('-').map(Number);
    if (!y || !m) return ymStr;
    return `${y}년 ${m}월`;
};

export default function PaydaySettlementModal({
    isOpen,
    onClose,
    appData,
    setAppData,
    saveCurrentAsset,
    addToast
}) {
    const now = new Date();
    const todayYm = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const salaryDay = Number(appData?.salaryDay) || 25;

    // 1번 기능: 정산 대상 월 선택 (기본: 오늘 기준 연월)
    const [selectedYm, setSelectedYm] = useState(todayYm);
    const selectedMonthNum = Number(String(selectedYm).split('-')[1]) || (now.getMonth() + 1);

    // 모든 계좌 목록 (대출 제외)
    const allAssetAccounts = useMemo(() => {
        const list = [];
        const assets = appData?.assets || {};
        Object.keys(assets).forEach(sector => {
            if (sector === 'loan') return;
            (assets[sector] || []).forEach((item, idx) => {
                if (item && item.name && item.name !== '새 항목') {
                    list.push({
                        sector,
                        idx,
                        id: item.id || `${sector}-${idx}`,
                        name: item.name,
                        amount: Number(item.amount) || 0,
                        baseAmount: Number(item.baseAmount) || 0,
                        hasLinkedStocks: Array.isArray(item.linkedItems) && item.linkedItems.length > 0,
                        monthlyContrib: Number(item.monthlyContrib) || 0
                    });
                }
            });
        });
        return list;
    }, [appData]);

    // 기본 월급통장 판별
    const defaultMainAccount = useMemo(() => {
        if (appData?.mainCashFlowAccount && allAssetAccounts.some(a => a.name === appData.mainCashFlowAccount)) {
            return appData.mainCashFlowAccount;
        }
        return allAssetAccounts[0]?.name || '생활비통장';
    }, [appData, allAssetAccounts]);

    const [selectedMainAccount, setSelectedMainAccount] = useState(defaultMainAccount);
    const [actualSalary, setActualSalary] = useState(Number(appData?.monthlySalary) || 0);
    const [extraBonus, setExtraBonus] = useState(0);
    const [autoSaveSnapshot, setAutoSaveSnapshot] = useState(true);
    const [showExpenseDetail, setShowExpenseDetail] = useState(false);
    const [confirmUndo, setConfirmUndo] = useState(false);
    // 한국천문연구원 특일 정보(공휴일·대체공휴일) 기반 실제 입금 영업일
    const [monthHolidays, setMonthHolidays] = useState([]);

    useEffect(() => {
        if (!isOpen || !selectedYm) return;
        let cancelled = false;
        const [yStr, mStr] = String(selectedYm).split('-');
        if (!yStr || !mStr) return;
        fetch(`/public-api?type=holidays&year=${yStr}&month=${mStr}`)
            .then(r => (r.ok ? r.json() : null))
            .then(data => {
                if (!cancelled && Array.isArray(data?.holidays)) {
                    setMonthHolidays(data.holidays);
                }
            })
            .catch(() => {});
        return () => { cancelled = true; };
    }, [isOpen, selectedYm]);

    const actualPaydayInfo = useMemo(() => {
        const [y, m] = String(selectedYm || '').split('-').map(Number);
        if (!y || !m) return null;
        const lastDay = new Date(y, m, 0).getDate();
        const targetDay = Math.min(salaryDay, lastDay);
        const holidayMap = new Map(monthHolidays.map(h => [h.date, h.name]));
        const dayNames = ['일', '월', '화', '수', '목', '금', '토'];

        let d = new Date(y, m - 1, targetDay);
        // 1일(월초)이 휴일이면 전월로 넘어가지 않고 익영업일(+1) 지급, 그 외(2일~말일)는 직전 영업일(-1) 지급
        const stepDir = targetDay === 1 ? 1 : -1;
        const reasons = [];
        let shifted = 0;
        while (shifted < 10) {
            const ds = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
            const dow = d.getDay();
            const hName = holidayMap.get(ds);
            if (dow === 0 || dow === 6 || hName) {
                if (shifted === 0) reasons.push(hName || (dow === 0 ? '일요일' : '토요일'));
                d.setDate(d.getDate() + stepDir);
                shifted++;
            } else {
                break;
            }
        }
        return {
            shifted,
            direction: stepDir > 0 ? '익영업일' : '직전 영업일',
            actualMonth: d.getMonth() + 1,
            actualDay: d.getDate(),
            dowName: dayNames[d.getDay()],
            reason: reasons[0] || ''
        };
    }, [selectedYm, salaryDay, monthHolidays]);

    const [savingsChecks, setSavingsChecks] = useState([]);
    const [loanChecks, setLoanChecks] = useState([]);
    const [expenseImmediateChecks, setExpenseImmediateChecks] = useState([]);

    // 핵심 버그 수정: 모달이 닫힘 -> 열림으로 전환될 때 단 1회만 초기화
    // (열려있는 동안 실시간 종목 시세 갱신으로 appData가 바뀌어도 사용자 입력값이 리셋되지 않음!)
    const wasOpenRef = useRef(false);

    useEffect(() => {
        if (!isOpen) {
            wasOpenRef.current = false;
            setConfirmUndo(false);
            return;
        }
        if (wasOpenRef.current || !appData) return;
        wasOpenRef.current = true;

        setSelectedYm(todayYm);
        setSelectedMainAccount(defaultMainAccount);
        setActualSalary(Number(appData.monthlySalary) || 0);
        setExtraBonus(0);
        setConfirmUndo(false);

        const assets = appData.assets || {};
        const sList = [];
        Object.keys(assets).forEach(sector => {
            if (sector === 'loan') return;
            (assets[sector] || []).forEach((item, idx) => {
                const contrib = Number(item.monthlyContrib) || 0;
                if (contrib > 0) {
                    sList.push({
                        key: item.id || `${sector}-${idx}`,
                        sector,
                        idx,
                        name: item.name,
                        currentAmount: Number(item.amount) || 0,
                        baseAmount: Number(item.baseAmount) || 0,
                        hasLinkedStocks: Array.isArray(item.linkedItems) && item.linkedItems.length > 0,
                        plannedContrib: contrib,
                        actualContrib: contrib,
                        checked: true
                    });
                }
            });
        });
        setSavingsChecks(sList);

        const lList = [];
        (assets.loan || []).forEach((loan, idx) => {
            const loanBalance = Number(loan.amount) || 0;
            if (loanBalance <= 0) return;
            const rate = Number(loan.rate) || 0;
            const monthlyInterest = Math.round((loanBalance * (rate / 100 / 12)) * 10) / 10;
            let plannedPayment = Number(loan.monthlyContrib) || 0;
            const method = loan.repaymentMethod || '원리금균등';

            if (plannedPayment <= 0) {
                const months = Math.max(1, Number(loan.maturityMonth) || 12);
                if (method === '만기일시') {
                    plannedPayment = monthlyInterest;
                } else if (method === '원금균등') {
                    plannedPayment = Math.round((loanBalance / months + monthlyInterest) * 10) / 10;
                } else {
                    const r = rate / 100 / 12;
                    if (r > 0) {
                        plannedPayment = Math.round((loanBalance * (r * Math.pow(1 + r, months)) / (Math.pow(1 + r, months) - 1)) * 10) / 10;
                    } else {
                        plannedPayment = Math.round((loanBalance / months) * 10) / 10;
                    }
                }
            }

            const defaultPrincipal = method === '만기일시'
                ? 0
                : Math.max(0, Math.round((plannedPayment - monthlyInterest) * 10) / 10);

            lList.push({
                key: loan.id || `loan-${idx}`,
                idx,
                name: loan.name,
                currentBalance: loanBalance,
                rate,
                method,
                monthlyInterest,
                totalPayment: plannedPayment,
                principalRepay: Math.min(loanBalance, defaultPrincipal),
                checked: true
            });
        });
        setLoanChecks(lList);

        const eList = (appData.monthlyExpenses || [])
            .filter(e => Number(e.amount) > 0)
            .map((exp, idx) => ({
                key: `exp-${idx}`,
                name: exp.name,
                amount: Number(exp.amount) || 0,
                alreadyWithdrawn: false
            }));
        setExpenseImmediateChecks(eList);
    }, [isOpen, appData, defaultMainAccount, todayYm]);

    // 정산 계산 요약
    const summary = useMemo(() => {
        const totalInflow = (Number(actualSalary) || 0) + (Number(extraBonus) || 0);

        let checkedSavingsOutflow = 0;
        let uncheckedSavingsRetained = 0;
        savingsChecks.forEach(item => {
            const amt = Number(item.actualContrib) || 0;
            if (item.checked) {
                if (item.name !== selectedMainAccount) {
                    checkedSavingsOutflow += amt;
                }
            } else {
                uncheckedSavingsRetained += amt;
            }
        });

        let checkedLoanOutflow = 0;
        let checkedLoanPrincipalCut = 0;
        let uncheckedLoanRetained = 0;
        loanChecks.forEach(item => {
            const pay = Number(item.totalPayment) || 0;
            const prin = Number(item.principalRepay) || 0;
            if (item.checked) {
                checkedLoanOutflow += pay;
                checkedLoanPrincipalCut += prin;
            } else {
                uncheckedLoanRetained += pay;
            }
        });

        let alreadySpentExpense = 0;
        let retainedExpenseBudget = 0;
        expenseImmediateChecks.forEach(exp => {
            const amt = Number(exp.amount) || 0;
            if (exp.alreadyWithdrawn) {
                alreadySpentExpense += amt;
            } else {
                retainedExpenseBudget += amt;
            }
        });

        const mainAccountPlus = Math.round((totalInflow - checkedSavingsOutflow - checkedLoanOutflow - alreadySpentExpense) * 100) / 100;
        const targetMainAccObj = allAssetAccounts.find(a => a.name === selectedMainAccount);
        const currentMainBalance = targetMainAccObj ? targetMainAccObj.amount : 0;
        const afterMainBalance = Math.round((currentMainBalance + mainAccountPlus) * 100) / 100;

        return {
            totalInflow,
            checkedSavingsOutflow,
            uncheckedSavingsRetained,
            checkedLoanOutflow,
            checkedLoanPrincipalCut,
            uncheckedLoanRetained,
            alreadySpentExpense,
            retainedExpenseBudget,
            mainAccountPlus,
            currentMainBalance,
            afterMainBalance
        };
    }, [actualSalary, extraBonus, savingsChecks, loanChecks, expenseImmediateChecks, selectedMainAccount, allAssetAccounts]);

    if (!isOpen) return null;

    const isAlreadySettledSelectedMonth = appData?.lastPaydaySettledYm === selectedYm;
    const hasBackup = !!appData?.lastPaydayBackup;

    const handleToggleAllSavings = (val) => {
        setSavingsChecks(prev => prev.map(item => ({ ...item, checked: val })));
    };

    const handleConfirmSettlement = () => {
        if (!appData || !appData.assets) return;

        const backupSnapshot = {
            ym: selectedYm,
            timestamp: new Date().toISOString(),
            assets: JSON.parse(JSON.stringify(appData.assets)),
            lastPaydaySettledYm: appData.lastPaydaySettledYm || null
        };

        setAppData(prev => {
            const nextAssets = JSON.parse(JSON.stringify(prev.assets || {}));

            savingsChecks.forEach(sItem => {
                if (!sItem.checked) return;
                if (sItem.name === selectedMainAccount) return;
                const addAmt = Number(sItem.actualContrib) || 0;
                if (addAmt === 0) return;

                const sectorList = nextAssets[sItem.sector] || [];
                const target = sectorList[sItem.idx];
                if (target) {
                    target.amount = Math.round(((Number(target.amount) || 0) + addAmt) * 100) / 100;
                    if (Array.isArray(target.linkedItems) && target.linkedItems.length > 0) {
                        target.baseAmount = Math.round(((Number(target.baseAmount) || 0) + addAmt) * 100) / 100;
                    }
                }
            });

            loanChecks.forEach(lItem => {
                if (!lItem.checked) return;
                const cutPrin = Number(lItem.principalRepay) || 0;
                if (cutPrin <= 0) return;

                const loanList = nextAssets.loan || [];
                const targetLoan = loanList[lItem.idx];
                if (targetLoan) {
                    targetLoan.amount = Math.max(0, Math.round(((Number(targetLoan.amount) || 0) - cutPrin) * 100) / 100);
                }
            });

            let mainAccFound = false;
            Object.keys(nextAssets).forEach(sector => {
                if (sector === 'loan' || mainAccFound) return;
                (nextAssets[sector] || []).forEach(asset => {
                    if (!mainAccFound && asset.name === selectedMainAccount) {
                        mainAccFound = true;
                        asset.amount = Math.round(((Number(asset.amount) || 0) + summary.mainAccountPlus) * 100) / 100;
                        if (Array.isArray(asset.linkedItems) && asset.linkedItems.length > 0) {
                            asset.baseAmount = Math.round(((Number(asset.baseAmount) || 0) + summary.mainAccountPlus) * 100) / 100;
                        }
                    }
                });
            });

            const updated = {
                ...prev,
                assets: nextAssets,
                lastPaydaySettledYm: selectedYm,
                lastPaydayBackup: backupSnapshot
            };

            try {
                localStorage.setItem('assetDashboardDataV3', JSON.stringify(updated));
            } catch (e) {
                console.error('Payday settlement localStorage save error:', e);
            }
            return updated;
        });

        if (autoSaveSnapshot && typeof saveCurrentAsset === 'function') {
            setTimeout(() => {
                try { saveCurrentAsset(); } catch (e) {}
            }, 150);
        }

        if (addToast) {
            addToast(`${formatYmKorean(selectedYm)} 정산 완료 · [${selectedMainAccount}] ${summary.mainAccountPlus >= 0 ? '+' : ''}${summary.mainAccountPlus.toLocaleString()}만원 반영`, 'success');
        }
        onClose();
    };

    const handleUndoLastSettlement = () => {
        if (!appData?.lastPaydayBackup) return;
        setAppData(prev => {
            const backup = prev.lastPaydayBackup;
            if (!backup || !backup.assets) return prev;
            const restored = {
                ...prev,
                assets: backup.assets,
                lastPaydaySettledYm: backup.lastPaydaySettledYm || null,
                lastPaydayBackup: null
            };
            try {
                localStorage.setItem('assetDashboardDataV3', JSON.stringify(restored));
            } catch (e) {}
            return restored;
        });

        if (addToast) {
            addToast('직전 정산이 취소되어 이전 잔액으로 복원되었습니다.', 'info');
        }
        setConfirmUndo(false);
        onClose();
    };

    const handleDismissForSession = () => {
        try {
            sessionStorage.setItem(`paydayPromptDismissed_${todayYm}`, 'true');
        } catch (e) {}
        onClose();
    };

    return (
        <div
            className="fixed inset-0 z-[99999] flex items-center justify-center p-3 sm:p-4 bg-slate-950/55 backdrop-blur-[2px] animate-in fade-in duration-150"
            onMouseDown={(e) => { if (e.target === e.currentTarget) handleDismissForSession(); }}
        >
            <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-150">
                {/* 클린 헤더: 타이틀 + 정산 대상 월 선택기 + 급여일 */}
                <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900">
                    <div className="flex items-center gap-3 min-w-0">
                        <div>
                            <div className="flex items-center gap-2 flex-wrap">
                                <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white tracking-tight">
                                    월급날 현금흐름 정산
                                </h2>
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                                    매월 {salaryDay}일
                                </span>
                                {actualPaydayInfo && actualPaydayInfo.shifted > 0 && (
                                    <span
                                        className="text-[10px] font-black px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800/60"
                                        title={`${salaryDay}일이 ${actualPaydayInfo.reason}이므로 ${actualPaydayInfo.direction}(${actualPaydayInfo.actualMonth}/${actualPaydayInfo.actualDay}) 입금`}
                                    >
                                        📅 실입금 {actualPaydayInfo.actualMonth}/{actualPaydayInfo.actualDay}({actualPaydayInfo.dowName}) · {actualPaydayInfo.reason}
                                    </span>
                                )}
                            </div>
                            <p className="text-[11px] text-slate-400 mt-0.5">
                                실행된 저축·대출을 체크하면 각 계좌에 반영되고, 남은 금액은 월급통장에 합산됩니다.
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-2">
                        {/* 1번 기능: 정산 대상 월 선택기 */}
                        <div className="flex items-center bg-slate-100 dark:bg-slate-800 rounded-xl p-0.5 border border-slate-200/80 dark:border-slate-700">
                            <button
                                type="button"
                                onClick={() => setSelectedYm(prev => shiftYm(prev, -1))}
                                className="w-7 h-7 flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-white dark:hover:bg-slate-700 transition-colors cursor-pointer"
                                title="이전 달"
                            >
                                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" /></svg>
                            </button>
                            <input
                                type="month"
                                value={selectedYm}
                                onChange={(e) => { if (e.target.value) setSelectedYm(e.target.value); }}
                                className="bg-transparent px-1.5 text-xs font-mono font-black text-slate-800 dark:text-slate-100 outline-none cursor-pointer"
                                title="정산 기준 월 직접 선택"
                            />
                            <button
                                type="button"
                                onClick={() => setSelectedYm(prev => shiftYm(prev, 1))}
                                className="w-7 h-7 flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-white dark:hover:bg-slate-700 transition-colors cursor-pointer"
                                title="다음 달"
                            >
                                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" /></svg>
                            </button>
                        </div>

                        <button
                            type="button"
                            onClick={handleDismissForSession}
                            className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                            title="닫기"
                        >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>
                        </button>
                    </div>
                </div>

                {/* 선택한 월이 이미 정산 완료된 경우 슬림 알림 바 */}
                {isAlreadySettledSelectedMonth && (
                    <div className="px-5 py-2 bg-amber-50/90 dark:bg-amber-950/40 border-b border-amber-200/70 dark:border-amber-800/50 flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-bold text-amber-800 dark:text-amber-300">
                            {formatYmKorean(selectedYm)} 정산이 이미 1회 기록되어 있습니다. 추가 반영하거나 되돌릴 수 있습니다.
                        </span>
                        {hasBackup && !confirmUndo && (
                            <button
                                type="button"
                                onClick={() => setConfirmUndo(true)}
                                className="px-2 py-0.5 rounded-md bg-amber-200/80 dark:bg-amber-900 text-amber-900 dark:text-amber-200 font-bold hover:bg-amber-300 transition-colors whitespace-nowrap cursor-pointer"
                            >
                                직전 정산 되돌리기
                            </button>
                        )}
                    </div>
                )}

                {/* 상단 3열 실시간 정산 요약 스트립 (클린 핀테크 톤) */}
                <div className="grid grid-cols-3 divide-x divide-slate-100 dark:divide-slate-800 border-b border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/80">
                    <div className="px-4 py-3 min-w-0">
                        <div className="text-[10px] font-bold text-slate-400 truncate">
                            {selectedMainAccount} 변동
                        </div>
                        <div className={`text-base sm:text-lg font-black tabular-nums mt-0.5 ${summary.mainAccountPlus >= 0 ? 'text-blue-600 dark:text-blue-400' : 'text-rose-600 dark:text-rose-400'}`}>
                            {summary.mainAccountPlus >= 0 ? '+' : ''}{summary.mainAccountPlus.toLocaleString()}<span className="text-[11px] font-bold text-slate-400 ml-0.5">만</span>
                        </div>
                        <div className="text-[10px] font-mono text-slate-400 tabular-nums truncate mt-0.5">
                            {summary.currentMainBalance.toLocaleString()} → <strong className="text-slate-700 dark:text-slate-200">{summary.afterMainBalance.toLocaleString()}만</strong>
                        </div>
                    </div>

                    <div className="px-4 py-3 min-w-0">
                        <div className="text-[10px] font-bold text-slate-400 truncate">
                            저축·투자 입금
                        </div>
                        <div className="text-base sm:text-lg font-black text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5">
                            +{summary.checkedSavingsOutflow.toLocaleString()}<span className="text-[11px] font-bold text-slate-400 ml-0.5">만</span>
                        </div>
                        <div className="text-[10px] text-slate-400 truncate mt-0.5">
                            {savingsChecks.filter(s => s.checked).length}개 계좌 증액 (예수금 포함)
                        </div>
                    </div>

                    <div className="px-4 py-3 min-w-0">
                        <div className="text-[10px] font-bold text-slate-400 truncate">
                            대출 원금 차감
                        </div>
                        <div className="text-base sm:text-lg font-black text-slate-900 dark:text-white tabular-nums mt-0.5">
                            -{summary.checkedLoanPrincipalCut.toLocaleString()}<span className="text-[11px] font-bold text-slate-400 ml-0.5">만</span>
                        </div>
                        <div className="text-[10px] font-mono text-slate-400 tabular-nums truncate mt-0.5">
                            총 상환출금 {summary.checkedLoanOutflow.toLocaleString()}만
                        </div>
                    </div>
                </div>

                {/* 본문 스크롤 영역 */}
                <div className="p-5 overflow-y-auto space-y-5 flex-1 custom-scrollbar">
                    {/* 기본 수입 & 월급통장 설정 */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="p-3 rounded-xl bg-slate-50/80 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700/70">
                            <label className="block text-[10px] font-bold text-slate-400 mb-1">
                                실수령 월급 (만원)
                            </label>
                            <input
                                type="number"
                                value={actualSalary}
                                onChange={(e) => setActualSalary(Number(e.target.value))}
                                className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-sm font-black text-slate-900 dark:text-white text-right tabular-nums focus:ring-1 focus:ring-blue-500 outline-none"
                            />
                        </div>
                        <div className="p-3 rounded-xl bg-slate-50/80 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700/70">
                            <label className="block text-[10px] font-bold text-slate-400 mb-1">
                                추가 상여 · 부수입 (만원)
                            </label>
                            <input
                                type="number"
                                value={extraBonus}
                                onChange={(e) => setExtraBonus(Number(e.target.value))}
                                placeholder="0"
                                className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-sm font-black text-emerald-600 dark:text-emerald-400 text-right tabular-nums focus:ring-1 focus:ring-emerald-500 outline-none"
                            />
                        </div>
                        <div className="p-3 rounded-xl bg-slate-50/80 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700/70">
                            <label className="block text-[10px] font-bold text-slate-400 mb-1">
                                월급 입금 통장
                            </label>
                            <select
                                value={selectedMainAccount}
                                onChange={(e) => setSelectedMainAccount(e.target.value)}
                                className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-900 dark:text-white focus:ring-1 focus:ring-blue-500 outline-none"
                            >
                                {allAssetAccounts.map(acc => (
                                    <option key={acc.id} value={acc.name}>
                                        {acc.name} ({acc.amount.toLocaleString()}만)
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>

                    {/* 01. 저축 · 투자 이체 확인 */}
                    <div className="space-y-2">
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                                <span className="text-[10px] font-mono font-black px-1.5 py-0.5 rounded bg-slate-900 dark:bg-white text-white dark:text-slate-900">01</span>
                                <h3 className="text-xs font-black text-slate-800 dark:text-slate-100">저축 · 투자 이체</h3>
                                <span className="text-[11px] font-mono text-slate-400">{savingsChecks.filter(s => s.checked).length}/{savingsChecks.length}</span>
                            </div>
                            {savingsChecks.length > 0 && (
                                <div className="flex items-center gap-1 text-[11px]">
                                    <button
                                        type="button"
                                        onClick={() => handleToggleAllSavings(true)}
                                        className="px-2 py-0.5 rounded-md text-slate-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/50 font-bold transition-colors cursor-pointer"
                                    >
                                        전체 선택
                                    </button>
                                    <span className="text-slate-200 dark:text-slate-700">|</span>
                                    <button
                                        type="button"
                                        onClick={() => handleToggleAllSavings(false)}
                                        className="px-2 py-0.5 rounded-md text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-bold transition-colors cursor-pointer"
                                    >
                                        해제
                                    </button>
                                </div>
                            )}
                        </div>

                        {savingsChecks.length === 0 ? (
                            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 text-center text-xs text-slate-400 border border-slate-100 dark:border-slate-800">
                                설정된 월 고정 저축·투자 항목이 없습니다.
                            </div>
                        ) : (
                            <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200/80 dark:border-slate-800 overflow-hidden bg-white dark:bg-slate-900">
                                {savingsChecks.map((item, idx) => (
                                    <div
                                        key={item.key}
                                        className={`px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 transition-colors ${
                                            item.checked ? '' : 'bg-slate-50/70 dark:bg-slate-800/30 opacity-65'
                                        }`}
                                    >
                                        <label className="flex items-center gap-2.5 cursor-pointer flex-1 min-w-0">
                                            <input
                                                type="checkbox"
                                                checked={item.checked}
                                                onChange={(e) => {
                                                    const val = e.target.checked;
                                                    setSavingsChecks(prev => prev.map((it, i) => i === idx ? { ...it, checked: val } : it));
                                                }}
                                                className="w-4 h-4 rounded accent-emerald-600 cursor-pointer shrink-0"
                                            />
                                            <div className="min-w-0">
                                                <div className="flex items-center gap-1.5 flex-wrap">
                                                    <span className="text-xs font-bold text-slate-900 dark:text-white truncate">{item.name}</span>
                                                    {item.hasLinkedStocks && (
                                                        <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-300">
                                                            예수금 반영
                                                        </span>
                                                    )}
                                                    {!item.checked && (
                                                        <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500">
                                                            {selectedMainAccount} 잔류
                                                        </span>
                                                    )}
                                                </div>
                                                <div className="text-[11px] font-mono text-slate-400 tabular-nums mt-0.5">
                                                    {item.currentAmount.toLocaleString()}만
                                                    {item.checked && (
                                                        <span className="text-emerald-600 dark:text-emerald-400 font-bold ml-1.5">
                                                            → {(item.currentAmount + (Number(item.actualContrib) || 0)).toLocaleString()}만
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        </label>

                                        <div className="flex items-center gap-1.5 self-end sm:self-center shrink-0">
                                            <span className="text-[10px] font-bold text-slate-400">이체액</span>
                                            <input
                                                type="number"
                                                value={item.actualContrib}
                                                onChange={(e) => {
                                                    const val = Number(e.target.value);
                                                    setSavingsChecks(prev => prev.map((it, i) => i === idx ? { ...it, actualContrib: val } : it));
                                                }}
                                                className="w-20 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-xs font-black text-right text-slate-900 dark:text-white tabular-nums focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500 outline-none"
                                            />
                                            <span className="text-[11px] font-bold text-slate-400">만</span>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* 02. 대출 상환 확인 */}
                    {loanChecks.length > 0 && (
                        <div className="space-y-2">
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <span className="text-[10px] font-mono font-black px-1.5 py-0.5 rounded bg-slate-900 dark:bg-white text-white dark:text-slate-900">02</span>
                                    <h3 className="text-xs font-black text-slate-800 dark:text-slate-100">대출 상환</h3>
                                    <span className="text-[11px] text-slate-400">체크 시 대출 원금 차감</span>
                                </div>
                            </div>
                            <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200/80 dark:border-slate-800 overflow-hidden bg-white dark:bg-slate-900">
                                {loanChecks.map((loan, idx) => (
                                    <div
                                        key={loan.key}
                                        className={`px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 transition-colors ${
                                            loan.checked ? '' : 'bg-slate-50/70 dark:bg-slate-800/30 opacity-65'
                                        }`}
                                    >
                                        <label className="flex items-center gap-2.5 cursor-pointer flex-1 min-w-0">
                                            <input
                                                type="checkbox"
                                                checked={loan.checked}
                                                onChange={(e) => {
                                                    const val = e.target.checked;
                                                    setLoanChecks(prev => prev.map((it, i) => i === idx ? { ...it, checked: val } : it));
                                                }}
                                                className="w-4 h-4 rounded accent-blue-600 cursor-pointer shrink-0"
                                            />
                                            <div className="min-w-0">
                                                <div className="flex items-center gap-1.5 flex-wrap">
                                                    <span className="text-xs font-bold text-slate-900 dark:text-white truncate">{loan.name}</span>
                                                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                                                        {loan.method} · 연 {loan.rate}%
                                                    </span>
                                                </div>
                                                <div className="text-[11px] font-mono text-slate-400 tabular-nums mt-0.5">
                                                    잔액 {loan.currentBalance.toLocaleString()}만 (예상이자 {loan.monthlyInterest}만)
                                                    {loan.checked && (
                                                        <span className="text-blue-600 dark:text-blue-400 font-bold ml-1.5">
                                                            → {Math.max(0, Math.round((loan.currentBalance - (Number(loan.principalRepay) || 0)) * 10) / 10).toLocaleString()}만
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        </label>

                                        <div className="flex items-center gap-2.5 self-end sm:self-center flex-wrap shrink-0">
                                            <div className="flex items-center gap-1">
                                                <span className="text-[10px] font-bold text-slate-400">총 출금</span>
                                                <input
                                                    type="number"
                                                    step="0.1"
                                                    value={loan.totalPayment}
                                                    onChange={(e) => {
                                                        const val = Number(e.target.value);
                                                        const nextPrin = loan.method === '만기일시' ? 0 : Math.max(0, Math.round((val - loan.monthlyInterest) * 10) / 10);
                                                        setLoanChecks(prev => prev.map((it, i) => i === idx ? { ...it, totalPayment: val, principalRepay: nextPrin } : it));
                                                    }}
                                                    className="w-18 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-xs font-black text-right text-slate-900 dark:text-white tabular-nums focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500 outline-none"
                                                />
                                                <span className="text-[11px] font-bold text-slate-400">만</span>
                                            </div>
                                            <div className="flex items-center gap-1">
                                                <span className="text-[10px] font-bold text-blue-600 dark:text-blue-400">원금차감</span>
                                                <input
                                                    type="number"
                                                    step="0.1"
                                                    value={loan.principalRepay}
                                                    onChange={(e) => {
                                                        const val = Number(e.target.value);
                                                        setLoanChecks(prev => prev.map((it, i) => i === idx ? { ...it, principalRepay: val } : it));
                                                    }}
                                                    className="w-18 bg-blue-50/60 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 rounded-lg px-2 py-1 text-xs font-black text-right text-blue-600 dark:text-blue-400 tabular-nums focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500 outline-none"
                                                />
                                                <span className="text-[11px] font-bold text-slate-400">만</span>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* 03. 다음 달 소비 예산 */}
                    <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 p-3.5 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                                <span className="text-[10px] font-mono font-black px-1.5 py-0.5 rounded bg-slate-900 dark:bg-white text-white dark:text-slate-900 shrink-0">03</span>
                                <div className="min-w-0">
                                    <h4 className="text-xs font-black text-slate-800 dark:text-slate-100 truncate">
                                        다음 달 소비 예산 {summary.retainedExpenseBudget.toLocaleString()}만원 → {selectedMainAccount} 잔류
                                    </h4>
                                    <p className="text-[11px] text-slate-400">
                                        앞으로 한 달간 쓸 지출은 통장에 남고, 이미 빠져나간 항목만 체크해 차감합니다.
                                    </p>
                                </div>
                            </div>
                            {expenseImmediateChecks.length > 0 && (
                                <button
                                    type="button"
                                    onClick={() => setShowExpenseDetail(prev => !prev)}
                                    className="text-[11px] font-bold text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap cursor-pointer shrink-0"
                                >
                                    {showExpenseDetail ? '접기 ▲' : `기출금 선택 (${expenseImmediateChecks.filter(e => e.alreadyWithdrawn).length}) ▼`}
                                </button>
                            )}
                        </div>

                        {showExpenseDetail && expenseImmediateChecks.length > 0 && (
                            <div className="pt-2.5 border-t border-slate-200/70 dark:border-slate-700/70 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                {expenseImmediateChecks.map((exp, idx) => (
                                    <label
                                        key={exp.key}
                                        className="flex items-center justify-between px-2.5 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700/80 text-xs cursor-pointer"
                                    >
                                        <div className="flex items-center gap-2 min-w-0">
                                            <input
                                                type="checkbox"
                                                checked={exp.alreadyWithdrawn}
                                                onChange={(e) => {
                                                    const val = e.target.checked;
                                                    setExpenseImmediateChecks(prev => prev.map((it, i) => i === idx ? { ...it, alreadyWithdrawn: val } : it));
                                                }}
                                                className="w-3.5 h-3.5 rounded accent-rose-500 shrink-0"
                                            />
                                            <span className="font-bold text-slate-700 dark:text-slate-200 truncate">{exp.name}</span>
                                        </div>
                                        <span className={`font-mono font-bold text-[11px] shrink-0 ${exp.alreadyWithdrawn ? 'text-rose-500 line-through' : 'text-slate-500 dark:text-slate-400'}`}>
                                            {exp.alreadyWithdrawn ? `-${exp.amount}만` : `+${exp.amount}만`}
                                        </span>
                                    </label>
                                ))}
                            </div>
                        )}
                    </div>
                </div>

                {/* 하단 액션 푸터 */}
                <div className="px-5 py-3 bg-slate-50/80 dark:bg-slate-900 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 flex-wrap">
                        <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400 cursor-pointer select-none">
                            <input
                                type="checkbox"
                                checked={autoSaveSnapshot}
                                onChange={(e) => setAutoSaveSnapshot(e.target.checked)}
                                className="w-3.5 h-3.5 rounded accent-blue-600"
                            />
                            정산 후 히스토리 자동 저장
                        </label>

                        {hasBackup && (
                            confirmUndo ? (
                                <div className="flex items-center gap-1.5 text-[11px]">
                                    <span className="font-bold text-rose-600 dark:text-rose-400">이전 잔액으로 복원할까요?</span>
                                    <button
                                        type="button"
                                        onClick={handleUndoLastSettlement}
                                        className="px-2 py-0.5 rounded-md bg-rose-600 text-white font-bold hover:bg-rose-700 cursor-pointer"
                                    >
                                        복원
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setConfirmUndo(false)}
                                        className="px-2 py-0.5 rounded-md bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 font-bold cursor-pointer"
                                    >
                                        취소
                                    </button>
                                </div>
                            ) : (
                                <button
                                    type="button"
                                    onClick={() => setConfirmUndo(true)}
                                    className="text-[11px] font-bold text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
                                >
                                    직전 정산 되돌리기
                                </button>
                            )
                        )}
                    </div>

                    <div className="flex items-center gap-2 ml-auto">
                        <button
                            type="button"
                            onClick={handleDismissForSession}
                            className="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 text-xs font-bold transition-colors cursor-pointer"
                        >
                            닫기
                        </button>
                        <button
                            type="button"
                            onClick={handleConfirmSettlement}
                            className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black shadow-xs transition-all active:scale-95 cursor-pointer"
                        >
                            {selectedMonthNum}월 정산 확정 및 반영
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
