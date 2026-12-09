// [추가] 한국 표준시(KST, UTC+9) 전용 불변 날짜/시간 포맷 헬퍼
const getKSTTodayString = (dateInput = new Date()) => {
    const d = typeof dateInput === 'string' || typeof dateInput === 'number' ? new Date(dateInput) : dateInput;
    if (!d || isNaN(d.getTime())) return '';
    const formatter = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Seoul',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    });
    return formatter.format(d); // 항상 YYYY-MM-DD 반환 (Asia/Seoul 보장)
};

const getKSTTimeString = (dateInput = new Date()) => {
    const d = typeof dateInput === 'string' || typeof dateInput === 'number' ? new Date(dateInput) : dateInput;
    if (!d || isNaN(d.getTime())) return '12:00:00';
    const formatter = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Seoul',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false
    });
    return formatter.format(d); // 항상 HH:MM:SS 반환 (Asia/Seoul 보장)
};

window.getKSTTodayString = getKSTTodayString;
window.getKSTTimeString = getKSTTimeString;

// utils.js - 유틸리티 함수들

// [추가] 납입 출처 기본값 상수 정의
const MONTHLY_INCOME_SOURCE = '월 고정수입';

// [추가] 정밀한 금융 계산을 위한 Decimal 헬퍼 (Decimal.js 로드 확인)
const toD = (val) => {
    if (window.Decimal) return new window.Decimal(val || 0);
    return { mul: (v) => toD(val * v), div: (v) => toD(val / v), add: (v) => toD(val + v), sub: (v) => toD(val - v), toNumber: () => val, pow: (v) => toD(Math.pow(val, v)), lte: (v) => val <= v, isZero: () => val === 0 };
};

