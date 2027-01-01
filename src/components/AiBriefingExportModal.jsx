import React, { useState, useMemo, useEffect } from 'react';

const SECTOR_LABELS = {
    deposit: '입출금',
    savings: '저축',
    investment: '투자',
    pension: '연금',
    realestate: '부동산',
    car: '자동차',
    loan: '대출',
    misc: '기타'
};

const estimateTokens = (text) => {
    if (!text) return 0;
    let tokens = 0;
    for (let i = 0; i < text.length; i++) {
        const code = text.charCodeAt(i);
        // 한글/CJK는 평균 ~0.65~0.8 토큰/글자, 영문/숫자/기호는 ~0.28 토큰/글자
        tokens += code >= 0xAC00 && code <= 0xD7A3 ? 0.72 : 0.28;
    }
    return Math.max(1, Math.round(tokens));
};

export default function AiBriefingExportModal({
    isOpen,
    onClose,
    appData,
    calculation,
    assetHistory = [],
    addToast,
    supabase = null,
    verifiedEmail = null
}) {
    const [sections, setSections] = useState({
        summary: true,
        accounts: true,
        stocks: true,
        cashflow: true,
        rebalance: true,
        history: true,
        tax: true,
        memos: false
    });
    const [anonymize, setAnonymize] = useState(false);
    const [selectedMemoIds, setSelectedMemoIds] = useState({});
    const [copied, setCopied] = useState(false);

    const memoList = useMemo(() => {
        const raw = appData?.memo;
        if (Array.isArray(raw)) {
            return raw.map((m, idx) => ({
                id: String(m?.id ?? `memo-${idx}`),
                title: String(m?.title || `메모 ${idx + 1}`).trim(),
                content: String(m?.content || '').trim()
            })).filter(m => m.title || m.content);
        }
        if (typeof raw === 'string' && raw.trim()) {
            return [{ id: 'memo-0', title: '메모', content: raw.trim() }];
        }
        return [];
    }, [appData?.memo]);

    // 메모장 토글을 켤 때 아직 선택된 게 없으면 모두 기본 선택
    useEffect(() => {
        if (sections.memos && memoList.length > 0 && Object.keys(selectedMemoIds).length === 0) {
            const init = {};
            memoList.forEach(m => { init[m.id] = true; });
            setSelectedMemoIds(init);
        }
    }, [sections.memos, memoList]);

    const [taxSavedData, setTaxSavedData] = useState(null);

    // 로컬 우선 로드 + Supabase 클라우드 최신 연말정산 값 실시간 동기화
    useEffect(() => {
        if (!isOpen) return;
        try {
            const raw = localStorage.getItem('asset_additional_tax_settlement');
            setTaxSavedData(raw ? JSON.parse(raw) : null);
        } catch {
            setTaxSavedData(null);
        }

        if (!supabase || !verifiedEmail) return;
        let cancelled = false;
        (async () => {
            try {
                const { data, error } = await supabase
                    .from('user_additional_data')
                    .select('data')
                    .eq('email', verifiedEmail)
                    .eq('feature_type', 'tax_settlement')
                    .maybeSingle();
                if (!cancelled && !error && data && data.data) {
                    const parsed = typeof data.data === 'string' ? JSON.parse(data.data) : data.data;
                    const latest = parsed && typeof parsed === 'object' ? (parsed.current || parsed) : null;
                    if (latest) {
                        setTaxSavedData(latest);
                        try {
                            localStorage.setItem('asset_additional_tax_settlement', JSON.stringify(latest));
                        } catch {}
                    }
                }
            } catch {}
        })();
        return () => { cancelled = true; };
    }, [isOpen, supabase, verifiedEmail]);

    const markdownText = useMemo(() => {
        if (!isOpen || !appData) return '';

        const now = new Date();
        const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
        const fxRate = Number(localStorage.getItem('asset_last_usd_krw')) || 1350;
        const assets = appData.assets || {};

        const curGross = Number(calculation?.currentGross) || 0;
        const curNet = Number(calculation?.currentNet) || 0;
        const curLoan = Math.max(0, curGross - curNet);
        const debtRatio = curGross > 0 ? (curLoan / curGross) * 100 : 0;

        const fmtAmt = (valManwon, baseDenom = curGross) => {
            const v = Number(valManwon) || 0;
            if (!anonymize) return `${Math.round(v * 10) / 10}만`;
            const denom = Math.max(1, baseDenom || 1);
            return `${((v / denom) * 100).toFixed(1)}%`;
        };

        const fmtSalaryAmt = (valManwon) => {
            const sal = Math.max(1, Number(appData.monthlySalary) || 1);
            if (!anonymize) return `${Math.round((Number(valManwon) || 0) * 10) / 10}만`;
            return `월급의 ${(((Number(valManwon) || 0) / sal) * 100).toFixed(1)}%`;
        };

        const lines = [];
        lines.push(`# 자산 플래너 AI 브리핑 (${todayStr}${anonymize ? ' · 금액 익명화' : ''})`);
        lines.push('');

        // 1. 핵심 요약
        if (sections.summary) {
            const sal = Number(appData.monthlySalary) || 0;
            const fixedExp = (appData.monthlyExpenses || []).reduce((s, e) => s + (Number(e?.amount) || 0), 0);
            const activeInstallment = (appData.expenseEvents || []).reduce((s, e) => s + (Number(e?.amount) || 0), 0);
            const avail = sal - fixedExp - activeInstallment;
            const saveRate = sal > 0 ? (avail / sal) * 100 : 0;

            lines.push('## 1. 핵심 요약');
            if (anonymize) {
                lines.push(`- 자산 구조: 순자산 비중 ${curGross > 0 ? ((curNet / curGross) * 100).toFixed(1) : '100.0'}% / 부채비율 ${debtRatio.toFixed(1)}% (금액 비공개)`);
                lines.push(`- 월 현금흐름: 고정지출 ${sal > 0 ? ((fixedExp / sal) * 100).toFixed(1) : '0.0'}% + 할부 ${sal > 0 ? ((activeInstallment / sal) * 100).toFixed(1) : '0.0'}% / 가용(저축여력) ${saveRate.toFixed(1)}%`);
            } else {
                lines.push(`- 순자산: ${Math.round(curNet).toLocaleString()}만 (총자산 ${Math.round(curGross).toLocaleString()}만 / 총부채 ${Math.round(curLoan).toLocaleString()}만 / 부채비율 ${debtRatio.toFixed(1)}%)`);
                lines.push(`- 월 현금흐름: 월급 ${sal.toLocaleString()}만(${appData.salaryDay || 25}일) - 고정지출 ${fixedExp.toLocaleString()}만${activeInstallment > 0 ? ` - 할부 ${activeInstallment.toLocaleString()}만` : ''} = 가용 ${Math.round(avail * 10) / 10}만 (저축률 ${saveRate.toFixed(1)}%)`);
            }
            lines.push(`- 주거래/잉여금 계좌: ${appData.mainCashFlowAccount || '-'} / ${appData.residualAccount || '-'} | 적용 환율: ${Math.round(fxRate).toLocaleString()}원/USD`);
            lines.push('');
        }

        // 2. 계좌 및 부채 상세
        if (sections.accounts) {
            lines.push('## 2. 계좌 및 부채 상세');
            lines.push(`| 섹터 | 계좌명 | ${anonymize ? '비중' : '잔액(만)'} | ${anonymize ? '월납입(월급대비)' : '월납입(만)'} | 출처 | 연이율 | 수수료 | 비고/예수금/목적자금 |`);
            lines.push('|---|---|---:|---:|---|---:|---:|---|');

            ['deposit', 'savings', 'investment', 'pension', 'realestate', 'car', 'misc'].forEach(secKey => {
                (assets[secKey] || []).forEach(acc => {
                    if (!acc) return;
                    const notes = [];
                    const baseAmt = Number(acc.baseAmount) || 0;
                    if (baseAmt > 0) {
                        notes.push(`예수금 ${fmtAmt(baseAmt)}${acc.cashCategory ? `(${acc.cashCategory})` : ''}`);
                    }
                    const pTags = Array.isArray(acc.purposeTags) ? acc.purposeTags : [];
                    if (pTags.length > 0) {
                        const allocTags = pTags.filter(t => t?.type !== 'incoming');
                        const incTags = pTags.filter(t => t?.type === 'incoming');
                        if (allocTags.length > 0) {
                            notes.push(`[용처] ${allocTags.map(t => `${t.label} ${fmtAmt(t.amount)}`).join(', ')}`);
                        }
                        if (incTags.length > 0) {
                            const incSum = incTags.reduce((s, t) => s + (Number(t.amount) || 0), 0);
                            const projected = (Number(acc.amount) || 0) + incSum;
                            notes.push(`[유입예정] ${incTags.map(t => `${t.label} +${fmtAmt(t.amount)}`).join(', ')} (예정총액 ${fmtAmt(projected)})`);
                        }
                    }
                    if (acc.memo && String(acc.memo).trim()) {
                        notes.push(String(acc.memo).replace(/\n/g, ' ').trim());
                    }
                    lines.push(`| ${SECTOR_LABELS[secKey]} | ${acc.name || '-'} | ${fmtAmt(acc.amount)} | ${fmtSalaryAmt(acc.monthlyContrib)} | ${acc.monthlyContributionFrom || '월 고정수입'} | ${acc.rate ?? 0}% | ${acc.feeRate ?? 0}% | ${notes.join(' / ') || '-'} |`);
                });
            });

            const loans = assets.loan || [];
            if (loans.length > 0) {
                lines.push('');
                lines.push('### 대출 상세');
                lines.push(`| 대출명 | ${anonymize ? '비중' : '잔액(만)'} | 금리 | ${anonymize ? '월상환' : '월상환(만)'} | 상환방식 | 출금계좌 | 시작월 | 만기 | 메모 |`);
                lines.push('|---|---:|---:|---:|---|---|---|---|---|');
                loans.forEach(l => {
                    if (!l) return;
                    lines.push(`| ${l.name || '-'} | ${fmtAmt(l.amount)} | ${l.rate ?? 0}% | ${fmtSalaryAmt(l.monthlyContrib)} | ${l.repaymentMethod || l.repaymentType || '-'} | ${l.repaymentAccount === 'salary' ? '월급' : (l.repaymentAccount || '-')} | ${l.loanStartDate || '-'} | ${l.maturityMonth || l.loanTerm || '-'}개월 | ${String(l.memo || '-').replace(/\n/g, ' ')} |`);
                });
            }
            lines.push('');
        }

        // 3. 통합 보유 종목 & 달러 환노출
        if (sections.stocks) {
            const stockRows = [];
            let totalStockVal = 0;
            let usdExposedVal = 0;

            // 1차 스캔: 동일 티커에 대해 어느 계좌든 명시적으로 지정된 category 우선 수집
            const explicitTickerCategoryMap = new Map();
            Object.keys(assets).forEach(secKey => {
                (assets[secKey] || []).forEach(acc => {
                    (acc?.linkedItems || []).forEach(item => {
                        const tk = (item?.ticker || '').trim().toUpperCase();
                        if (tk && item?.category) {
                            explicitTickerCategoryMap.set(tk, item.category);
                        }
                    });
                });
            });

            // App.jsx 포트폴리오/종목표와 100% 동일한 자동 분류 규칙
            const resolveStockCategory = (item) => {
                const ticker = (item?.ticker || '').trim().toUpperCase();
                const explicit = item?.category || explicitTickerCategoryMap.get(ticker);
                if (explicit) return explicit;
                const name = item?.name || '';
                if (/GOLD|IAU|GLD|411060|금현물|금\s*99/i.test(ticker) || /금현물|금\s*99|골드/i.test(name)) return '금';
                if (/BTC|ETH|SOL|XRP|DOGE|코인|가상자산|비트코인|이더리움/i.test(ticker) || /비트코인|이더리움/i.test(name)) return '코인';
                if (/CD금리|KOFR|머니마켓|단기채|MMF/i.test(name)) return '현금';
                if (/^(TLT|IEF|SHY|BND|AGG|GOVT|EDV|TMF|TMV|LQD|HYG|TIP|VGIT|VGLT|VGSH|SGOV|BIL)$/i.test(ticker) || /국채|국고채|회사채|채권|미국채|장기채|중기채|종합채권|전단채|산금채/i.test(name)) return '채권';
                if (/S&P500|SP500|나스닥|NASDAQ|코스피|200|VOO|QQQ|SPY|IVV|SCHD|379800|379810|360750|449180|ETF/i.test(name) || /^(VOO|QQQ|SPY|IVV|SCHD|JEPI|JEPQ|VT|VTI|379800|379810|360750|449180)$/i.test(ticker)) return '지수';
                return '개별주';
            };

            Object.keys(assets).forEach(secKey => {
                (assets[secKey] || []).forEach(acc => {
                    (acc?.linkedItems || []).forEach(item => {
                        const shares = Number(item?.shares) || 0;
                        if (!item?.ticker || shares <= 0) return;
                        const curPrice = Number(item.currentPrice) || 0;
                        const avgPrice = Number(item.avgPrice) || 0;
                        const basePrice = Number(item.basePrice) || 0;
                        const valMan = (curPrice * shares) / 10000;
                        totalStockVal += valMan;

                        const isDirectUsd = /^[A-Za-z]/.test(item.ticker) && !/\.KS$/i.test(item.ticker) && !/^KRW-/i.test(item.ticker);
                        const isKrUsEtf = /미국|S&P|나스닥|NASDAQ|배당다우|필라델피아|빅테크|테크TOP/i.test(item.name || '') && !/\(H\)|환헤지/i.test(item.name || '');
                        if (isDirectUsd || isKrUsEtf) usdExposedVal += valMan;

                        const profitPct = avgPrice > 0 ? ((curPrice - avgPrice) / avgPrice) * 100 : 0;
                        const changePct = (curPrice > 0 && basePrice > 0 && basePrice !== curPrice)
                            ? ((curPrice - basePrice) / basePrice) * 100
                            : (Number(item.changePct) || 0);
                        stockRows.push({
                            name: item.name || item.ticker,
                            ticker: item.ticker,
                            category: resolveStockCategory(item),
                            shares,
                            avgPrice,
                            curPrice,
                            valMan,
                            profitPct,
                            changePct,
                            accountName: acc.name || SECTOR_LABELS[secKey]
                        });
                    });
                });
            });

            if (stockRows.length > 0) {
                stockRows.sort((a, b) => b.valMan - a.valMan);
                const fxExposurePct = totalStockVal > 0 ? (usdExposedVal / totalStockVal) * 100 : 0;
                lines.push('## 3. 통합 보유 종목 & 환노출');
                lines.push(`- 총 보유 종목: ${stockRows.length}건 | 달러 환노출 비중: 투자종목 중 약 ${fxExposurePct.toFixed(1)}%`);
                lines.push('');
                lines.push(`| 종목명(티커) | 분류 | ${anonymize ? '수량' : '수량'} | ${anonymize ? '수익률' : '평단가 | 현재가 | 평가액(만) | 수익률'} | 당일 | 비중 | 계좌 |`);
                lines.push(anonymize ? '|---|---|---:|---:|---:|---:|---|' : '|---|---|---:|---:|---:|---:|---:|---:|---:|---|');
                stockRows.forEach(r => {
                    const weight = totalStockVal > 0 ? (r.valMan / totalStockVal) * 100 : 0;
                    const profStr = `${r.profitPct >= 0 ? '+' : ''}${r.profitPct.toFixed(1)}%`;
                    const dayStr = `${r.changePct >= 0 ? '+' : ''}${r.changePct.toFixed(1)}%`;
                    if (anonymize) {
                        lines.push(`| ${r.name} (${r.ticker}) | ${r.category} | - | ${profStr} | ${dayStr} | ${weight.toFixed(1)}% | ${r.accountName} |`);
                    } else {
                        lines.push(`| ${r.name} (${r.ticker}) | ${r.category} | ${r.shares} | ${Math.round(r.avgPrice).toLocaleString()} | ${Math.round(r.curPrice).toLocaleString()} | ${Math.round(r.valMan * 10) / 10} | ${profStr} | ${dayStr} | ${weight.toFixed(1)}% | ${r.accountName} |`);
                    }
                });
                lines.push('');
            }
        }

        // 4. 지출 · 기간지출(할부) · 일회성 이벤트 · 미래 페이즈
        if (sections.cashflow) {
            lines.push('## 4. 지출 · 예정 이벤트 · 미래 페이즈');
            const exps = appData.monthlyExpenses || [];
            if (exps.length > 0) {
                lines.push(`- 고정지출: ${exps.map(e => `${e.name} ${fmtSalaryAmt(e.amount)}(${e.day || '-'}일)`).join(', ')}`);
            }
            const expEvents = appData.expenseEvents || [];
            if (expEvents.length > 0) {
                lines.push(`- 기간지출/할부: ${expEvents.map(e => `${e.name} 월 ${fmtSalaryAmt(e.amount)} (${e.startMonth || '?'}~${e.endMonth || '?'})`).join(', ')}`);
            }
            const oneTime = appData.oneTimeEvents || [];
            if (oneTime.length > 0) {
                lines.push(`- 일회성 이벤트: ${oneTime.map(e => `${e.date || e.month || '?'} ${e.name} ${Number(e.amount) >= 0 ? '+' : ''}${fmtAmt(e.amount)}`).join(', ')}`);
            }
            const phases = appData.futurePhases || [];
            if (phases.length > 0) {
                lines.push(`- 미래 페이즈 (${phases.length}개): ${phases.map(p => `[${p.startDate || p.date || '?'} ${p.name || '구간 변경'}]${p.data?.monthlySalary ? ` 월급 ${fmtSalaryAmt(p.data.monthlySalary)}` : ''}`).join(' / ')}`);
            }
            lines.push('');
        }

        // 5. 8대 섹터 리밸런싱 현황
        if (sections.rebalance) {
            const targets = appData.rebalancingTargets || {};
            const secKeys = ['deposit', 'savings', 'investment', 'pension', 'realestate', 'car', 'misc'];
            const nonLoanTotal = secKeys.reduce((sum, k) => sum + (assets[k] || []).reduce((s, a) => s + Math.max(0, Number(a?.amount) || 0), 0), 0);
            if (nonLoanTotal > 0) {
                lines.push('## 5. 8대 섹터 리밸런싱 현황');
                lines.push(`| 섹터 | ${anonymize ? '현재비중' : '현재액(만) | 현재비중'} | 목표비중 | 괴리 | ${anonymize ? '방향' : '과부족(만)'} |`);
                lines.push(anonymize ? '|---|---:|---:|---:|---|' : '|---|---:|---:|---:|---:|---:|');
                secKeys.forEach(k => {
                    const cur = (assets[k] || []).reduce((s, a) => s + Math.max(0, Number(a?.amount) || 0), 0);
                    const tgtPct = Number(targets[k]) || 0;
                    if (cur <= 0 && tgtPct <= 0) return;
                    const curPct = (cur / nonLoanTotal) * 100;
                    const diffPct = curPct - tgtPct;
                    const diffAmt = (nonLoanTotal * (tgtPct / 100)) - cur;
                    if (anonymize) {
                        lines.push(`| ${SECTOR_LABELS[k]} | ${curPct.toFixed(1)}% | ${tgtPct.toFixed(1)}% | ${diffPct >= 0 ? '+' : ''}${diffPct.toFixed(1)}%p | ${diffAmt > 0 ? '매수필요' : diffAmt < 0 ? '비중초과' : '적정'} |`);
                    } else {
                        lines.push(`| ${SECTOR_LABELS[k]} | ${Math.round(cur).toLocaleString()} | ${curPct.toFixed(1)}% | ${tgtPct.toFixed(1)}% | ${diffPct >= 0 ? '+' : ''}${diffPct.toFixed(1)}%p | ${diffAmt >= 0 ? '+' : ''}${Math.round(diffAmt).toLocaleString()} |`);
                    }
                });
                lines.push('');
            }
        }

        // 6. 자산 히스토리 추이 & MDD
        if (sections.history && Array.isArray(assetHistory) && assetHistory.length > 0) {
            const sorted = [...assetHistory]
                .filter(h => h && h.date && Number.isFinite(Number(h.netWorth)))
                .sort((a, b) => new Date(a.date) - new Date(b.date));

            if (sorted.length > 0) {
                let peak = -Infinity;
                let peakDate = sorted[0].date;
                let maxDdPct = 0;
                let maxDdDate = sorted[0].date;
                let maxRecoveryDays = 0;
                let ddStartDate = null;

                sorted.forEach(h => {
                    const v = Number(h.netWorth) || 0;
                    if (v >= peak) {
                        if (ddStartDate) {
                            const days = Math.round((new Date(h.date) - new Date(ddStartDate)) / 86400000);
                            if (days > maxRecoveryDays) maxRecoveryDays = days;
                            ddStartDate = null;
                        }
                        peak = v;
                        peakDate = h.date;
                    } else if (peak > 0) {
                        if (!ddStartDate) ddStartDate = peakDate;
                        const dd = ((v - peak) / peak) * 100;
                        if (dd < maxDdPct) {
                            maxDdPct = dd;
                            maxDdDate = h.date;
                        }
                    }
                });

                const latest = sorted[sorted.length - 1];
                const curFromPeak = peak > 0 ? (((Number(latest.netWorth) || 0) - peak) / peak) * 100 : 0;

                // 스마트 압축: 월말 + 최근 6건 + 메모/핀 고정 시점만 추출
                const keepSet = new Set();
                const byMonth = new Map();
                sorted.forEach(h => {
                    byMonth.set(h.date.slice(0, 7), h.date);
                    if (h.pinned || (h.memo && String(h.memo).trim())) keepSet.add(h.date);
                });
                byMonth.forEach(d => keepSet.add(d));
                sorted.slice(-6).forEach(h => keepSet.add(h.date));
                const compressed = sorted.filter(h => keepSet.has(h.date));

                lines.push('## 6. 자산 히스토리 추이 & MDD');
                lines.push(`- 역대 최고 순자산: ${anonymize ? '기준(100%)' : `${Math.round(peak).toLocaleString()}만`} (${peakDate}) | 현재 고점 대비: ${curFromPeak.toFixed(1)}%`);
                lines.push(`- 역대 최대 낙폭(MDD): ${maxDdPct.toFixed(1)}% (${maxDdDate}) | 최장 회복기간: ${maxRecoveryDays}일`);
                lines.push('- 주요 추이 (월말 · 메모/★핀 · 최근 압축):');
                compressed.forEach(h => {
                    const valStr = anonymize
                        ? `고점 대비 ${peak > 0 ? ((Number(h.netWorth) / peak) * 100).toFixed(1) : '100.0'}%`
                        : `${Math.round(Number(h.netWorth) || 0).toLocaleString()}만`;
                    const note = h.memo ? ` (${h.pinned ? '★' : ''}${String(h.memo).replace(/\n/g, ' ').trim()})` : (h.pinned ? ' (★핀)' : '');
                    lines.push(`  - ${h.date}: ${valStr}${note}`);
                });
                lines.push('');
            }
        }

        // 7. 2026 연말정산 미리보기 저장값 (TaxSettlementPreview 실제 페이로드 필드 100% 매칭)
        if (sections.tax && taxSavedData) {
            lines.push('## 7. 2026 연말정산 미리보기 (저장값)');
            const td = taxSavedData;
            const n = (v) => Number(v) || 0;
            const fmtTax = (v) => anonymize ? '비공개' : `${Math.round(n(v) * 10) / 10}만`;

            // 7-1. 기본 급여 · 인적 · 감면
            const salaryVal = n(td.salaryManwon ?? td.totalSalary);
            const basicBits = [];
            if (salaryVal > 0) basicBits.push(`총급여 ${fmtTax(salaryVal)}`);
            if (n(td.dependents) > 0) basicBits.push(`부양가족(본인포함) ${n(td.dependents)}명`);
            if (n(td.numChildren) > 0) basicBits.push(`자녀 ${n(td.numChildren)}명`);
            if (td.withholdingRatio) basicBits.push(`원천징수 ${td.withholdingRatio}%`);
            if (n(td.customPrepaidTax) > 0) basicBits.push(`기납부세액(직접입력) ${fmtTax(td.customPrepaidTax)}`);
            if (td.smeReductionType && td.smeReductionType !== 'none') basicBits.push(`중소기업 감면(${td.smeReductionType})`);
            if (basicBits.length > 0) lines.push(`- 기본: ${basicBits.join(' | ')}`);

            // 7-2. 소비 · 카드 소득공제
            const cardBits = [];
            if (n(td.creditCard) > 0) cardBits.push(`신용카드 ${fmtTax(td.creditCard)}`);
            if (n(td.debitCard) > 0) cardBits.push(`체크카드 ${fmtTax(td.debitCard)}`);
            if (n(td.cashReceipt) > 0) cardBits.push(`현금영수증 ${fmtTax(td.cashReceipt)}`);
            const cultureSum = n(td.cultureCredit) + n(td.cultureDebit) + n(td.cultureCash) + n(td.cultureBooks) + n(td.gymGeneral) + n(td.gymPtLesson);
            if (cultureSum > 0) cardBits.push(`문화·체육 ${fmtTax(cultureSum)}`);
            if (n(td.market) > 0) cardBits.push(`전통시장 ${fmtTax(td.market)}`);
            if (n(td.transit) > 0) cardBits.push(`대중교통 ${fmtTax(td.transit)}`);
            if (cardBits.length > 0) lines.push(`- 카드·소비: ${cardBits.join(' | ')}`);

            // 7-3. 연금 · 주거 · 금융 세액/소득공제
            const finBits = [];
            if (n(td.pensionSavings) > 0) finBits.push(`연금저축 ${fmtTax(td.pensionSavings)}`);
            if (n(td.irp) > 0) finBits.push(`IRP ${fmtTax(td.irp)}`);
            if (n(td.isaPensionTransfer) > 0) finBits.push(`ISA연금전환 ${fmtTax(td.isaPensionTransfer)}`);
            if (n(td.housingSavings) > 0) finBits.push(`주택청약 ${fmtTax(td.housingSavings)}`);
            if (n(td.rentExpenses) > 0) finBits.push(`월세 ${fmtTax(td.rentExpenses)}`);
            if (n(td.housingLeaseRepay) > 0) finBits.push(`전세대출상환 ${fmtTax(td.housingLeaseRepay)}`);
            if (n(td.mortgageInterest) > 0) finBits.push(`주담대이자 ${fmtTax(td.mortgageInterest)}`);
            if (n(td.youthFund) > 0) finBits.push(`청년형장기펀드 ${fmtTax(td.youthFund)}`);
            if (n(td.ventureInvestment) > 0) finBits.push(`벤처투자 ${fmtTax(td.ventureInvestment)}`);
            if (finBits.length > 0) lines.push(`- 연금·주거·금융: ${finBits.join(' | ')}`);

            // 7-4. 보장성보험 · 의료 · 교육 · 기부금
            const etcBits = [];
            const insSum = n(td.insuranceExpenses) + n(td.disabledInsuranceExpenses);
            if (insSum > 0) etcBits.push(`보장성보험 ${fmtTax(insSum)}`);
            const medSum = n(td.medicalGeneral) + n(td.medicalSenior) + n(td.medicalInfertility) + n(td.medicalPremature);
            if (medSum > 0) etcBits.push(`의료비 ${fmtTax(medSum)}`);
            if (n(td.educationExpenses) > 0) etcBits.push(`교육비 ${fmtTax(td.educationExpenses)}`);
            const donSum = n(td.politicalDonation) + n(td.hometownUnder10) + n(td.hometown10to20) + n(td.hometownSpecialOver20) + n(td.hometownGeneralOver20) + n(td.specialDonation) + n(td.employeeStockDonation) + n(td.nonReligiousDonation) + n(td.religiousDonation);
            if (donSum > 0) etcBits.push(`기부금 ${fmtTax(donSum)}`);
            if (etcBits.length > 0) lines.push(`- 보험·의료·교육·기부: ${etcBits.join(' | ')}`);

            if (basicBits.length === 0 && cardBits.length === 0 && finBits.length === 0 && etcBits.length === 0) {
                lines.push('- 저장된 연말정산 항목 없음 (세부 수치 미입력)');
            }
            lines.push('');
        }

        // 8. 선택된 메모
        if (sections.memos && memoList.length > 0) {
            const picked = memoList.filter(m => selectedMemoIds[m.id]);
            if (picked.length > 0) {
                lines.push('## 8. 메모');
                picked.forEach(m => {
                    lines.push(`### ${m.title}`);
                    lines.push(m.content || '(내용 없음)');
                    lines.push('');
                });
            }
        }

        return lines.join('\n').trim();
    }, [isOpen, appData, calculation, assetHistory, sections, anonymize, selectedMemoIds, memoList, taxSavedData]);

    const tokenEstimate = useMemo(() => estimateTokens(markdownText), [markdownText]);

    if (!isOpen) return null;

    const handleCopy = async () => {
        try {
            await navigator.clipboard.writeText(markdownText);
            setCopied(true);
            if (addToast) addToast(`AI 브리핑이 클립보드에 복사되었습니다! (약 ${tokenEstimate.toLocaleString()} 토큰)`, 'success');
            setTimeout(() => setCopied(false), 2000);
        } catch {
            if (addToast) addToast('복사에 실패했습니다. 미리보기에서 직접 복사해 주세요.', 'error');
        }
    };

    const handleDownloadMd = () => {
        try {
            const todayStr = new Date().toISOString().slice(0, 10);
            const blob = new Blob([markdownText], { type: 'text/markdown;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `asset_ai_briefing_${todayStr}.md`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            if (addToast) addToast('AI 브리핑 마크다운(.md) 파일을 저장했습니다.', 'success');
        } catch {
            if (addToast) addToast('파일 저장 중 오류가 발생했습니다.', 'error');
        }
    };

    const toggleSection = (key) => {
        setSections(prev => ({ ...prev, [key]: !prev[key] }));
    };

    const sectionItems = [
        { key: 'summary', label: '1. 핵심 요약' },
        { key: 'accounts', label: '2. 계좌·꼬리표·대출' },
        { key: 'stocks', label: '3. 보유 종목·환노출' },
        { key: 'cashflow', label: '4. 지출·할부·페이즈' },
        { key: 'rebalance', label: '5. 리밸런싱 현황' },
        { key: 'history', label: '6. 히스토리·MDD' },
        { key: 'tax', label: '7. 연말정산 저장값' },
        { key: 'memos', label: `8. 메모 (${memoList.length})` }
    ];

    return (
        <div className="fixed inset-0 z-[140] bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200">
            <div className="w-full max-w-3xl max-h-[92vh] flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden">
                {/* 헤더 */}
                <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
                    <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                            <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M12 8V4H8" />
                                <rect width="16" height="12" x="4" y="8" rx="2" />
                                <path strokeLinecap="round" strokeLinejoin="round" d="M2 14h2M20 14h2M15 13v2M9 13v2" />
                            </svg>
                        </span>
                        <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                                <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">AI 분석용 통합 브리핑 내보내기</h2>
                                <span className="text-[10px] font-mono font-black px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 tabular-nums">
                                    약 {tokenEstimate.toLocaleString()} tokens
                                </span>
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                이미지 PDF 대비 토큰을 ~90% 절감하면서 ChatGPT · Claude · Gemini에 바로 붙여넣을 수 있습니다.
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                        ✕
                    </button>
                </div>

                {/* 본문 */}
                <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 custom-scrollbar">
                    {/* 포함 섹션 체크박스 */}
                    <div className="space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-black text-slate-700 dark:text-slate-200">포함할 데이터 선택</span>
                            <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-[11px] font-bold text-amber-800 dark:text-amber-300 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={anonymize}
                                    onChange={(e) => setAnonymize(e.target.checked)}
                                    className="w-3.5 h-3.5 rounded text-amber-600"
                                />
                                <span>금액 익명화 (비중 %로 변환)</span>
                            </label>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            {sectionItems.map(item => (
                                <label
                                    key={item.key}
                                    className={`flex items-center gap-2 px-2.5 py-2 rounded-xl border text-xs font-bold cursor-pointer transition-all ${
                                        sections[item.key]
                                            ? 'bg-indigo-50/70 dark:bg-indigo-950/40 border-indigo-300 dark:border-indigo-700 text-indigo-800 dark:text-indigo-200'
                                            : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400'
                                    }`}
                                >
                                    <input
                                        type="checkbox"
                                        checked={sections[item.key]}
                                        onChange={() => toggleSection(item.key)}
                                        className="w-3.5 h-3.5 rounded text-indigo-600 shrink-0"
                                    />
                                    <span className="truncate">{item.label}</span>
                                </label>
                            ))}
                        </div>
                    </div>

                    {/* 자유 메모장 체크 시 제목별 개별 선택 */}
                    {sections.memos && (
                        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2 animate-in fade-in duration-200">
                            <div className="flex items-center justify-between text-[11px]">
                                <span className="font-black text-slate-700 dark:text-slate-200">포함할 메모 선택 (제목 기준)</span>
                                {memoList.length > 0 && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            const allChecked = memoList.every(m => selectedMemoIds[m.id]);
                                            const next = {};
                                            memoList.forEach(m => { next[m.id] = !allChecked; });
                                            setSelectedMemoIds(next);
                                        }}
                                        className="text-indigo-600 dark:text-indigo-400 font-bold hover:underline cursor-pointer"
                                    >
                                        {memoList.every(m => selectedMemoIds[m.id]) ? '전체 해제' : '전체 선택'}
                                    </button>
                                )}
                            </div>
                            {memoList.length === 0 ? (
                                <p className="text-[11px] text-slate-400">저장된 메모가 없습니다.</p>
                            ) : (
                                <div className="flex flex-wrap gap-1.5">
                                    {memoList.map(m => (
                                        <label
                                            key={m.id}
                                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer transition-colors ${
                                                selectedMemoIds[m.id]
                                                    ? 'bg-indigo-600 text-white border-indigo-600'
                                                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                                            }`}
                                        >
                                            <input
                                                type="checkbox"
                                                checked={Boolean(selectedMemoIds[m.id])}
                                                onChange={() => setSelectedMemoIds(prev => ({ ...prev, [m.id]: !prev[m.id] }))}
                                                className="hidden"
                                            />
                                            <span>{selectedMemoIds[m.id] ? '✓' : '+'}</span>
                                            <span className="max-w-[180px] truncate">{m.title}</span>
                                        </label>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}

                    {/* 실시간 마크다운 미리보기 */}
                    <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                            <span className="font-bold">복사될 마크다운 미리보기</span>
                            <span className="font-mono tabular-nums">{markdownText.length.toLocaleString()}자 · 약 {tokenEstimate.toLocaleString()} tokens</span>
                        </div>
                        <textarea
                            readOnly
                            value={markdownText}
                            rows={12}
                            className="w-full p-3 rounded-xl bg-slate-950 text-slate-100 font-mono text-[11px] leading-relaxed border border-slate-800 outline-none custom-scrollbar resize-y"
                        />
                    </div>
                </div>

                {/* 하단 액션 바 */}
                <div className="px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-900/80 shrink-0">
                    <button
                        type="button"
                        onClick={handleDownloadMd}
                        className="px-4 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-extrabold transition-colors cursor-pointer flex items-center gap-1.5"
                    >
                        <span>💾</span>
                        <span>.md 파일 저장</span>
                    </button>
                    <button
                        type="button"
                        onClick={handleCopy}
                        className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-black shadow-md shadow-indigo-500/20 transition-all cursor-pointer flex items-center gap-1.5"
                    >
                        <span>{copied ? '✓' : '📋'}</span>
                        <span>{copied ? '클립보드 복사 완료!' : 'AI 브리핑 클립보드 복사'}</span>
                    </button>
                </div>
            </div>
        </div>
    );
}