// 숫자 포맷팅 함수
const formatNumber = (num, displayMode, decimals) => {
    if (displayMode === 'percent') return '***'; // [추가] 금액 숨김 모드
    const n = Number(num || 0); // [안전장치] null/undefined 방지
    
    // [수정] 소수점 자릿수 옵션 지원 (decimals가 숫자로 들어오면 해당 자릿수까지 표시)
    if (typeof decimals === 'number') {
        return n.toLocaleString(undefined, { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
    }

    return Math.round(n).toLocaleString();
};

// 퍼센트 포맷팅 함수
const formatPercent = (num) => num.toFixed(1);

// 대출 상환 방식에 따른 월 상환금 계산 함수
const calculateLoanPayment = (principal, annualRate, months, method) => {
    const p = toD(principal);
    if (p.lte(0)) return { payment: 0, interest: 0, principalRepay: 0, totalPayment: 0 };
    const monthlyRate = toD(annualRate).div(100).div(12);
    let payment = toD(0), interest = p.mul(monthlyRate), principalRepay = toD(0);

    if (method === '만기일시') {
        payment = interest; // 매달 이자만 납부
        principalRepay = toD(0);
    } else if (method === '원금균등') {
        principalRepay = months > 0 ? p.div(months) : toD(0);
        payment = principalRepay.add(interest);
    } else { // '원리금균등'이 기본값
        if (months <= 0) payment = p.add(interest);
        else if (monthlyRate.isZero()) payment = months > 0 ? p.div(months) : p;
        else {
            const ratePow = monthlyRate.add(1).pow(months);
            payment = p.mul(monthlyRate).mul(ratePow).div(ratePow.sub(1));
        }
        principalRepay = payment.sub(interest);
    }
    return { 
        payment: payment.toNumber(), 
        interest: interest.toNumber(), 
        principalRepay: principalRepay.toNumber(), 
        totalPayment: payment.toNumber() 
    };
};

// 날짜 차이(개월 수) 계산 함수
const getMonthDiff = (start, end) => {
    if (!start || !end) return 0;
    const [sY, sM] = start.split('-').map(Number);
    const [eY, eM] = end.split('-').map(Number);
    return (eY - sY) * 12 + (eM - sM);
};

// 총 자산 계산 (부채 제외 및 제외 섹터 처리)
// 총 자산 계산 (부채 제외 및 제외 섹터 / 개별 제외 항목 처리)
const calculateGrossTotal = (assetData, excludedSectors = [], excludedAssetIds = []) => {
    if (!assetData || typeof assetData !== 'object') return 0;
    const excluded = Array.isArray(excludedSectors) ? excludedSectors : [];
    const excludedIds = Array.isArray(excludedAssetIds) ? excludedAssetIds : [];
    let sum = 0;
    Object.keys(assetData).forEach(sector => {
        if (sector === 'loan') return; // 부채 제외
        if (excluded.includes(sector)) return; // 제외 섹터 제외
        const arr = assetData[sector] || [];
        sum += arr.reduce((s, a) => s + (excludedIds.includes(a.id) ? 0 : (a.amount || 0)), 0);
    });
    return sum;
};

// 섹터별 총액 계산 (제외 섹터 및 개별 제외 항목 반영)
const getSectorTotals = (assetData, total, excludedSectors = [], excludedAssetIds = []) => {
    const totals = {
        deposit: { amount: 0, percentage: 0 },
        savings: { amount: 0, percentage: 0 },
        investment: { amount: 0, percentage: 0 },
        pension: { amount: 0, percentage: 0 },
        realestate: { amount: 0, percentage: 0 },
        car: { amount: 0, percentage: 0 },
        loan: { amount: 0, percentage: 0 },
        misc: { amount: 0, percentage: 0 }
    };
    if (!assetData || typeof assetData !== 'object') return totals;
    const excluded = Array.isArray(excludedSectors) ? excludedSectors : [];
    const excludedIds = Array.isArray(excludedAssetIds) ? excludedAssetIds : [];

    Object.keys(assetData).forEach(sector => {
        if (Array.isArray(assetData[sector])) {
            const sectorTotal = assetData[sector].reduce((sum, asset) => sum + (excludedIds.includes(asset.id) ? 0 : (asset.amount || 0)), 0);
            const isExcluded = excluded.includes(sector);
            totals[sector] = { 
                amount: sectorTotal, 
                percentage: (sector !== 'loan' && !isExcluded && total > 0) ? (sectorTotal / total * 100) : 0 
            };
        }
    });
    return totals;
};

// 월별 투영 계산 함수
const calculateMonthlyProjection = (initialData, monthsToProject) => {
    if (!initialData) return { projections: [], warnings: [] };

    // [최적화] structuredClone을 사용하여 더 빠른 깊은 복사 수행 (지원되지 않는 환경 대비 fallback 유지)
    const data = typeof structuredClone === 'function' ? structuredClone(initialData) : JSON.parse(JSON.stringify(initialData));
    const warnings = [];
    const monthlyProjections = [];

    const {
        monthlySalary = 0, assets = {}, monthlyExpenses = [],
        mainCashFlowAccount, residualAccount, baseDate, // [변경] baseMonth -> baseDate
        salaryDay = 25, // [기본값 변경]
    } = data;

    // [추가] 타임라인 페이즈 데이터 로드 및 정렬
    const futurePhases = Array.isArray(data.futurePhases) ? data.futurePhases : [];
    
    // [수정] 절대 연/월(startDate) 기반 동적 개월 수 계산 (구버전 startMonth 호환성 제거)
    const baseMonthYYYYMM = baseDate ? baseDate.slice(0, 7) : new Date().toISOString().slice(0, 7);
    const mappedPhases = futurePhases
        .filter(p => p.startDate) // startDate가 없는 과거 데이터 필터링
        .map(p => ({
            ...p,
            // [Fix] 시뮬레이션 엔진에서 분기점(Phase)이 한 달 일찍 적용되어 예산을 꼬이게 만드는 치명적 버그 수정
            // [Re-Fix] 실제 달력상의 개월 차이와 시뮬레이션 month index를 정확히 일치시키도록 수정
            _calcStartMonth: getMonthDiff(baseMonthYYYYMM, p.startDate)
        }))
        .filter(p => p._calcStartMonth > 0); // [Fix] 과거이거나 이번 달인 분기점은 사전에 차단하여 무한 대기 병목 해결
    
    const sortedPhases = [...mappedPhases].sort((a, b) => a._calcStartMonth - b._calcStartMonth);
    let currentPhaseIndex = 0;

    // [변경] 시뮬레이션 내부 가변 설정 변수화 (페이즈 도달 시 덮어쓰기 위함)
    let currentMonthlySalary = monthlySalary;
    let currentSafeMonthlyExpenses = Array.isArray(monthlyExpenses) ? monthlyExpenses : [];
    let currentSalaryDay = salaryDay;
    let currentMainCashFlowAccount = mainCashFlowAccount;
    let currentResidualAccount = residualAccount || mainCashFlowAccount;

    // [개선] 시뮬레이션 엔진 내부에서도 배열 무결성 보장
    const safeIncomeEvents = Array.isArray(data.incomeEvents) ? data.incomeEvents : [];
    const safeExpenseEvents = Array.isArray(data.expenseEvents) ? data.expenseEvents : [];


    let currentAssets = {
        deposit: [], savings: [], investment: [], pension: [], realestate: [], car: [], loan: [], misc: []
    };
    Object.keys(assets).forEach(sector => {
        if (Array.isArray(assets[sector])) {
            currentAssets[sector] = assets[sector].map(asset => {
                const newAsset = { ...asset, _sector: sector }; // [수정] 로직 내에서 섹터 구분을 위해 태그 추가
                // [호환성] 기존 데이터의 추가납입액(extraContrib)이 있다면 월납입액으로 통합
                if (newAsset.extraContrib > 0) {
                    newAsset.monthlyContrib = (newAsset.monthlyContrib || 0) + newAsset.extraContrib;
                    delete newAsset.extraContrib;
                }
                // [호환성] 납입 출처가 없으면 기본값 설정
                if (!newAsset.monthlyContributionFrom) {
                    newAsset.monthlyContributionFrom = MONTHLY_INCOME_SOURCE;
                }
                return newAsset;
            });
        }
    });

    // [최적화] 루프 진입 전 필요한 계좌 참조 및 이벤트 인덱스 미리 계산
    let allAccountsFlat = Object.values(currentAssets).flat();
    // [Fix] 주계좌를 찾지 못할 때 첫 번째 계좌로 자동 할당하여 잉여금이 꼬이던 불합리한 폴백 제거
    let cashFlowAccount = allAccountsFlat.find(d => d.name === currentMainCashFlowAccount);
    
    // [수정] 날짜 기반 인덱스 계산
    // baseDate가 없으면 오늘 날짜 기준
    let baseYear, baseMonthIdx, baseDay;
    if (baseDate && /^\d{4}-\d{2}-\d{2}$/.test(baseDate)) {
        const parts = baseDate.split('-').map(Number);
        baseYear = parts[0];
        baseMonthIdx = parts[1] - 1; // 0-based
        baseDay = parts[2];
    } else {
        const now = new Date();
        baseYear = now.getFullYear();
        baseMonthIdx = now.getMonth();
        baseDay = now.getDate();
    }

    const precalculateEventIndices = (events) => events.map(event => ({
        ...event,
        // startMonth, endMonth는 YYYY-MM 형식을 유지한다고 가정 (UI 호환성)
        startIdx: typeof event.startMonth === 'string' ? getMonthDiff(`${baseYear}-${String(baseMonthIdx+1).padStart(2,'0')}`, event.startMonth) + 1 : event.startMonth,
        endIdx: typeof event.endMonth === 'string' ? getMonthDiff(`${baseYear}-${String(baseMonthIdx+1).padStart(2,'0')}`, event.endMonth) + 1 : event.endMonth,
        day: event.day || 30 // [수정] 날짜 미지정 시 월말(30일)로 가정하여 첫 달 시뮬레이션 누락 방지
    }));

    const incomeEventsWithIndices = precalculateEventIndices(safeIncomeEvents);
    const expenseEventsWithIndices = precalculateEventIndices(safeExpenseEvents);

    // [최적화] 루프 외부로 이동하여 불필요한 함수 재선언 방지
    const _internalCalculateTotal = (assetData) => {
        let sum = 0;
        Object.keys(assetData).forEach(sector => {
            const sectorSum = (assetData[sector] || []).reduce((s, a) => s + (a.amount || 0), 0);
            sum += (sector === 'loan') ? -sectorSum : sectorSum;
        });
        return sum;
    };

    for (let month = 0; month <= monthsToProject; month++) {
        // 현재 시뮬레이션 달의 정보 계산
        // month 0: 초기 상태 (baseDate 시점)
        // month 1: baseDate가 속한 달의 말일 (첫 달의 잔여 기간 시뮬레이션)
        // month 2~: 이후 매달 말일

        // 실제 달력상의 연/월 계산
        const simDate = new Date(baseYear, baseMonthIdx + (month === 0 ? 0 : month - 1), 1);
        const simYear = simDate.getFullYear();
        const simMonth = simDate.getMonth(); // 0-based
        const daysInSimMonth = new Date(simYear, simMonth + 1, 0).getDate(); // 해당 월의 총 일수

        // 이번 달 시뮬레이션 시작일 (첫 달은 baseDay, 이후는 1일)
        const startDayOfLoop = (month === 1) ? baseDay : 1;

        // [추가] 타임라인 페이즈 교체 로직
        while (currentPhaseIndex < sortedPhases.length && month === sortedPhases[currentPhaseIndex]._calcStartMonth && month > 0) {
            const phaseData = sortedPhases[currentPhaseIndex].data;
            if (phaseData) {
                let previousResidualAccountName = currentResidualAccount;

                if (phaseData.monthlySalary !== undefined) currentMonthlySalary = phaseData.monthlySalary;
                if (phaseData.monthlyExpenses !== undefined) currentSafeMonthlyExpenses = Array.isArray(phaseData.monthlyExpenses) ? phaseData.monthlyExpenses : [];
                if (phaseData.salaryDay !== undefined) currentSalaryDay = phaseData.salaryDay;
                if (phaseData.mainCashFlowAccount !== undefined) {
                    currentMainCashFlowAccount = phaseData.mainCashFlowAccount;
                }
                if (phaseData.residualAccount !== undefined) {
                    currentResidualAccount = phaseData.residualAccount;
                }
                
                if (phaseData.assets) {
                    // [보안] 미래 분기 편집 시 삭제된 자산(계좌 해지, 대출 완납 등)을 시뮬레이션에서도 완벽히 필터링 (유령 자산 방지)
                    // [Fix] phaseData.assets에 해당 섹터가 명시적으로 존재하는 경우에만 필터링을 수행하여 타 섹터 자산이 무고하게 삭제되는 버그 해결
                    // [Rework] 분기점 데이터 적용 로직을 재구성하여 안정성 강화.
                    // phaseData에 명시된 섹터만 수정하여, 다른 섹터(예: 연금)의 자산이 의도치 않게 삭제되는 문제를 원천 차단합니다.
                    Object.keys(phaseData.assets).forEach(sector => {
                        const phaseSectorOverrides = phaseData.assets[sector] || [];
                        let currentSectorAssets = [...(currentAssets[sector] || [])];
                        
                        // [Rework] 섹터 전체를 덮어쓰는 대신, 개별 자산별로 병합(Merge)하여 '추후 추가된 자산'이 증발하는 문제 해결
                        phaseSectorOverrides.forEach(pAsset => {
                            const existingIdx = currentSectorAssets.findIndex(a => a.id === pAsset.id || a.name === pAsset.name);
                            
                            if (existingIdx !== -1) {
                                if (pAsset.isDeleted) {
                                    currentSectorAssets.splice(existingIdx, 1);
                                } else {
                                    const existingAsset = currentSectorAssets[existingIdx];
                                    const isExplicitlyModified = pAsset.amount !== undefined || pAsset.monthlyContrib !== undefined;
                                    
                                    currentSectorAssets[existingIdx] = { 
                                        ...existingAsset, 
                                        ...pAsset,
                                        amount: pAsset.amount !== undefined ? pAsset.amount : existingAsset.amount,
                                        // [Fix] 분기에서 수정된 자산은 이번 달 이자/납입/잉여금 합산에서 제외하여 416.7만원 같은 오계산 방지
                                        _skipTransactionsThisMonth: isExplicitlyModified 
                                    };
                                }
                            } else if (pAsset.name) {
                                currentSectorAssets.push({ ...pAsset, _sector: sector, _skipTransactionsThisMonth: true });
                            }
                        });
                        
                        currentAssets[sector] = currentSectorAssets;
                    });
                    
                }
                
                // [Fix] 분기점 통과 시 전역 참조 배열을 확실히 덮어씌워 과거 잔액을 참조하던 치명적 버그 원천 해결
                allAccountsFlat = Object.values(currentAssets).flat();
                
                // [Fix] 주계좌 및 잉여금 계좌 참조 업데이트 (이름 기반으로 매번 새로 검색하여 무결성 확보)
                cashFlowAccount = allAccountsFlat.find(d => d.name === currentMainCashFlowAccount);
                // 주계좌가 없으면 잉여금 처리를 중단하기 위해 null 처리 (엉뚱한 계좌로 흐름 방지)
                if (!cashFlowAccount && currentMainCashFlowAccount) {
                    warnings.push({ month, year: simYear, monthNum: simMonth + 1, type: 'config', message: `주계좌(${currentMainCashFlowAccount})를 찾을 수 없습니다.` });
                }
                
                // [Fix] 잔여액 계좌 전환 시 '잔액 고립' 문제 완벽 해결
                if (previousResidualAccountName && currentResidualAccount && previousResidualAccountName !== currentResidualAccount) {
                    const oldRes = allAccountsFlat.find(a => a.name === previousResidualAccountName);
                    const newRes = allAccountsFlat.find(a => a.name === currentResidualAccount) || cashFlowAccount;
                    if (oldRes && newRes && oldRes.amount > 0) {
                        newRes.amount += oldRes.amount;
                        // 소수점 4자리 표준화 규격에 맞추어 보정
                        newRes.amount = Math.round(newRes.amount * 10000) / 10000;
                        oldRes.amount = 0;
                        warnings.push({ month, year: simYear, monthNum: simMonth + 1, type: 'transfer', message: `잔여액 자동저축 계좌 변경으로 인해 [${oldRes.name}]의 잔액이 ${newRes.name}로 일괄 이체되었습니다.` });
                    }
                }
            }
            currentPhaseIndex++;
        }

        if (month > 0) { // Skip initial state for calculations, only record it
            // 1. 이자/수익률 적용
            Object.keys(currentAssets).forEach(sector => {
                if (sector === 'loan') return; // 대출은 상환 단계에서 처리
                currentAssets[sector].forEach(asset => {
                    if (asset.amount > 0 && !asset._skipTransactionsThisMonth) {
                        const feeRate = (asset.feeRate || 0) / 100;
                        const effectiveRate = (asset.rate / 100) * (1 - feeRate);
                        
                        // [수정] 일할 계산 적용 (첫 달은 남은 일수만큼, 이후는 한 달 치)
                        const daysToApply = (month === 1) ? (daysInSimMonth - startDayOfLoop + 1) : 30; // 편의상 이후는 30일 기준(월리) 적용
                        const monthlyFactor = daysToApply / 30; // 30일 기준 비율
                        
                        const nextAmount = toD(asset.amount).mul(toD(1).add(toD(effectiveRate).div(12).mul(monthlyFactor)));
                        asset.amount = Number(nextAmount.toNumber().toFixed(4));
                    }
                });
            });

            // 2. 이벤트 적용
            incomeEventsWithIndices.forEach(event => {
                // 해당 월 범위 내에 있고, 이벤트 날짜가 시뮬레이션 기간(startDayOfLoop 이후)에 포함되는지 확인
                // [수정] 월 말일 보정 (예: 2월 31일 -> 2월 28일)
                const effectiveDay = Math.min(event.day, daysInSimMonth);
                const isDateValid = effectiveDay >= startDayOfLoop;
                if (month >= event.startIdx && month <= event.endIdx && isDateValid) {
                    if (currentAssets[event.targetSector] && currentAssets[event.targetSector][event.targetAsset]) {
                        if (!currentAssets[event.targetSector][event.targetAsset]._skipTransactionsThisMonth) {
                            currentAssets[event.targetSector][event.targetAsset].amount += event.amount;
                        }
                    }
                }
            });

            expenseEventsWithIndices.forEach(event => {
                const effectiveDay = Math.min(event.day, daysInSimMonth);
                const isDateValid = effectiveDay >= startDayOfLoop;
                if (month >= event.startIdx && month <= event.endIdx && isDateValid) {
                    const arr = currentAssets[event.targetSector];
                    if (arr && arr[event.targetAsset]) {
                        if (!arr[event.targetAsset]._skipTransactionsThisMonth) {
                            arr[event.targetAsset].amount = Math.max(0, arr[event.targetAsset].amount - event.amount);
                        }
                    }
                }
            });

            // 3. 현금 흐름 및 납입 처리
            // [Fix] 첫 달 시뮬레이션 시 날짜 기준으로 수입/지출을 필터링하면 예산 불균형(잔여액 폭발)이 발생하므로 항상 월 단위 전체 처리
            let currentMonthSalary = currentMonthlySalary;

            let currentMonthExpenseTotal = 0;
            currentSafeMonthlyExpenses.forEach(exp => {
                currentMonthExpenseTotal += (exp.amount || 0);
            });

            let cashInHand = currentMonthSalary - currentMonthExpenseTotal;

            // [참고] 이자 보정 로직은 위에서 '일할 계산'으로 대체되었으므로 제거하거나,
            // 현금 흐름 발생일 이후의 잔여 일수에 대한 이자를 추가하는 방식으로 정교화 가능하나 복잡도상 생략 (월말 일괄 처리 가정하되 포함 여부만 판단)

            // 3a. 월급 기반 월납입 (자산 증식)
            Object.keys(currentAssets).forEach(sector => {
                if (sector === 'loan') return;
                currentAssets[sector].forEach(asset => {
                    // [수정] 납입 출처가 기본값(월 고정수입)인 경우에만 월급(cashInHand)에서 차감
                    const source = asset.monthlyContributionFrom || MONTHLY_INCOME_SOURCE;
                    if (asset.monthlyContrib > 0 && source === MONTHLY_INCOME_SOURCE) {
                        const paymentAmount = asset.monthlyContrib;
                        cashInHand -= paymentAmount;
                        // [Fix] 분기에서 명시적으로 제어 중인 자산은 이번 달 자동 납입 스킵
                        if (!asset._skipTransactionsThisMonth) {
                            asset.amount += paymentAmount;
                        }
                    }
                });
            });

            // [추가] 3a-1. 대출 상환 (월급/고정수입 원천) - 계좌 배분 전 우선 차감
            (currentAssets.loan || []).forEach((loan) => {
                loan._processedThisMonth = false; // 플래그 초기화

                const simStartToLoanStart = getMonthDiff(loan.loanStartDate || `${baseYear}-${String(baseMonthIdx+1).padStart(2,'0')}`, `${baseYear}-${String(baseMonthIdx+1).padStart(2,'0')}`);
                const loanMonthAtSimMonth = month + simStartToLoanStart;

                // [수정] 대출 상환 만기 이후에도 잔액이 남았으면 계속 이자를 부과
                if (loanMonthAtSimMonth <= 0 || loan.amount <= 0) return;
                
                // 상환일 체크
                // 예산 완결성을 위해 상환 스킵 방지
                const isRepaymentDayPassed = false; 

                // 'salary' 또는 한글 라벨인 경우에만 처리 (UI 데이터 호환성 폴백)
                if (loan.repaymentAccount === 'salary' || loan.repaymentAccount === '월급(고정수입)') {
                    const monthlyRate = (loan.rate / 100) / 12;
                    const interestForMonth = loan.amount * monthlyRate;

                    // 1. 이자 가산 (상환일이 지나서 상환을 못 하더라도 이자는 발생)
                    if (!loan._skipTransactionsThisMonth) {
                        loan.amount += interestForMonth;
                    }

                    let totalScheduledPayment = 0;
                    let isMaturityPayment = false;

                    if (!isRepaymentDayPassed) {
                        // 2. 상환액 계산
                        const remainingMonths = Math.max(1, (loan.maturityMonth || 0) - loanMonthAtSimMonth + 1);
                        const baseAmount = loan._skipTransactionsThisMonth ? loan.amount : (loan.amount - interestForMonth);
                        const paymentInfo = calculateLoanPayment(baseAmount, loan.rate, remainingMonths, loan.repaymentMethod);
                        
                        totalScheduledPayment = (loan.monthlyContrib > 0 && loanMonthAtSimMonth <= loan.maturityMonth) ? loan.monthlyContrib : paymentInfo.payment;

                        // [수정] 만기가 지났는데 잔액이 남은 경우 (만기일시 제외) -> 전액 상환 강제 요구
                        if (loanMonthAtSimMonth > loan.maturityMonth && loan.repaymentMethod !== '만기일시') {
                            totalScheduledPayment = loan.amount;
                        }

                        // 만기일시 상환의 만기달(또는 지연된) 원금 상환 예약
                        if (loan.repaymentMethod === '만기일시' && loanMonthAtSimMonth >= loan.maturityMonth && loan.amount > 0) {
                            isMaturityPayment = true;
                        }
                    }

                    // 3. 상환 실행 (현금 보유액에서 차감)
                    if (totalScheduledPayment > 0) {
                        const actualPayment = Math.min(totalScheduledPayment, loan.amount);
                        cashInHand -= actualPayment;
                        if (!loan._skipTransactionsThisMonth) {
                            loan.amount -= actualPayment;
                        }
                    }

                    if (isMaturityPayment) {
                        const finalPrincipal = loan.amount;
                        cashInHand -= finalPrincipal;
                        if (!loan._skipTransactionsThisMonth) {
                            loan.amount -= finalPrincipal;
                        }
                    }

                    // 보정
                    loan.amount = Math.round(loan.amount * 10000) / 10000;
                    if (loan.amount < 0.01) loan.amount = 0;
                    loan.amount = Math.max(0, loan.amount);
                    
                    loan._processedThisMonth = true; // 처리 완료 표시
                }
            });

            if (cashInHand < 0) {
                warnings.push({ month, year: simYear, monthNum: simMonth + 1, type: 'cashflow', message: `월급 기반 월납입/대출상환이 가용 현금을 초과하여 자산에서 출금됩니다. (${Math.abs(cashInHand).toFixed(2)}만원 부족)` });
            }

            // [개선] 출금 계좌 계층 구조 (Withdrawal Hierarchy) 적용
            let deficit = -cashInHand;
            if (cashInHand >= 0) {
                const residualTarget = allAccountsFlat.find(d => d.name === currentResidualAccount) || cashFlowAccount;
                // [Fix] 잉여금이 엉뚱한 비상금 통장 등에 더해지지 않도록 residualTarget의 유효성과 스킵 플래그를 엄격히 체크
                if (residualTarget && !residualTarget._skipTransactionsThisMonth) {
                    residualTarget.amount += cashInHand;
                }
            } else {
                // 1. 주 계좌에서 먼저 차감
                if (cashFlowAccount && !cashFlowAccount._skipTransactionsThisMonth) {
                    const withdraw = Math.min(cashFlowAccount.amount, deficit);
                    cashFlowAccount.amount -= withdraw;
                    deficit -= withdraw;
                }
                // 2. 부족할 경우 투자 -> 저축 -> 기타 순으로 차감
                if (deficit > 0) {
                    const hierarchy = ['investment', 'savings', 'misc', 'pension', 'deposit'];
                    for (const sector of hierarchy) {
                        (currentAssets[sector] || []).forEach(asset => {
                            if (asset.name === currentMainCashFlowAccount || asset._skipTransactionsThisMonth) return;
                            const withdraw = Math.min(asset.amount, deficit);
                            asset.amount -= withdraw;
                            deficit -= withdraw;
                        });
                        if (deficit <= 0) break;
                    }
                }
                
                // [Fix] 모든 자산을 다 털어도 deficit이 남았다면, 잔여액 계좌를 마이너스로 만들어서 초과 부채(연체/오버드래프트) 상태를 수학적으로 유지
                if (deficit > 0) {
                    const residualTarget = allAccountsFlat.find(d => d.name === currentResidualAccount) || cashFlowAccount;
                    if (residualTarget && !residualTarget._skipTransactionsThisMonth) {
                        residualTarget.amount -= deficit;
                    }
                }
            }

            // 3b. 대출 상환 (계좌이체 기반)
            (currentAssets.loan || []).forEach((loan) => {
                if (loan._processedThisMonth) return; // 이미 처리된 대출 스킵

                const simStartToLoanStart = getMonthDiff(loan.loanStartDate || `${baseYear}-${String(baseMonthIdx+1).padStart(2,'0')}`, `${baseYear}-${String(baseMonthIdx+1).padStart(2,'0')}`);
                const loanMonthAtSimMonth = month + simStartToLoanStart;

                if (loanMonthAtSimMonth <= 0 || loan.amount <= 0) return;

                // [Fix] 매번 상환 계좌를 직접 조회하여 분기점 통과 후 발생하는 stale reference 버그를 원천 차단
                let repaymentAccount = allAccountsFlat.find(a => a.name === loan.repaymentAccount);
                
                if (!repaymentAccount && loan.repaymentAccount && loan.repaymentAccount !== 'salary' && loan.repaymentAccount !== '월급(고정수입)') {
                    repaymentAccount = cashFlowAccount || allAccountsFlat.find(a => a.name === currentResidualAccount);
                    if (!loan._missingAccountWarned) {
                        if (repaymentAccount) {
                            warnings.push({ month, year: simYear, monthNum: simMonth + 1, type: 'repayment', message: `[${loan.name}] 지정 상환계좌(${loan.repaymentAccount})가 없어 주계좌(${repaymentAccount.name})에서 대체 출금합니다.` });
                        } else {
                            warnings.push({ month, year: simYear, monthNum: simMonth + 1, type: 'repayment', message: `[${loan.name}] 상환계좌(${loan.repaymentAccount}) 및 대체 주계좌가 없어 상환이 보류됩니다.` });
                        }
                        loan._missingAccountWarned = true;
                    }
                }
                // 예산 완결성을 위해 상환 스킵 방지
                const isRepaymentDayPassed = false; 

                const monthlyRate = (loan.rate / 100) / 12;
                const interestForMonth = loan.amount * monthlyRate;

                // 1. 이자 가산 (상환 계좌가 연결된 경우에만 정상 가산, 완전 미지정 시 폭증 방지)
                if (!loan._skipTransactionsThisMonth && repaymentAccount) {
                    loan.amount += interestForMonth;
                }

                let totalScheduledPayment = 0;
                let isMaturityPayment = false;

                if (!isRepaymentDayPassed && repaymentAccount) {
                    // 2. 상환액 계산 (가산 전 원금 기준)
                    const remainingMonths = Math.max(1, (loan.maturityMonth || 0) - loanMonthAtSimMonth + 1);
                    const baseAmount = loan._skipTransactionsThisMonth ? loan.amount : (loan.amount - interestForMonth);
                    const paymentInfo = calculateLoanPayment(baseAmount, loan.rate, remainingMonths, loan.repaymentMethod);

                    totalScheduledPayment = (loan.monthlyContrib > 0 && loanMonthAtSimMonth <= loan.maturityMonth) ? loan.monthlyContrib : paymentInfo.payment;
                    
                    if (loanMonthAtSimMonth > loan.maturityMonth && loan.repaymentMethod !== '만기일시') {
                        totalScheduledPayment = loan.amount;
                    }

                    if (loan.repaymentMethod === '만기일시' && loanMonthAtSimMonth >= loan.maturityMonth && loan.amount > 0) {
                        isMaturityPayment = true;
                    }
                }

                if (totalScheduledPayment > 0 && repaymentAccount) {
                    const isSourceLoan = repaymentAccount._sector === 'loan';
                    const actualRepayment = isSourceLoan 
                        ? Math.min(totalScheduledPayment, loan.amount) 
                        : Math.min(totalScheduledPayment, repaymentAccount.amount, loan.amount);

                    if (!repaymentAccount._skipTransactionsThisMonth) {
                        if (isSourceLoan) repaymentAccount.amount += actualRepayment;
                        else repaymentAccount.amount -= actualRepayment;
                    }

                    // 3. 상환액 전체 차감
                    if (!loan._skipTransactionsThisMonth) {
                        loan.amount -= actualRepayment;
                    }

                    if (actualRepayment < totalScheduledPayment && !repaymentAccount._skipTransactionsThisMonth) {
                        warnings.push({ month, year: simYear, monthNum: simMonth + 1, type: 'repayment', message: `[${loan.name}] 잔액 부족으로 상환액 ${totalScheduledPayment.toFixed(2)}만원 중 ${actualRepayment.toFixed(2)}만원만 상환되었습니다.` });
                    }
                }

                if (isMaturityPayment && repaymentAccount) {
                    const finalPrincipal = loan.amount;
                    const isSourceLoan = repaymentAccount._sector === 'loan';
                    const actualFinalRepayment = isSourceLoan ? finalPrincipal : Math.min(finalPrincipal, repaymentAccount.amount);
                    
                    if (!repaymentAccount._skipTransactionsThisMonth) {
                        if (isSourceLoan) repaymentAccount.amount += actualFinalRepayment;
                        else repaymentAccount.amount -= actualFinalRepayment;
                    }

                    if (!loan._skipTransactionsThisMonth) {
                        loan.amount -= actualFinalRepayment;
                    }

                    if (actualFinalRepayment < finalPrincipal && !repaymentAccount._skipTransactionsThisMonth) {
                        warnings.push({ month, year: simYear, monthNum: simMonth + 1, type: 'repayment', message: `[${loan.name}] 만기 원금 상환 실패. [${repaymentAccount.name}] 잔액 부족.` });
                    }
                }

                // 부동 소수점 오차 보정 및 0원 처리
                loan.amount = Math.round(loan.amount * 10000) / 10000;
                if (loan.amount < 0.01) loan.amount = 0;
                loan.amount = Math.max(0, loan.amount);
                
                if (repaymentAccount) {
                    repaymentAccount.amount = Math.round(repaymentAccount.amount * 10000) / 10000;
                }
            });

            // 3c. 월수입 외 다른 통장에서의 납입 (계좌이체)
            Object.keys(currentAssets).forEach(sector => {
                currentAssets[sector].forEach(asset => {
                    // [수정] 기본값이 아닌 경우(즉, 특정 계좌 이름인 경우) 이체 로직 수행
                    if (asset.monthlyContrib > 0 && asset.monthlyContributionFrom && asset.monthlyContributionFrom !== MONTHLY_INCOME_SOURCE) {
                        // 참조를 깨뜨리지 않도록 수정
                        const fromAccount = allAccountsFlat.find(d => d.name === asset.monthlyContributionFrom);
                        if (fromAccount) {
                            // [수정] 출처가 대출(loan)인 경우 부채를 증가시키고(한도 체크는 복잡하므로 생략), 자산인 경우 잔액 차감
                            const isSourceLoan = fromAccount._sector === 'loan';
                            const actualDeduction = isSourceLoan 
                                ? asset.monthlyContrib 
                                : Math.min(asset.monthlyContrib, fromAccount.amount);

                            if (!fromAccount._skipTransactionsThisMonth) {
                                if (isSourceLoan) fromAccount.amount += actualDeduction;
                                else fromAccount.amount -= actualDeduction;
                            }

                            if (!asset._skipTransactionsThisMonth) {
                                if (sector === 'loan') {
                                    asset.amount = Math.max(0, asset.amount - actualDeduction);
                                } else {
                                    asset.amount += actualDeduction;
                                }
                            }

                            if (actualDeduction < asset.monthlyContrib && !fromAccount._skipTransactionsThisMonth) {
                                warnings.push({
                                    month, year: simYear, monthNum: simMonth + 1, type: 'transfer',
                                    message: `[${fromAccount.name}] 잔액 부족으로 [${asset.name}]에 ${asset.monthlyContrib}만원 이체 중 ${actualDeduction.toFixed(2)}만원만 실행되었습니다.`
                                });
                            }

                            // 부동 소수점 오차 보정
                            asset.amount = Math.round(asset.amount * 10000) / 10000;
                            fromAccount.amount = Math.round(fromAccount.amount * 10000) / 10000;
                        }
                    }
                });
            });
            
            // [Fix] 시뮬레이션 과정에서 누적되는 미세한 부동 소수점 오차를 매월 말 일괄 보정 (Rounding Consistency)
            Object.keys(currentAssets).forEach(sector => {
                currentAssets[sector].forEach(asset => {
                    asset.amount = Math.round(asset.amount * 10000) / 10000;
                    delete asset._skipTransactionsThisMonth; // 플래그 초기화
                });
            });
        }

        // Record current state
        const netAssets = _internalCalculateTotal(currentAssets);
        const grossAssets = Object.keys(currentAssets).filter(k=>k!=='loan').reduce((s,k)=> s + (currentAssets[k]||[]).reduce((sum,a)=>sum+(a.amount||0),0),0);
        const loanSum = (currentAssets['loan']||[]).reduce((s,a)=> s+(a.amount||0), 0);
        const totalAssets = grossAssets; // '총자산'은 자산의 총합이므로 grossAssets와 동일하게 맞춤 (자산+부채는 회계적으로 무의미)

        const sectorTotals = {};
        Object.keys(currentAssets).forEach(sector => {
            const sectorSum = (currentAssets[sector]||[]).reduce((sum, asset) => sum + (asset.amount || 0), 0);
            sectorTotals[sector] = { amount: sectorSum, percentage: (sector !== 'loan' && grossAssets > 0) ? (sectorSum / grossAssets * 100) : 0 };
        });

        const itemTotals = {};
        Object.keys(currentAssets).forEach(sector => {
            itemTotals[sector] = (currentAssets[sector]||[]).map(asset => ({
                id: asset.id, // [개선] 비교를 위해 id 포함
                name: asset.name,
                amount: asset.amount,
                percentage: (sectorTotals[sector]?.amount > 0) ? (asset.amount / sectorTotals[sector].amount * 100) : 0
            }));
        });

        monthlyProjections.push({
            month: month,
            total: totalAssets,
            gross: grossAssets,
            net: netAssets,
            sectorTotals: sectorTotals,
            itemTotals: itemTotals,
            // 매달 전체 자산 객체를 복사하는 대신, 마지막 달만 복사하도록 최적화 (내부 참조 제거)
            assets: month === monthsToProject ? JSON.parse(JSON.stringify(currentAssets, (k, v) => (k.startsWith('_')) ? undefined : v)) : null
        });
    }
    // [Fix] 히스토리 데이터가 시뮬레이션 결과에 휩쓸려 사라지던 치명적 버그 수정 (데이터 보존 보장)
    return { projections: monthlyProjections, warnings, history: data.history };
};

// [추가] 재시도 로직을 포함한 타임아웃 헬퍼 함수
const withRetry = async (fn, maxAttempts = 3, timeoutMs = 12000, delayMs = 2000, onRetry) => {
    let lastError;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
            return await Promise.race([
                fn(),
                new Promise((_, reject) => 
                    setTimeout(() => reject(new Error(`요청 시간이 초과되었습니다. (${timeoutMs / 1000}초)`)), timeoutMs)
                )
            ]);
        } catch (error) {
            lastError = error;
            if (attempt < maxAttempts) {
                if (onRetry) onRetry(attempt + 1, maxAttempts);
                await new Promise(resolve => setTimeout(resolve, delayMs));
            }
        }
    }
    throw lastError;
};

// [추가] 바이너리 변환 헬퍼
const bufferToBase64 = (buffer) => {
    let binary = '';
    const bytes = new Uint8Array(buffer);
    const len = bytes.byteLength;
    for (let i = 0; i < len; i++) {
        binary += String.fromCharCode(bytes[i]);
    }
    return window.btoa(binary);
};

const base64ToBuffer = (base64) => {
    const binary_string = window.atob(base64);
    const len = binary_string.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
        bytes[i] = binary_string.charCodeAt(i);
    }
    return bytes.buffer;
};

// [수정] Web Crypto API (AES-GCM) 기반 암호화 (Async)
const encryptData = async (data, password) => {
    if (!password) throw new Error('Encryption key is missing or invalid');
    if (!window.pako) throw new Error('pako library not loaded');

    // 1. Compress Data
    const jsonStr = JSON.stringify(data);
    const compressed = window.pako.deflate(jsonStr);

    // 2. Generate Salt & IV
    const salt = window.crypto.getRandomValues(new Uint8Array(16));
    const iv = window.crypto.getRandomValues(new Uint8Array(12));

    // 3. Import Password & Derive Key (PBKDF2)
    const enc = new TextEncoder();
    const keyMaterial = await window.crypto.subtle.importKey("raw", enc.encode(password), { name: "PBKDF2" }, false, ["deriveKey"]);
    const key = await window.crypto.subtle.deriveKey({ name: "PBKDF2", salt: salt, iterations: 100000, hash: "SHA-256" }, keyMaterial, { name: "AES-GCM", length: 256 }, false, ["encrypt"]);

    // 4. Encrypt (AES-GCM)
    const ciphertext = await window.crypto.subtle.encrypt({ name: "AES-GCM", iv: iv }, key, compressed);

    // 5. Pack: salt(16) + iv(12) + ciphertext
    const combined = new Uint8Array(salt.length + iv.length + ciphertext.byteLength);
    combined.set(salt);
    combined.set(iv, salt.length);
    combined.set(new Uint8Array(ciphertext), salt.length + iv.length);

    return 'v2:' + bufferToBase64(combined);
};

// [수정] Web Crypto API (AES-GCM) 기반 복호화 (Async, Hybrid)
const decryptData = async (ciphertext, password) => {
    if (!password) throw new Error('Decryption key is missing or invalid');

    // Step 1: Check Version (V2)
    if (ciphertext.startsWith('v2:')) {
        try {
            const raw = base64ToBuffer(ciphertext.slice(3));
            const bytes = new Uint8Array(raw);
            const salt = bytes.slice(0, 16);
            const iv = bytes.slice(16, 28);
            const data = bytes.slice(28);

            const enc = new TextEncoder();
            const keyMaterial = await window.crypto.subtle.importKey("raw", enc.encode(password), { name: "PBKDF2" }, false, ["deriveKey"]);
            const key = await window.crypto.subtle.deriveKey({ name: "PBKDF2", salt: salt, iterations: 100000, hash: "SHA-256" }, keyMaterial, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
            
            const decrypted = await window.crypto.subtle.decrypt({ name: "AES-GCM", iv: iv }, key, data);
            const decompressed = window.pako.inflate(new Uint8Array(decrypted), { to: 'string' });
            return JSON.parse(decompressed);
        } catch (e) {
            // [보안] Auth Tag 검증 실패 시 상세 내용 없이 즉시 에러 반환 (Oracle Attack 방지)
            throw new Error('Decryption failed (V2): Invalid key or corrupted data');
        }
    }

    // Step 3 (V1): Legacy CryptoJS (AES-CBC) Fallback
    if (!window.CryptoJS || !window.pako) throw new Error('CryptoJS or pako library not loaded');
    const decrypted = window.CryptoJS.AES.decrypt(ciphertext, password);
    if (decrypted.sigBytes <= 0) throw new Error('Decryption failed: Invalid key or corrupted data');
    const typedArray = new Uint8Array(decrypted.sigBytes);
    const words = decrypted.words;
    for (let i = 0; i < decrypted.sigBytes; i++) {
        typedArray[i] = (words[i >>> 2] >>> (24 - (i % 4) * 8)) & 0xff;
    }
    const decompressed = window.pako.inflate(typedArray, { to: 'string' });
    return JSON.parse(decompressed);
};

// [추가] 색상 이름으로 RGB 값 반환
const getRGB = (colorName) => {
    const colors = {
        blue: '59, 130, 246',
        green: '34, 197, 94',
        orange: '249, 115, 22',
        purple: '168, 85, 247',
        yellow: '234, 179, 8',
        cyan: '6, 182, 212',
        gray: '107, 114, 128',
        red: '239, 68, 68',
        indigo: '79, 70, 229',
        rose: '244, 63, 94',
        emerald: '16, 185, 129',
        amber: '245, 158, 11',
        sky: '14, 165, 233',
        slate: '71, 85, 105',
        teal: '20, 184, 166',
        pink: '236, 72, 153',
        deposit: '59, 130, 246',
        savings: '34, 197, 94',
        investment: '249, 115, 22',
        pension: '168, 85, 247',
        realestate: '245, 158, 11',
        car: '6, 182, 212',
        loan: '107, 114, 128',
        misc: '107, 114, 128'
    };
    if (!colorName || typeof colorName !== 'string') return colors['gray'];
    return colors[colorName.toLowerCase()] || colors['gray'];
};

// [추가] 차트 그라데이션 생성 함수
const createGradient = (ctx, colors) => {
    if (!ctx || !colors) return colors?.start || '#3b82f6';
    const gradient = ctx.createLinearGradient(0, 0, 0, 400);
    gradient.addColorStop(0, colors?.start || '#3b82f6');
    gradient.addColorStop(1, colors?.end || '#1d4ed8');
    return gradient;
};

// [수정] 암호화 키 생성 로직 (Pepper 전략 적용)
const getEncryptionKey = (mode, secret, email, securityKey) => {
    const placeholder = '__SECURITY' + '_KEY__';
    if (!securityKey || securityKey.includes(placeholder)) return null;
    
    if (mode === 'secure') {
        // Secure Mode: User Secret + System Pepper
        return secret ? secret + securityKey : null;
    }
    
    // Normal Mode: Email + System Pepper
    return email + securityKey;
};

const validateSupabaseConfig = () => {
    const getVal = (k) => window.getVaultConfig ? window.getVaultConfig(k) : null;
    const isInvalid = (val, ph) => !val || val === ph || (typeof val === 'string' && val.includes(ph));
    
    const url = isInvalid(getVal('SUPABASE_URL'), '__SUPABASE' + '_URL__') ? null : getVal('SUPABASE_URL');
    const key = isInvalid(getVal('SUPABASE_KEY'), '__SUPABASE' + '_KEY__') ? null : getVal('SUPABASE_KEY');
    const sec = isInvalid(getVal('SECURITY_KEY'), '__SECURITY' + '_KEY__') ? null : getVal('SECURITY_KEY');

    if (!url || !key) {
        console.warn("⚠️ Supabase Config Missing or Invalid: App will run in Local Storage Mode.");
    }
    
    return { SUPABASE_URL: url, SUPABASE_KEY: key, SECURITY_KEY: sec };
};

const generateCSV = (appData) => {
    if (!appData) return '';
    const months = appData.projectionMonths || 120;
    const result = calculateMonthlyProjection(appData, months);
    if (!result || !result.projections) return '계산 오류';

    // [수정] 경고(예산 부족 등) 발생 시점 파악하여 그 전까지만 데이터 필터링
    let cutoffMonth = months + 1;
    if (result.warnings && result.warnings.length > 0) {
        for (const w of result.warnings) {
            if (w.month === '설정') {
                cutoffMonth = 0;
                break;
            }
            if (typeof w.month === 'number' && w.month < cutoffMonth) {
                cutoffMonth = w.month;
            }
        }
    }

    const projections = result.projections.filter(p => p.month < cutoffMonth);

    const assetHeaders = new Map();
    const assetMeta = new Map();

    // 자산별 메타데이터(수익률, 수수료) 수집
    Object.keys(appData.assets || {}).forEach(sector => {
        (appData.assets[sector] || []).forEach(a => {
            assetMeta.set(a.id, { rate: a.rate || 0, feeRate: a.feeRate || 0 });
        });
    });
    (appData.futurePhases || []).forEach(phase => {
        if (phase.data && phase.data.assets) {
            Object.keys(phase.data.assets).forEach(sector => {
                (phase.data.assets[sector] || []).forEach(a => {
                    if (!assetMeta.has(a.id)) {
                        assetMeta.set(a.id, { rate: a.rate || 0, feeRate: a.feeRate || 0 });
                    }
                });
            });
        }
    });

    // 시뮬레이션 과정에서 등장하는 모든 자산 컬럼 수집
    projections.forEach(p => {
        if (!p.itemTotals) return;
        Object.keys(p.itemTotals).forEach(sector => {
            p.itemTotals[sector].forEach(item => {
                if (!assetHeaders.has(item.id)) {
                    assetHeaders.set(item.id, { name: item.name, sector });
                }
            });
        });
    });

    const assetKeys = Array.from(assetHeaders.keys());
    
    let csv = '\ufeff'; // BOM for Excel
    
    // 헤더 행 생성 (수익률, 수수료율 포함)
    const headers = ['개월차', '연/월', '총자산(부채포함)', '순자산(내돈)'];
    assetKeys.forEach(id => {
        const info = assetHeaders.get(id);
        const meta = assetMeta.get(id) || { rate: 0, feeRate: 0 };
        const sectorName = window.sectorInfo && window.sectorInfo[info.sector] ? window.sectorInfo[info.sector].name : info.sector;
        headers.push(`"[${sectorName}] ${info.name} (수익률 ${meta.rate}%, 수수료 ${meta.feeRate}%)"`);
    });
    csv += headers.join(',') + '\n';

    const baseDate = appData.baseDate || new Date().toISOString().slice(0, 10);
    const [bY, bM] = baseDate.split('-').map(Number);

    // 데이터 행 생성
    projections.forEach(p => {
        const d = new Date(bY, bM - 1 + p.month, 1);
        const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        
        const row = [
            p.month,
            dateStr,
            Math.round(p.gross),
            Math.round(p.net)
        ];
        
        const monthAssetValues = new Map();
        if (p.itemTotals) {
            Object.keys(p.itemTotals).forEach(sector => {
                p.itemTotals[sector].forEach(item => {
                    monthAssetValues.set(item.id, Math.round(item.amount));
                });
            });
        }
        
        assetKeys.forEach(id => {
            row.push(monthAssetValues.get(id) || 0);
        });
        
        csv += row.join(',') + '\n';
    });

    // 경고 메시지로 인한 컷오프 안내
    if (cutoffMonth <= months && cutoffMonth > 0) {
        csv += `\n"※ 현금 흐름 문제 등 시뮬레이션 경고 발생으로 인해 ${cutoffMonth}개월차 이후의 데이터는 제외되었습니다."\n`;
    } else if (cutoffMonth === 0) {
        csv += `\n"※ 초기 설정 경고 발생으로 인해 시뮬레이션 데이터가 출력되지 않았습니다."\n`;
    }

    return csv;
};

const parseCSV = (text) => {
    // [수정] BOM(Byte Order Mark) 제거하여 첫 줄 파싱 오류 방지
    const cleanText = text.replace(/^\uFEFF/, '');
    const lines = cleanText.split(/\r?\n/);
    const result = {
        assets: { deposit: [], savings: [], investment: [], pension: [], realestate: [], car: [], loan: [], misc: [] },
        monthlyExpenses: [],
        incomeEvents: [],
        expenseEvents: [],
        monthlySalary: 0,
        salaryDay: 25,
        baseDate: '',
        targetAmount: 0,
        rebalancingTargets: {},
        itemTargets: {},
        memo: []
    };

    let currentSection = '';
    let hasValidSection = false;

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line) continue;

        if (line.startsWith('##')) {
            currentSection = line.replace('##', '').trim();
            hasValidSection = true;
            continue;
        }
        if (line.startsWith('항목,값') || line.startsWith('섹터') || line.startsWith('항목명') || line.startsWith('유형') || line.startsWith('항목ID') || line.startsWith('ID,제목')) continue;

        // CSV split logic handling quotes
        const parts = [];
        let currentPart = '';
        let inQuotes = false;
        for (let j = 0; j < line.length; j++) {
            const char = line[j];
            if (char === '"') {
                if (inQuotes && line[j+1] === '"') {
                    currentPart += '"';
                    j++;
                } else {
                    inQuotes = !inQuotes;
                }
            } else if (char === ',' && !inQuotes) {
                parts.push(currentPart);
                currentPart = '';
            } else {
                currentPart += char;
            }
        }
        parts.push(currentPart);

        if (currentSection === '기본 정보') {
            if (parts[0] === '월 고정 수입') result.monthlySalary = Number(parts[1]);
            if (parts[0] === '고정 수입일') result.salaryDay = Number(parts[1]);
            if (parts[0] === '기준일') result.baseDate = parts[1];
            if (parts[0] === '목표 금액') result.targetAmount = Number(parts[1]);
        } else if (currentSection === '자산 목록') {
            if (parts.length < 3) continue;
            const sector = parts[0].trim();
            
            // [수정] 유효하지 않은 섹터 키가 들어올 경우 건너뛰기 (에러 방지)
            if (!result.assets.hasOwnProperty(sector)) {
                continue;
            }
            
            result.assets[sector].push({
                id: parts[12] || (Date.now() + Math.random()), // [수정] ID 복원 또는 생성
                name: parts[1],
                amount: Number(parts[2]) || 0,
                rate: Number(parts[3]) || 0,
                feeRate: Number(parts[4]) || 0,
                monthlyContrib: Number(parts[5]) || 0,
                monthlyContributionFrom: (parts[6] || '').trim() || MONTHLY_INCOME_SOURCE,
                memo: parts[7] || '',
                maturityMonth: Number(parts[8]) || 0,
                loanStartDate: parts[9] || '',
                repaymentMethod: parts[10] || '',
                repaymentAccount: parts[11] || ''
            });
        } else if (currentSection === '월 고정 지출') {
            result.monthlyExpenses.push({
                name: parts[0],
                amount: Number(parts[1]) || 0,
                day: Number(parts[2]) || 15
            });
        } else if (currentSection === '이벤트') {
            const event = {
                name: parts[1],
                amount: Number(parts[2]) || 0,
                startMonth: parts[3],
                endMonth: parts[4],
                targetSector: parts[5],
                day: Number(parts[6]) || 1,
                targetAsset: 0
            };
            if (parts[0] === '수입') result.incomeEvents.push(event);
            else result.expenseEvents.push(event);
        } else if (currentSection === '리밸런싱 목표(섹터)') {
            if (parts.length >= 2) result.rebalancingTargets[parts[0]] = Number(parts[1]);
        } else if (currentSection === '리밸런싱 목표(항목)') {
            if (parts.length >= 2) result.itemTargets[parts[0]] = Number(parts[1]);
        } else if (currentSection === '메모') {
            if (parts.length >= 3) { // 하위 호환성 유지
                result.memo.push({
                    id: parts[0],
                    title: parts[1],
                    content: parts[2],
                    isPinned: parts[3] === 'true',
                    createdAt: parts[4] ? Number(parts[4]) : Date.now(),
                    updatedAt: parts[5] ? Number(parts[5]) : Date.now()
                });
            }
        }
    }

    if (!hasValidSection) {
        throw new Error('유효한 CSV 형식이 아닙니다. (섹션 헤더를 찾을 수 없습니다)');
    }

    return result;
};

// [추가] 데이터 압축 (Base64)
const compressData = (data) => {
    if (!window.pako) throw new Error('pako library not loaded');
    const jsonString = JSON.stringify(data);
    const compressedDataArray = window.pako.deflate(jsonString);
    // 대용량 데이터 처리를 위해 String.fromCharCode.apply 대신 반복문 사용
    let binaryString = '';
    const len = compressedDataArray.length;
    for (let i = 0; i < len; i++) {
        binaryString += String.fromCharCode(compressedDataArray[i]);
    }
    return btoa(binaryString);
};

// [추가] 데이터 압축 해제 (Base64)
const decompressData = (base64String) => {
    if (!window.pako) throw new Error('pako library not loaded');
    
    try {
        const binaryString = atob(base64String.trim());
        const len = binaryString.length;
        const compressedDataArray = new Uint8Array(len);
        for (let i = 0; i < len; i++) {
            compressedDataArray[i] = binaryString.charCodeAt(i);
        }
        const jsonString = window.pako.inflate(compressedDataArray, { to: 'string' });
        return JSON.parse(jsonString);
    } catch (e) {
        // [수정] atob 디코딩 실패(한글 포함 등) 시 일반 JSON으로 파싱 시도 (Fallback)
        try {
            return JSON.parse(base64String);
        } catch (jsonErr) {
            throw new Error('데이터 형식이 올바르지 않습니다.');
        }
    }
};

// [추가] CORS 프록시 경쟁 호출 유틸리티 (성능 및 안정성 대폭 개선)
const fetchWithProxyRace = async (targetUrl, responseType = 'json', timeoutMs = 5000) => {
    const proxies = [
        u => `https://corsproxy.io/?${encodeURIComponent(u)}`,
        u => `https://api.allorigins.win/raw?url=${encodeURIComponent(u)}`,
        u => `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(u)}`
    ];

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    const promises = proxies.map(async (proxyFn) => {
        const url = proxyFn(targetUrl);
        const response = await fetch(url, { signal: controller.signal });
        if (!response.ok) throw new Error(`HTTP error ${response.status} from proxy`);
        
        const text = await response.text();
        if (!text || text.trim() === '') throw new Error("Empty response from proxy");
        
        let data;
        try {
            data = JSON.parse(text);
        } catch (e) {
            if (responseType === 'text') return text;
            throw e;
        }

        if (data && data.contents) {
            try {
                data = typeof data.contents === 'string' ? JSON.parse(data.contents) : data.contents;
            } catch (e) {
                if (responseType === 'text') return data.contents;
                throw e;
            }
        }
        return data;
    });

    try {
        const fastestData = await Promise.any(promises);
        clearTimeout(timeoutId);
        return fastestData;
    } catch (err) {
        clearTimeout(timeoutId);
        console.error("All proxies failed for URL:", targetUrl, err);
        throw err;
    }
};

// [추가] 토스증권 OpenAPI OAuth 2.0 access token 발급 및 캐싱
// [추가] 토스 OpenAPI 전용 CORS 프록시 경쟁 호출 유틸리티
const fetchTossWithProxy = async (targetUrl, options = {}) => {
    // openapi.tossinvest.com 호출 주소를 로컬 proxy 경로인 /toss-api로 치환
    const proxiedUrl = targetUrl.replace('https://openapi.tossinvest.com', '/toss-api');
    return await fetch(proxiedUrl, options);
};

// [추가] 토스증권 OpenAPI OAuth 2.0 access token 발급 및 캐싱 (401 만료 시 자동 갱신 지원)
const getTossToken = async (clientId, clientSecret, forceRefresh = false) => {
    const cachedToken = localStorage.getItem('toss_access_token');
    const expiry = localStorage.getItem('toss_token_expiry');
    
    if (!forceRefresh && cachedToken && expiry && Number(expiry) > Date.now() + 300000) {
        return cachedToken;
    }
    
    localStorage.removeItem('toss_access_token');
    try {
        const cleanId = String(clientId || '').replace(/[\s\u200B\uFEFF]/g, '');
        const cleanSecret = String(clientSecret || '').replace(/[\s\u200B\uFEFF]/g, '');

        const response = await fetchTossWithProxy('https://openapi.tossinvest.com/oauth2/token', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded'
            },
            body: new URLSearchParams({
                grant_type: 'client_credentials',
                client_id: cleanId,
                client_secret: cleanSecret
            })
        });
        
        if (!response.ok) {
            const errText = await response.text();
            if (response.status === 403 || response.status === 429) {
                if (typeof window !== 'undefined' && window.triggerTossCircuitBreaker) {
                    window.triggerTossCircuitBreaker(response.status, errText);
                }
            }
            throw new Error(`Token fetch failed: ${response.status} ${errText}`);
        }
        
        const data = await response.json();
        if (data.access_token) {
            localStorage.setItem('toss_access_token', data.access_token);
            const expiresMs = (data.expires_in || 3600) * 1000;
            localStorage.setItem('toss_token_expiry', (Date.now() + expiresMs).toString());
            return data.access_token;
        } else {
            throw new Error("No access_token in response");
        }
    } catch (e) {
        console.error("Toss Token Fetch Error:", e);
        throw e;
    }
};

// [핵심] 당일 전일 종가(Prev Close) 캐시 및 캔들 기반 실시간 동기화 엔진
const tossPrevCloseCache = new Map();

const getTossPrevCloseKey = (symbol, dateStr) => `toss_prev_close_${symbol}_${dateStr}`;

const getCachedTossPrevClose = (symbol, dateStr) => {
    if (!symbol) return null;
    const cleanSym = symbol.trim().toUpperCase().replace(/\.[A-Z]+$/i, '');
    if (tossPrevCloseCache.has(cleanSym)) {
        const item = tossPrevCloseCache.get(cleanSym);
        if (item && item.date === dateStr) return item.price;
    }
    try {
        const val = localStorage.getItem(getTossPrevCloseKey(cleanSym, dateStr));
        if (val) {
            const num = Number(val);
            if (num > 0) {
                tossPrevCloseCache.set(cleanSym, { date: dateStr, price: num });
                return num;
            }
        }
    } catch (e) {}
    return null;
};

const setCachedTossPrevClose = (symbol, dateStr, price) => {
    if (!symbol || !price || price <= 0) return;
    const cleanSym = symbol.trim().toUpperCase().replace(/\.[A-Z]+$/i, '');
    tossPrevCloseCache.set(cleanSym, { date: dateStr, price: Number(price) });
    try {
        localStorage.setItem(getTossPrevCloseKey(cleanSym, dateStr), String(price));
    } catch (e) {}
};

// 캔들 데이터로부터 정확한 '전일 종가' 추출
const extractPrevCloseFromCandles = (symbol, candles) => {
    if (!Array.isArray(candles) || candles.length === 0) return null;
    const isKorean = /^\d{6}$/.test(symbol);
    const kstToday = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
    
    let targetToday = kstToday;
    if (!isKorean) {
        try {
            targetToday = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date());
        } catch (e) {
            targetToday = kstToday;
        }
    }
    
    const latest = candles[0];
    const latestDate = (latest.timestamp || '').slice(0, 10);
    
    // 최신 봉이 오늘자 봉이면, 전일 종가는 candles[1].closePrice
    if (latestDate === targetToday && candles.length >= 2) {
        const prev = candles[1];
        const val = Number(prev.closePrice || prev.close || prev.lastPrice);
        if (val > 0) return val;
    }
    
    // 오늘자 봉이 아직 생성되지 않은 경우(장 시작 전 등) 최신 봉이 곧 직전 장 마감 종가
    const val = Number(latest.closePrice || latest.close || latest.lastPrice);
    if (val > 0) return val;
    
    return null;
};

// 미캐시 심볼들의 전일 종가를 캔들 API로 백그라운드 일괄 동기화 (10 TPS 제한 준수: 4개씩 분할 호출)
let isFetchingPrevCloses = false;
const syncMissingPrevCloses = async (symbols, token, dateStr) => {
    if (isFetchingPrevCloses || !token) return;
    isFetchingPrevCloses = true;
    try {
        const missing = symbols.filter(s => !getCachedTossPrevClose(s, dateStr));
        if (missing.length === 0) return;
        
        const batchSize = 4;
        for (let i = 0; i < missing.length; i += batchSize) {
            const batch = missing.slice(i, i + batchSize);
            await Promise.all(batch.map(async (sym) => {
                try {
                    const cleaned = sym.trim().toUpperCase().replace(/\.[A-Z]+$/i, '');
                    const url = `https://openapi.tossinvest.com/api/v1/candles?symbol=${cleaned}&interval=1d&count=2&adjusted=true`;
                    const res = await fetchTossWithProxy(url, {
                        method: 'GET',
                        headers: { 'Authorization': `Bearer ${token}` }
                    });
                    if (res.ok) {
                        const d = await res.json();
                        const candles = d.result?.candles;
                        const prevClose = extractPrevCloseFromCandles(cleaned, candles);
                        if (prevClose && prevClose > 0) {
                            setCachedTossPrevClose(cleaned, dateStr, prevClose);
                            setCachedTossPrevClose(sym, dateStr, prevClose);
                        }
                    }
                } catch (err) {
                    console.warn(`Failed to fetch prevClose candle for ${sym}:`, err);
                }
            }));
            if (i + batchSize < missing.length) {
                await new Promise(r => setTimeout(r, 200));
            }
        }
    } finally {
        isFetchingPrevCloses = false;
    }
};

// [추가] 토스증권 OpenAPI 다중 현재가 조회
// 단일 심볼 토스 시세 조회 헬퍼 (400 발생 시 단건 해체 fallback 용)
const fetchSingleTossQuote = async (symbol, token) => {
    try {
        if (!symbol || typeof symbol !== 'string') return { symbol, isError: true, errorReason: '잘못된 종목 형식' };
        const cleaned = symbol.trim().toUpperCase().replace(/\.[A-Z]+$/i, '');
        if (!cleaned || cleaned === '사용자 입력 필요') return { symbol, isError: true, errorReason: '티커 입력 필요' };

        const url = `https://openapi.tossinvest.com/api/v1/prices?symbols=${encodeURIComponent(cleaned)}`;
        const response = await fetchTossWithProxy(url, {
            method: 'GET',
            headers: { 'Authorization': `Bearer ${token}` }
        });
        if (!response.ok) {
            return { symbol, isError: true, errorReason: `미등록 또는 지원하지 않는 종목 (${response.status})` };
        }
        const data = await response.json();
        const item = (data.result || [])[0];
        if (item && item.lastPrice) {
            const priceNum = Number(item.lastPrice);
            const kstToday = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
            const cachedBase = getCachedTossPrevClose(cleaned, kstToday);
            const basePriceNum = (cachedBase && cachedBase > 0) ? cachedBase : priceNum;

            const finalChange = (basePriceNum > 0 && basePriceNum !== priceNum) ? (priceNum - basePriceNum) : 0;
            const finalChangePct = (basePriceNum > 0 && basePriceNum !== priceNum) 
                ? ((priceNum - basePriceNum) / basePriceNum) * 100 
                : 0;

            return {
                symbol: symbol,
                price: priceNum,
                basePrice: basePriceNum > 0 ? basePriceNum : priceNum,
                change: finalChange,
                changePct: finalChangePct,
                currency: item.currency || 'KRW',
                name: item.symbol
            };
        }
        return { symbol, isError: true, errorReason: '시세 데이터 없음' };
    } catch (e) {
        return { symbol, isError: true, errorReason: e.message || '통신 오류' };
    }
};

// [추가/수정] 토스증권 OpenAPI 다중 현재가 조회 (Chunking + 401 토큰 자동 갱신 + 정확한 전일종가 매핑)
const fetchTossQuotes = async (symbols) => {
    if (!symbols || symbols.length === 0) return {};
    
    const clientId = localStorage.getItem('toss_client_id');
    const clientSecret = localStorage.getItem('toss_client_secret');
    
    if (!clientId || !clientSecret || !clientId.trim() || !clientSecret.trim()) {
        console.warn("Toss API Client ID or Secret is missing in localStorage");
        return {};
    }
    
    try {
        let token = await getTossToken(clientId, clientSecret);
        
        // 1. 사전 유효성 검사 및 정제: 빈값, 공백, '사용자 입력 필요', 순수 한글 필터링
        const validSymbols = symbols.filter(s => {
            if (!s || typeof s !== 'string') return false;
            const trimmed = s.trim();
            return trimmed.length > 0 && trimmed !== '사용자 입력 필요' && !/^[ㄱ-ㅎ|가-힣]+$/.test(trimmed);
        });

        if (validSymbols.length === 0) return {};

        const kstToday = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
        const uniqueSymbols = [...new Set(validSymbols)];

        // 미캐시 심볼 전일 종가 비동기 캔들 동기화 트리거
        syncMissingPrevCloses(uniqueSymbols, token, kstToday);

        // 2. 중복 제거 및 8개 단위 청크(Chunk) 분할
        const chunkSize = 8;
        const quotesMap = {};

        for (let i = 0; i < uniqueSymbols.length; i += chunkSize) {
            const chunk = uniqueSymbols.slice(i, i + chunkSize);
            const cleanedChunk = chunk.map(s => s.trim().toUpperCase().replace(/\.[A-Z]+$/i, ''));
            const symbolsParam = cleanedChunk.join(',');
            const url = `https://openapi.tossinvest.com/api/v1/prices?symbols=${encodeURIComponent(symbolsParam)}`;
            
            try {
                let response = await fetchTossWithProxy(url, {
                    method: 'GET',
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                
                if (response.status === 401) {
                    console.warn("fetchTossQuotes got 401, refreshing token...");
                    token = await getTossToken(clientId, clientSecret, true);
                    response = await fetchTossWithProxy(url, {
                        method: 'GET',
                        headers: { 'Authorization': `Bearer ${token}` }
                    });
                }
                
                if (response.status === 403 || response.status === 429) {
                    const errText = await response.text();
                    if (typeof window !== 'undefined' && window.triggerTossCircuitBreaker) {
                        window.triggerTossCircuitBreaker(response.status, errText);
                    }
                    throw new Error(`Toss prices API rate-limit/blocked (${response.status})`);
                }
                
                if (response.ok) {
                    const data = await response.json();
                    const resultList = data.result || [];
                    resultList.forEach(item => {
                        const priceNum = Number(item.lastPrice);
                        const cleanSym = (item.symbol || '').trim().toUpperCase().replace(/\.[A-Z]+$/i, '');
                        const cachedBase = getCachedTossPrevClose(cleanSym, kstToday) || getCachedTossPrevClose(item.symbol, kstToday);
                        const basePriceNum = (cachedBase && cachedBase > 0) ? cachedBase : priceNum;

                        const finalChange = (basePriceNum > 0 && basePriceNum !== priceNum) ? (priceNum - basePriceNum) : 0;
                        const finalChangePct = (basePriceNum > 0 && basePriceNum !== priceNum) 
                            ? ((priceNum - basePriceNum) / basePriceNum) * 100 
                            : 0;

                        if (priceNum > 0) {
                            quotesMap[item.symbol] = {
                                symbol: item.symbol,
                                price: priceNum,
                                basePrice: basePriceNum > 0 ? basePriceNum : priceNum,
                                change: finalChange,
                                changePct: finalChangePct,
                                currency: item.currency || 'KRW',
                                name: item.symbol
                            };
                        }
                    });
                } else {
                    // 400 Bad Request 등 다건 청크 요청 실패 시 2차 Self-Healing: 1개씩 단건 분해 재시도
                    console.warn(`Toss batch prices API error (${response.status}) for chunk [${symbolsParam}]. Fallback to single requests...`);
                    const singleResults = await Promise.allSettled(chunk.map(s => fetchSingleTossQuote(s, token)));
                    singleResults.forEach(res => {
                        if (res.status === 'fulfilled' && res.value) {
                            const q = res.value;
                            quotesMap[q.symbol] = q;
                            const cleanedSym = q.symbol.trim().toUpperCase().replace(/\.[A-Z]+$/i, '');
                            quotesMap[cleanedSym] = q;
                        }
                    });
                }
            } catch (chunkErr) {
                console.warn("Chunk fetch error, falling back to single requests:", chunkErr);
                const singleResults = await Promise.allSettled(chunk.map(s => fetchSingleTossQuote(s, token)));
                singleResults.forEach(res => {
                    if (res.status === 'fulfilled' && res.value) {
                        const q = res.value;
                        quotesMap[q.symbol] = q;
                        const cleanedSym = q.symbol.trim().toUpperCase().replace(/\.[A-Z]+$/i, '');
                        quotesMap[cleanedSym] = q;
                    }
                });
            }
        }
        
        const finalMap = {};
        symbols.forEach(originalSymbol => {
            if (!originalSymbol) return;
            const cleaned = String(originalSymbol).trim().toUpperCase().replace(/\.[A-Z]+$/i, '');
            if (quotesMap[cleaned]) {
                finalMap[originalSymbol] = {
                    ...quotesMap[cleaned],
                    symbol: originalSymbol
                };
            } else if (quotesMap[originalSymbol]) {
                finalMap[originalSymbol] = quotesMap[originalSymbol];
            }
        });
        
        return finalMap;
        
    } catch (e) {
        console.error("fetchTossQuotes failed:", e);
        throw e;
    }
};

const fetchTossCandles = async (symbol, count = 30) => {
    if (!symbol) return null;
    const clientId = localStorage.getItem('toss_client_id');
    const clientSecret = localStorage.getItem('toss_client_secret');
    if (!clientId || !clientSecret) {
        console.warn("Toss API Client ID or Secret is missing in localStorage");
        return null;
    }
    
    try {
        const token = await getTossToken(clientId, clientSecret);
        const cleaned = symbol.trim().toUpperCase().replace(/\.[A-Z]+$/i, '');
        const url = `https://openapi.tossinvest.com/api/v1/candles?symbol=${cleaned}&interval=1d&count=${count}&adjusted=true`;
        
        const response = await fetchTossWithProxy(url, {
            method: 'GET',
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });
        
        if (!response.ok) {
            throw new Error(`Toss candles API error: ${response.status}`);
        }
        
        const data = await response.json();
        return data.result?.candles || null;
    } catch (e) {
        console.error(`fetchTossCandles failed for ${symbol}:`, e);
        return null;
    }
};

// [추가] 토스증권 OpenAPI 기반 검색 자동완성 대체
const fetchTossSearch = async (query) => {
    if (!query) return [];
    const trimmed = query.trim().toUpperCase();
    
    const localStocks = [
        { symbol: "005930", name: "삼성전자" },
        { symbol: "000660", name: "SK하이닉스" },
        { symbol: "035420", name: "NAVER" },
        { symbol: "035720", name: "카카오" },
        { symbol: "AAPL", name: "애플 (Apple)" },
        { symbol: "TSLA", name: "테슬라 (Tesla)" },
        { symbol: "NVDA", name: "엔비디아 (NVIDIA)" },
        { symbol: "MSFT", name: "마이크로소프트 (Microsoft)" },
        { symbol: "AMZN", name: "아마존 (Amazon)" },
        { symbol: "GOOGL", name: "구글 (Alphabet A)" },
        { symbol: "META", name: "메타 (Meta Platforms)" }
    ];
    
    const localMatches = localStocks.filter(s => 
        s.name.includes(query) || s.symbol.includes(trimmed)
    );
    
    if (localMatches.length > 0) {
        return localMatches.map(s => ({
            symbol: s.symbol,
            name: s.name,
            exchDisp: /^\d{6}$/.test(s.symbol) ? 'KRX' : 'NASDAQ',
            typeDisp: 'EQUITY'
        }));
    }
    
    const isKoreanTicker = /^\d{6}$/.test(trimmed);
    const isUsTicker = /^[A-Z]{1,5}$/.test(trimmed);
    
    if (!isKoreanTicker && !isUsTicker) return [];
    
    const clientId = localStorage.getItem('toss_client_id');
    const clientSecret = localStorage.getItem('toss_client_secret');
    if (!clientId || !clientSecret) return [];
    
    try {
        const token = await getTossToken(clientId, clientSecret);
        const url = `https://openapi.tossinvest.com/api/v1/stocks?symbols=${encodeURIComponent(trimmed)}`;
        const response = await fetchTossWithProxy(url, {
            method: 'GET',
            headers: { 'Authorization': `Bearer ${token}` }
        });
        
        if (response.ok) {
            const data = await response.json();
            const list = data.result || [];
            return list.map(item => ({
                symbol: item.symbol,
                name: item.name || item.symbol,
                exchDisp: isKoreanTicker ? 'KRX' : 'NASDAQ',
                typeDisp: 'EQUITY'
            }));
        }
    } catch (e) {
        console.warn("fetchTossSearch API fallback failed:", e);
    }
    
    return [];
};



// [추가] 비트코인 데이터 가져오기 (CoinGecko API)
const fetchBitcoinData = async () => {
    try {
        const response = await fetch(`https://api.coingecko.com/api/v3/coins/bitcoin/market_chart?vs_currency=usd&days=30&interval=daily`);
        if (!response.ok) return null;
        const json = await response.json();
        if (json && json.prices) {
            const prices = json.prices.map(p => p[1]);
            const current = prices[prices.length - 1];
            const prev = prices[prices.length - 2] || current;
            return { price: current, change: ((current - prev) / prev * 100), data: prices, isLive: true };
        }
        return null;
    } catch (e) {
        console.warn("Failed to fetch Bitcoin data", e);
        return null;
    }
};

// [추가] 토스증권 OpenAPI 기반 실시간 환율 조회 및 동적 파싱
const fetchTossExchangeRate = async () => {
    const clientId = localStorage.getItem('toss_client_id');
    const clientSecret = localStorage.getItem('toss_client_secret');
    if (!clientId || !clientSecret) return Number(localStorage.getItem('asset_last_usd_krw')) || 0;
    
    try {
        const token = await getTossToken(clientId, clientSecret);
        const response = await fetchTossWithProxy('https://openapi.tossinvest.com/api/v1/exchange-rate?baseCurrency=USD&quoteCurrency=KRW', {
            method: 'GET',
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });
        
        if (response.ok) {
            const data = await response.json();
            console.log("Toss Exchange Rate API Raw Response:", data);
            
            let rateVal = null;
            const checkAndSet = (val) => {
                const num = parseFloat(val);
                if (isNaN(num)) return false;
                if (num > 500 && num < 2000) {
                    rateVal = num;
                    return true;
                }
                if (num > 0 && num < 1) { // 만약 KRW/USD 형태로 온 경우 (0.00075 등) 역산
                    rateVal = 1 / num;
                    return true;
                }
                return false;
            };

            if (data.result !== undefined) {
                const res = data.result;
                if (typeof res === 'object' && res !== null) {
                    const keys = ['rate', 'baseRate', 'price', 'exchangeRate', 'lastPrice', 'value', 'usdKrw', 'krwUsd'];
                    for (const k of keys) {
                        if (res[k] !== undefined && checkAndSet(res[k])) {
                            break;
                        }
                    }
                } else {
                    checkAndSet(res);
                }
            } else {
                checkAndSet(data);
            }

            if (rateVal) {
                console.log("Extracted Toss Exchange Rate:", rateVal);
                localStorage.setItem('asset_last_usd_krw', rateVal.toString());
                return rateVal;
            }
        }
    } catch (e) {
        console.warn("fetchTossExchangeRate failed, using cached/default:", e);
    }
    return Number(localStorage.getItem('asset_last_usd_krw')) || 0;
};


// [추가] 토스증권 OpenAPI 환율 상세 정보 조회 (401 토큰 자동 갱신 및 재시도)
const fetchTossExchangeRateDetails = async () => {
    const clientId = localStorage.getItem('toss_client_id');
    const clientSecret = localStorage.getItem('toss_client_secret');
    if (!clientId || !clientSecret || !clientId.trim() || !clientSecret.trim()) {
        const cached = Number(localStorage.getItem('asset_last_usd_krw')) || 0;
        return cached > 0 ? { rate: cached, baseCurrency: 'USD', quoteCurrency: 'KRW', isCached: true } : null;
    }
    
    try {
        let token = await getTossToken(clientId, clientSecret);
        let response = await fetchTossWithProxy('https://openapi.tossinvest.com/api/v1/exchange-rate?baseCurrency=USD&quoteCurrency=KRW', {
            method: 'GET',
            headers: { 'Authorization': `Bearer ${token}` }
        });
        
        if (response.status === 401) {
            console.warn("fetchTossExchangeRateDetails got 401 Unauthorized, refreshing token...");
            token = await getTossToken(clientId, clientSecret, true);
            response = await fetchTossWithProxy('https://openapi.tossinvest.com/api/v1/exchange-rate?baseCurrency=USD&quoteCurrency=KRW', {
                method: 'GET',
                headers: { 'Authorization': `Bearer ${token}` }
            });
        }

        if (response.ok) {
            const data = await response.json();
            const res = data.result || {};
            const rateNum = parseFloat(res.rate);
            if (!isNaN(rateNum) && rateNum > 0) {
                const prevRate = Number(localStorage.getItem('asset_last_usd_krw'));
                if (prevRate > 0 && Math.abs(prevRate - rateNum) > 0.01) {
                    localStorage.setItem('asset_prev_usd_krw', prevRate.toString());
                }
                localStorage.setItem('asset_last_usd_krw', rateNum.toString());
                return {
                    rate: rateNum,
                    midRate: parseFloat(res.midRate) || null,
                    basisPoint: parseFloat(res.basisPoint) || 0,
                    rateChangeType: res.rateChangeType || 'FLAT',
                    validFrom: res.validFrom || null,
                    validUntil: res.validUntil || null,
                    baseCurrency: res.baseCurrency || 'USD',
                    quoteCurrency: res.quoteCurrency || 'KRW',
                    updatedAt: new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
                    isLive: true
                };
            }
        }
    } catch (e) {
        console.warn("fetchTossExchangeRateDetails failed:", e);
    }
    const cached = Number(localStorage.getItem('asset_last_usd_krw')) || 0;
    return cached > 0 ? { rate: cached, baseCurrency: 'USD', quoteCurrency: 'KRW', isCached: true } : null;
};

// [수정] 토스증권 OpenAPI 장 운영 정보 조회 (KST 및 뉴욕 현지 요일 완벽 동기화)
const fetchTossMarketCalendar = async (market = 'KR') => {
    const clientId = localStorage.getItem('toss_client_id');
    const clientSecret = localStorage.getItem('toss_client_secret');
    if (!clientId || !clientSecret || !clientId.trim() || !clientSecret.trim()) return null;
    
    try {
        let token = await getTossToken(clientId, clientSecret);
        let response = await fetchTossWithProxy(`https://openapi.tossinvest.com/api/v1/market-calendar/${market.toUpperCase()}`, {
            method: 'GET',
            headers: { 'Authorization': `Bearer ${token}` }
        });
        
        if (response.status === 401) {
            token = await getTossToken(clientId, clientSecret, true);
            response = await fetchTossWithProxy(`https://openapi.tossinvest.com/api/v1/market-calendar/${market.toUpperCase()}`, {
                method: 'GET',
                headers: { 'Authorization': `Bearer ${token}` }
            });
        }

        if (response.ok) {
            const data = await response.json();
            const result = data.result || {};
            const now = new Date();

            if (market.toUpperCase() === 'KR') {
                // 한국 표준시 요일 판별
                const kstWeekday = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Seoul', weekday: 'short' }).format(now);
                const isKstWeekend = kstWeekday === 'Sat' || kstWeekday === 'Sun';

                if (isKstWeekend) {
                    return { market: 'KR', marketName: '국내 증시', isHoliday: true, currentSession: 'WEEKEND', sessionLabel: '주말 휴장', statusColor: 'gray', today: result.today, previousBusinessDay: result.previousBusinessDay, nextBusinessDay: result.nextBusinessDay, raw: result };
                }

                const today = result.today || {};
                const integrated = today.integrated;
                if (!integrated || today.isHoliday) {
                    return { market: 'KR', marketName: '국내 증시', isHoliday: true, currentSession: 'HOLIDAY', sessionLabel: '공휴일 휴장', statusColor: 'gray', today, previousBusinessDay: result.previousBusinessDay, nextBusinessDay: result.nextBusinessDay, raw: result };
                }
                const { preMarket, regularMarket, afterMarket } = integrated;
                
                const isBetween = (session) => {
                    if (!session || !session.startTime || !session.endTime) return false;
                    const start = new Date(session.startTime);
                    const end = new Date(session.endTime);
                    return now >= start && now <= end;
                };

                let currentSession = 'CLOSED';
                let sessionLabel = '장 마감';
                let statusColor = 'gray';

                if (isBetween(regularMarket)) {
                    currentSession = 'REGULAR';
                    sessionLabel = '정규장 (장중)';
                    statusColor = 'emerald';
                } else if (isBetween(preMarket)) {
                    currentSession = 'PRE';
                    sessionLabel = '장전 시간외';
                    statusColor = 'amber';
                } else if (isBetween(afterMarket)) {
                    currentSession = 'AFTER';
                    sessionLabel = '장후 시간외';
                    statusColor = 'indigo';
                }

                const formatTime = (iso) => iso ? new Date(iso).toLocaleTimeString('ko-KR', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hour12: false }) : '-';

                return {
                    market: 'KR',
                    marketName: '국내 증시',
                    isHoliday: false,
                    currentSession,
                    sessionLabel,
                    statusColor,
                    regularTime: `${formatTime(regularMarket?.startTime)} ~ ${formatTime(regularMarket?.endTime)}`,
                    preTime: `${formatTime(preMarket?.startTime)} ~ ${formatTime(preMarket?.endTime)}`,
                    afterTime: `${formatTime(afterMarket?.startTime)} ~ ${formatTime(afterMarket?.endTime)}`,
                    today,
                    previousBusinessDay: result.previousBusinessDay,
                    nextBusinessDay: result.nextBusinessDay,
                    raw: result
                };
            } else {
                // 미국 뉴욕 현지 요일 판별
                const nyWeekday = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short' }).format(now);
                const isNyWeekend = nyWeekday === 'Sat' || nyWeekday === 'Sun';

                if (isNyWeekend) {
                    return { market: 'US', marketName: '미국 증시', isHoliday: true, currentSession: 'WEEKEND', sessionLabel: '주말 휴장', statusColor: 'gray', today: result.today, previousBusinessDay: result.previousBusinessDay, nextBusinessDay: result.nextBusinessDay, raw: result };
                }

                const today = result.today || {};
                const { dayMarket, preMarket, regularMarket, afterMarket } = today;
                if (!regularMarket && !preMarket && !dayMarket && !afterMarket || today.isHoliday) {
                    return { market: 'US', marketName: '미국 증시', isHoliday: true, currentSession: 'HOLIDAY', sessionLabel: '현지 휴장일', statusColor: 'gray', today, previousBusinessDay: result.previousBusinessDay, nextBusinessDay: result.nextBusinessDay, raw: result };
                }

                const isBetween = (session) => {
                    if (!session || !session.startTime || !session.endTime) return false;
                    const start = new Date(session.startTime);
                    const end = new Date(session.endTime);
                    return now >= start && now <= end;
                };

                let currentSession = 'CLOSED';
                let sessionLabel = '장 마감';
                let statusColor = 'gray';

                if (isBetween(regularMarket)) {
                    currentSession = 'REGULAR';
                    sessionLabel = '정규장 (장중)';
                    statusColor = 'emerald';
                } else if (isBetween(preMarket)) {
                    currentSession = 'PRE';
                    sessionLabel = '프리마켓';
                    statusColor = 'amber';
                } else if (isBetween(afterMarket)) {
                    currentSession = 'AFTER';
                    sessionLabel = '애프터마켓';
                    statusColor = 'indigo';
                } else if (isBetween(dayMarket)) {
                    currentSession = 'DAY';
                    sessionLabel = '데이마켓 (주간)';
                    statusColor = 'sky';
                }

                const formatTime = (iso) => iso ? new Date(iso).toLocaleTimeString('ko-KR', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hour12: false }) : '-';

                return {
                    market: 'US',
                    marketName: '미국 증시',
                    isHoliday: false,
                    currentSession,
                    sessionLabel,
                    statusColor,
                    regularTime: `${formatTime(regularMarket?.startTime)} ~ ${formatTime(regularMarket?.endTime)}`,
                    preTime: `${formatTime(preMarket?.startTime)} ~ ${formatTime(preMarket?.endTime)}`,
                    afterTime: `${formatTime(afterMarket?.startTime)} ~ ${formatTime(afterMarket?.endTime)}`,
                    dayTime: `${formatTime(dayMarket?.startTime)} ~ ${formatTime(dayMarket?.endTime)}`,
                    today,
                    previousBusinessDay: result.previousBusinessDay,
                    nextBusinessDay: result.nextBusinessDay,
                    raw: result
                };
            }
        }
    } catch (e) {
        console.warn(`fetchTossMarketCalendar(${market}) failed:`, e);
    }
    return null;
};

// [추가] 목표 달성 기간 계산 (Goal Seek)
const calculateGoalReachMonth = (appData, targetAmount) => {
    const MAX_MONTHS = 600;
    const result = calculateMonthlyProjection(appData, MAX_MONTHS);
    
    if (result.error) return { error: true, message: '계산 중 오류 발생' };

    const projections = result.projections;
    let lastNetWorth = -Infinity;
    let stagnationCount = 0;

    for (let i = 1; i < projections.length; i++) {
        const p = projections[i];
        if (p.net <= lastNetWorth) stagnationCount++;
        else stagnationCount = 0;
        lastNetWorth = p.net; // 목표 달성은 순자산(net) 기준

        if (stagnationCount >= 3) return { error: true, message: '자산 정체/감소로 인해 목표 달성이 불가능합니다.' };
        if (p.net >= targetAmount) return { success: true, month: p.month };
    }
    return { error: true, message: '현재 조건으로는 50년 내 목표 달성이 어렵습니다.' };
};

// [추가] 리밸런싱 타겟 정규화 (100% 맞춤)
const normalizeTargets = (targets, validSectors) => {
    const defaultPct = Math.round(100 / validSectors.length);
    const totalTarget = validSectors.reduce((sum, key) => {
        const value = targets[key];
        return sum + ((value === undefined || value === null) ? defaultPct : Number(value));
    }, 0);

    if (totalTarget === 0) return targets;

    const newTargets = {};
    validSectors.forEach(key => {
        const value = targets[key];
        const currentVal = (value === undefined || value === null) ? defaultPct : Number(value);
        newTargets[key] = Math.round((currentVal / totalTarget) * 100);
    });

    const finalTotal = Object.values(newTargets).reduce((s, v) => s + v, 0);
    const diff = 100 - finalTotal;
    if (diff !== 0) {
        const maxKey = Object.keys(newTargets).reduce((a, b) => newTargets[a] > newTargets[b] ? a : b);
        newTargets[maxKey] += diff;
    }
    return newTargets;
};

// [추가] 자본소득 흐름 계산 함수 (modals.js 의존성)
const calculateCapitalIncomeFlow = (projections, currentAssets, monthlyExpense) => {
    if (!projections || projections.length === 0) return { flows: [], goldenCross: null };

    // 자산 ID별 이자율 맵 생성
    const rateMap = {};
    Object.keys(currentAssets).forEach(sector => {
        if (sector === 'loan') return;
        (currentAssets[sector] || []).forEach(asset => {
            if (asset.id) rateMap[asset.id] = asset.rate || 0;
        });
    });

    const flows = projections.map(p => {
        let monthlyCapitalIncome = 0;
        // projections의 itemTotals를 순회하며 계산
        Object.keys(p.itemTotals).forEach(sector => {
            if (sector === 'loan') return;
            (p.itemTotals[sector] || []).forEach(item => {
                const rate = rateMap[item.id] || 0;
                // 월 이자 수익 = 자산 * (연이율/100/12)
                monthlyCapitalIncome += (item.amount || 0) * (rate / 100 / 12);
            });
        });

        const d = new Date();
        d.setMonth(d.getMonth() + p.month);
        const year = d.getFullYear();
        const month = String(d.getMonth() + 1).padStart(2, '0');

        return {
            month: p.month,
            yearMonth: `${year}-${month}`,
            totalAsset: p.net,
            capitalIncome: monthlyCapitalIncome
        };
    });

    const goldenCross = flows.find(f => f.capitalIncome >= monthlyExpense);
    return { flows, goldenCross };
};

// [추가] PDF 내보내기 기능 (html2canvas + jsPDF 동적 지연 로딩으로 초기 번들 -550kB 절감)
const exportDashboardToPDF = async (addToast, darkMode, fileName) => {
    if (!window.html2canvas || !window.jspdf) {
        try {
            if (addToast) addToast('PDF 생성 모듈을 불러오는 중입니다...', 'info');
            const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
                import('html2canvas'),
                import('jspdf')
            ]);
            window.html2canvas = html2canvas;
            window.jspdf = { jsPDF };
        } catch (err) {
            alert('PDF 생성 라이브러리(html2canvas, jspdf)를 불러오지 못했습니다.');
            return;
        }
    }

    const element = document.getElementById('main-dashboard-panel') || document.getElementById('dashboard-content');
    if (!element) {
        alert('출력할 대시보드 영역을 찾을 수 없습니다.');
        return;
    }

    if (addToast) addToast('PDF 문서를 생성하고 있습니다...', 'info');

    // [핵심 해결책] 0x0 캔버스/SVG/패턴 렌더링 시 브라우저 네이티브 createPattern 크래시 완벽 방어 가드
    const origCreatePattern = CanvasRenderingContext2D.prototype.createPattern;
    const dummyPatternCanvas = document.createElement('canvas');
    dummyPatternCanvas.width = 1;
    dummyPatternCanvas.height = 1;

    CanvasRenderingContext2D.prototype.createPattern = function(image, repetition) {
        if (!image || image.width === 0 || image.height === 0) {
            return origCreatePattern.call(this, dummyPatternCanvas, repetition || 'repeat');
        }
        try {
            return origCreatePattern.call(this, image, repetition);
        } catch (e) {
            return origCreatePattern.call(this, dummyPatternCanvas, repetition || 'repeat');
        }
    };

    let clone = null;
    try {
        // 1. 데스크탑 카드 비율과 가독성을 모두 살리는 고정 리포트 폭(1340px)으로 복제
        const reportWidth = 1340;
        clone = element.cloneNode(true);
        clone.id = 'dashboard-clone-for-pdf';
        Object.assign(clone.style, {
            position: 'fixed',
            top: '0',
            left: '-10000px',
            width: `${reportWidth}px`,
            maxWidth: `${reportWidth}px`,
            minWidth: `${reportWidth}px`,
            padding: '24px',
            margin: '0',
            zIndex: '-9999',
            backgroundColor: darkMode ? '#0f172a' : '#ffffff',
            boxSizing: 'border-box'
        });
        document.body.appendChild(clone);

        // 2. 차트(Canvas) 이미지 복사 (html2canvas는 object-fit:contain을 무시하므로 비율 유지 px 치수로 직접 지정)
        const originalCanvases = element.querySelectorAll('canvas');
        const clonedCanvases = clone.querySelectorAll('canvas');
        originalCanvases.forEach((orig, i) => {
            const cloned = clonedCanvases[i];
            if (!cloned) return;

            if (!orig || orig.width === 0 || orig.height === 0 || orig.offsetWidth === 0 || orig.offsetHeight === 0) {
                if (cloned.parentNode) cloned.parentNode.removeChild(cloned);
                return;
            }

            try {
                const parentRect = cloned.parentNode ? cloned.parentNode.getBoundingClientRect() : null;
                const boxW = (parentRect && parentRect.width > 20) ? parentRect.width - 16 : orig.offsetWidth;
                const boxH = (parentRect && parentRect.height > 20) ? parentRect.height - 16 : orig.offsetHeight;
                const aspect = orig.width / orig.height;

                let drawW = boxW;
                let drawH = drawW / aspect;
                if (drawH > boxH) {
                    drawH = boxH;
                    drawW = drawH * aspect;
                }

                const img = document.createElement('img');
                img.src = orig.toDataURL('image/png');
                img.style.width = `${Math.round(drawW)}px`;
                img.style.height = `${Math.round(drawH)}px`;
                img.style.maxWidth = '100%';
                img.style.maxHeight = '100%';
                img.style.margin = 'auto';
                img.style.display = 'block';
                if (cloned.parentNode) cloned.parentNode.replaceChild(img, cloned);
            } catch (err) {
                if (cloned.parentNode) cloned.parentNode.removeChild(cloned);
            }
        });

        // 2-1. cloneNode(true)는 <select>의 현재 선택값을 복사하지 않으므로 원본에서 직접 동기화
        const origSelects = element.querySelectorAll('select');
        const clonedSelects = clone.querySelectorAll('select');
        origSelects.forEach((origSel, idx) => {
            if (clonedSelects[idx]) {
                clonedSelects[idx].selectedIndex = origSel.selectedIndex;
                clonedSelects[idx].value = origSel.value;
            }
        });

        clone.querySelectorAll('canvas').forEach(c => {
            if (c.width === 0 || c.height === 0 || c.offsetWidth === 0 || c.offsetHeight === 0) {
                if (c.parentNode) c.parentNode.removeChild(c);
            }
        });

        // 3. SVG 내 url(#grad-*) 참조를 솔리드 컬러로 치환
        clone.querySelectorAll('path, line, circle, rect, polygon').forEach(el => {
            const stroke = el.getAttribute('stroke') || '';
            const fill = el.getAttribute('fill') || '';
            if (stroke.includes('url(#grad-red)')) el.setAttribute('stroke', '#ef4444');
            else if (stroke.includes('url(#grad-emerald)')) el.setAttribute('stroke', '#10b981');
            else if (stroke.includes('url(#grad-orange)')) el.setAttribute('stroke', '#f97316');
            else if (stroke.includes('url(#grad-indigo)')) el.setAttribute('stroke', '#6366f1');
            else if (stroke.startsWith('url(#') || stroke.startsWith('url("#')) el.setAttribute('stroke', '#6366f1');

            if (fill.startsWith('url(#') || fill.startsWith('url("#')) el.setAttribute('fill', '#6366f1');
        });

        // 4. 불필요한 플로팅/네비게이션 UI만 선별 제거 (카드형 <button>은 보존!)
        const selectorsToRemove = ['.no-print', 'aside', '.fixed', '.sticky', 'nav', '.driver-popover'];
        clone.querySelectorAll(selectorsToRemove.join(',')).forEach(el => el.remove());

        // 5. html2canvas 회색 박스 아티팩트 원인 제거 (backdrop-filter, 과도한 box-shadow, 스크롤 잘림 해제)
        clone.querySelectorAll('*').forEach(el => {
            if (!el.style) return;
            const cs = window.getComputedStyle(el);

            // backdrop-blur / filter / animation 제거 (html2canvas 회색 덮개 버그 원인)
            el.style.backdropFilter = 'none';
            el.style.webkitBackdropFilter = 'none';
            el.style.animation = 'none';
            el.style.transition = 'none';

            // box-shadow가 회색 띠로 번지는 현상 차단
            if (cs.boxShadow && cs.boxShadow !== 'none') {
                el.style.boxShadow = 'none';
            }

            // 0 크기 요소의 배경 그라데이션 제거
            if (el.style.width === '0%' || el.style.width === '0px' || (el.offsetWidth === 0 && el.offsetHeight === 0)) {
                el.style.backgroundImage = 'none';
            }

            // 내부 스크롤 목록(종목 리스트 등)이 PDF에서 잘리지 않도록 펼침
            if ((cs.overflowY === 'auto' || cs.overflowY === 'scroll') && cs.maxHeight && cs.maxHeight !== 'none') {
                el.style.maxHeight = 'none';
                el.style.overflow = 'visible';
            }

            // [핵심] html2canvas의 한글 베이스라인 하단 잘림 버그 방지:
            // Tailwind 'truncate'(overflow:hidden + nowrap) 요소의 overflow를 visible로 해제
            if (el.classList && el.classList.contains('truncate')) {
                el.style.overflow = 'visible';
                el.style.textOverflow = 'clip';
                el.style.lineHeight = '1.45';
            }
        });

        // 6. 입력 필드 평탄화 (range 슬라이더는 숨기고 텍스트/숫자만 깔끔하게 치환)
        const inputs = clone.querySelectorAll('input, textarea, select');
        inputs.forEach(input => {
            if (input.type === 'hidden' || input.style.display === 'none') return;
            if (input.type === 'range') {
                input.style.display = 'none';
                return;
            }
            if (input.type === 'checkbox' || input.type === 'radio') return;

            let textValue = input.value;
            if (input.tagName === 'SELECT') {
                textValue = input.options[input.selectedIndex]?.text || input.value;
            }

            const textEl = document.createElement(input.tagName === 'TEXTAREA' ? 'div' : 'span');
            textEl.textContent = textValue;

            const style = window.getComputedStyle(input);
            Object.assign(textEl.style, {
                fontFamily: style.fontFamily,
                fontSize: style.fontSize,
                fontWeight: style.fontWeight,
                color: style.color,
                textAlign: style.textAlign,
                lineHeight: style.lineHeight,
                padding: style.padding,
                display: 'inline-block',
                width: style.width,
                whiteSpace: 'pre-wrap',
                border: 'none',
                background: 'transparent'
            });

            if (input.parentNode) input.parentNode.replaceChild(textEl, input);
        });

        // 7. 최상위 패널 단위로만 스마트 페이지 브레이크 여백(Spacer) 삽입 (중첩 요소 깨짐 방지)
        const pxPageHeight = Math.floor(reportWidth * (281 / 194)); // A4 여백(8mm) 반영 높이
        if (pxPageHeight > 200) {
            const topPanels = Array.from(clone.children).filter(el => el.offsetHeight > 40);
            topPanels.forEach(el => {
                try {
                    const rect = el.getBoundingClientRect();
                    const cloneRect = clone.getBoundingClientRect();
                    const relativeTop = rect.top - cloneRect.top;
                    const relativeBottom = rect.bottom - cloneRect.top;
                    const elHeight = relativeBottom - relativeTop;

                    // 패널 자체가 1페이지보다 작을 때만 다음 페이지로 깔끔하게 넘김
                    if (elHeight > 0 && elHeight < pxPageHeight * 0.92) {
                        const pageIndex = Math.floor(relativeTop / pxPageHeight);
                        const nextPageStart = (pageIndex + 1) * pxPageHeight;
                        if (relativeTop < nextPageStart && relativeBottom > nextPageStart) {
                            const spacerHeight = Math.ceil(nextPageStart - relativeTop) + 12;
                            if (spacerHeight > 0 && spacerHeight < pxPageHeight * 0.75) {
                                const spacer = document.createElement('div');
                                spacer.style.height = `${spacerHeight}px`;
                                spacer.className = 'pdf-page-spacer';
                                if (el.parentNode) el.parentNode.insertBefore(spacer, el);
                            }
                        }
                    }
                } catch (e) {}
            });
        }

        // 8. 고해상도 캔버스 생성
        const canvas = await window.html2canvas(clone, {
            scale: 1.5,
            useCORS: true,
            allowTaint: true,
            logging: false,
            backgroundColor: darkMode ? '#0f172a' : '#ffffff',
            windowWidth: reportWidth,
            windowHeight: clone.scrollHeight,
            ignoreElements: (el) => {
                if (!el || !el.classList) return false;
                const tag = el.tagName?.toLowerCase();
                if (tag === 'aside' || el.classList.contains('no-print') || el.classList.contains('driver-popover')) return true;
                if (tag === 'canvas' && (el.width === 0 || el.height === 0)) return true;
                return false;
            }
        });

        // 9. A4 페이지별 깔끔한 여백(8mm) 슬라이스 출력
        const { jsPDF } = window.jspdf;
        const pdf = new jsPDF('p', 'mm', 'a4');
        const pageW = 210;
        const pageH = 297;
        const margin = 8;
        const contentW = pageW - margin * 2; // 194mm
        const contentH = pageH - margin * 2; // 281mm

        const slicePxHeight = Math.floor((canvas.width * contentH) / contentW);
        let offsetY = 0;
        let pageIdx = 0;

        while (offsetY < canvas.height) {
            const curSliceH = Math.min(slicePxHeight, canvas.height - offsetY);
            const pageCanvas = document.createElement('canvas');
            pageCanvas.width = canvas.width;
            pageCanvas.height = curSliceH;
            const pCtx = pageCanvas.getContext('2d');
            if (pCtx) {
                pCtx.fillStyle = darkMode ? '#0f172a' : '#ffffff';
                pCtx.fillRect(0, 0, pageCanvas.width, pageCanvas.height);
                pCtx.drawImage(canvas, 0, offsetY, canvas.width, curSliceH, 0, 0, canvas.width, curSliceH);
            }

            if (pageIdx > 0) pdf.addPage();
            // 다크모드일 때 페이지 여백 배경도 어둡게 채움
            if (darkMode) {
                pdf.setFillColor(15, 23, 42);
                pdf.rect(0, 0, pageW, pageH, 'F');
            }
            const imgData = pageCanvas.toDataURL('image/jpeg', 0.94);
            const renderH = (curSliceH * contentW) / canvas.width;
            pdf.addImage(imgData, 'JPEG', margin, margin, contentW, renderH);

            offsetY += slicePxHeight;
            pageIdx++;
        }

        const dateStr = new Date().toISOString().slice(0, 10);
        const finalFileName = fileName ? `${fileName}.pdf` : `자산분석 보고서_${dateStr}.pdf`;
        pdf.save(finalFileName);

        if (addToast) addToast('PDF 파일이 저장되었습니다.', 'success');

    } catch (error) {
        console.error('PDF Export Error:', error);
        if (addToast) addToast('PDF 생성 중 오류가 발생했습니다.', 'error');
    } finally {
        CanvasRenderingContext2D.prototype.createPattern = origCreatePattern;
        if (clone && clone.parentNode) {
            clone.parentNode.removeChild(clone);
        }
    }
};

// 전역 객체에 노출
window.MONTHLY_INCOME_SOURCE = MONTHLY_INCOME_SOURCE;
window.formatNumber = formatNumber;
window.formatPercent = formatPercent;
window.calculateGrossTotal = calculateGrossTotal;
window.getSectorTotals = getSectorTotals;
window.calculateMonthlyProjection = calculateMonthlyProjection;
window.calculateLoanPayment = calculateLoanPayment;
window.getMonthDiff = getMonthDiff;
window.withRetry = withRetry;
window.encryptData = encryptData;
window.decryptData = decryptData;
window.getRGB = getRGB;
window.createGradient = createGradient;
window.validateSupabaseConfig = validateSupabaseConfig;
window.getEncryptionKey = getEncryptionKey;
window.generateCSV = generateCSV;
window.parseCSV = parseCSV;
window.compressData = compressData;
window.decompressData = decompressData;

window.fetchTossQuotes = fetchTossQuotes;
window.fetchTossCandles = fetchTossCandles;
window.fetchTossSearch = fetchTossSearch;
window.fetchTossExchangeRate = fetchTossExchangeRate;
window.fetchTossExchangeRateDetails = fetchTossExchangeRateDetails;
window.fetchTossMarketCalendar = fetchTossMarketCalendar;
window.fetchBitcoinData = fetchBitcoinData;
window.calculateGoalReachMonth = calculateGoalReachMonth;
window.normalizeTargets = normalizeTargets;
window.calculateCapitalIncomeFlow = calculateCapitalIncomeFlow;
window.exportDashboardToPDF = exportDashboardToPDF;

// [추가] PWA Web Push 알림 관련 유틸리티 함수 및 VAPID 공개키 정의
const VAPID_PUBLIC_KEY = 'BPeWoE18PTswXI0r-6rRoITdnDy7JKe-L04cDAA5eh1YqQIdAH9BkScl9n83vLYMZ0NEv-vrRbHECMV8mCkaQSA';

function urlBase64ToUint8Array(base64String) {
    const padding = '='.repeat((4 - base64String.length % 4) % 4);
    const base64 = (base64String + padding)
        .replace(/\-/g, '+')
        .replace(/_/g, '/');

    const rawData = window.atob(base64);
    const outputArray = new Uint8Array(rawData.length);

    for (let i = 0; i < rawData.length; ++i) {
        outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
}

const getPushSubscriptionStatus = async () => {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
        return { supported: false, status: 'unsupported' };
    }
    try {
        const registration = await navigator.serviceWorker.ready;
        const subscription = await registration.pushManager.getSubscription();
        return {
            supported: true,
            permission: Notification.permission,
            subscribed: !!subscription
        };
    } catch (e) {
        console.error("Error checking push status:", e);
        return { supported: true, permission: Notification.permission, subscribed: false, error: e.message };
    }
};

const getDeviceMetadata = () => {
    const ua = navigator.userAgent;
    let os = "Unknown OS";
    let browser = "Unknown Browser";

    // OS 파싱
    if (/Windows/i.test(ua)) os = "Windows";
    else if (/Macintosh|Mac OS X/i.test(ua)) os = "macOS";
    else if (/iPhone|iPad|iPod/i.test(ua)) os = "iOS";
    else if (/Android/i.test(ua)) os = "Android";
    else if (/Linux/i.test(ua)) os = "Linux";

    // 브라우저 파싱
    if (/Chrome/i.test(ua) && !/Edge|Edg|OPR|Opera/i.test(ua)) browser = "Chrome";
    else if (/Safari/i.test(ua) && !/Chrome|Chromium/i.test(ua)) browser = "Safari";
    else if (/Firefox/i.test(ua)) browser = "Firefox";
    else if (/Edge|Edg/i.test(ua)) browser = "Edge";
    else if (/Opera|OPR/i.test(ua)) browser = "Opera";
    else if (/Trident|MSIE/i.test(ua)) browser = "Internet Explorer";

    return { os, browser };
};

const registerPushNotification = async (supabase, userId) => {
    if (!supabase || !userId) throw new Error("Supabase 클라이언트와 사용자 ID가 필요합니다.");
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
        throw new Error("이 브라우저/기기는 푸시 알림을 지원하지 않습니다.");
    }

    // 1. 서비스 워커 등록 대기
    const registration = await navigator.serviceWorker.ready;

    // 2. 알림 권한 동의 요청
    let permission = Notification.permission;
    if (permission === 'default') {
        permission = await Notification.requestPermission();
    }

    if (permission !== 'granted') {
        throw new Error("알림 권한이 거부되었습니다. 브라우저 설정에서 알림을 허용해 주세요.");
    }

    // 3. 브라우저 푸시 매니저 구독 생성 (VAPID 키 사용)
    const convertedVapidKey = urlBase64ToUint8Array(VAPID_PUBLIC_KEY);
    const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: convertedVapidKey
    });

    // 4. Supabase DB에 토큰 정보 업로드 (user_id + endpoint 복합키로 기기별 구독 관리)
    const subJson = subscription.toJSON();
    const { os, browser } = getDeviceMetadata();
    const { error } = await supabase.from('users_push_tokens').upsert({
        user_id: userId,
        endpoint: subJson.endpoint,
        subscription: subJson,
        push_consent: true,
        os: os,
        browser: browser,
        last_active_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
    }, { onConflict: 'user_id,endpoint' });

    if (error) {
        throw new Error(`백엔드에 푸시 토큰 등록 실패: ${error.message}`);
    }

    return subscription;
};

const unregisterPushNotification = async (supabase, userId) => {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) return false;

    const registration = await navigator.serviceWorker.ready;
    const subscription = await registration.pushManager.getSubscription();

    if (subscription) {
        // Delete this device's subscription (by endpoint) from Supabase
        if (supabase && userId) {
            const { error } = await supabase.from('users_push_tokens')
                .delete()
                .eq('user_id', userId)
                .eq('endpoint', subscription.endpoint);
            if (error) console.error("Failed to delete push token from Supabase:", error);
        }
        await subscription.unsubscribe();
    }

    return true;
};


const updatePushTokenActive = async (supabase, userId) => {
    if (!supabase || !userId) return;
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) return;
    try {
        const registration = await navigator.serviceWorker.ready;
        const subscription = await registration.pushManager.getSubscription();
        if (subscription) {
            const { error } = await supabase.from('users_push_tokens')
                .update({ last_active_at: new Date().toISOString() })
                .eq('user_id', userId)
                .eq('endpoint', subscription.endpoint);
            if (error) console.error("Failed to update last_active_at:", error);
        }
    } catch (e) {
        console.error("Error updating push token active status:", e);
    }
};

window.getPushSubscriptionStatus = getPushSubscriptionStatus;
window.registerPushNotification = registerPushNotification;
window.unregisterPushNotification = unregisterPushNotification;
window.updatePushTokenActive = updatePushTokenActive;

// [추가] Global Deletion Sync: 현재 페이즈(Phase 0)에서 자산 삭제 시 미래 페이즈에서도 연쇄 삭제하여 유령 자산 방지
const syncPhaseAssetDeletions = (appData, deletedAssetId) => {
    if (!appData || !appData.futurePhases || !Array.isArray(appData.futurePhases)) return appData;
    
    const newPhases = appData.futurePhases.map(phase => {
        if (!phase.data || !phase.data.assets) return phase;
        
        const newAssets = {};
        let hasChanges = false;
        
        Object.keys(phase.data.assets).forEach(sector => {
            const originalArray = phase.data.assets[sector];
            if (Array.isArray(originalArray)) {
                const filteredArray = originalArray.filter(a => a.id !== deletedAssetId);
                if (filteredArray.length !== originalArray.length) hasChanges = true;
                newAssets[sector] = filteredArray;
            } else {
                newAssets[sector] = originalArray;
            }
        });
        
        if (hasChanges) return { ...phase, data: { ...phase.data, assets: newAssets } };
        return phase;
    });
    
    return { ...appData, futurePhases: newPhases };
};
window.syncPhaseAssetDeletions = syncPhaseAssetDeletions;