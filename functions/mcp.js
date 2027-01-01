import {
    getSupabaseConfig,
    decryptNormalModeData,
    jsonResponse
} from './_lib/mcpAuth.js';

const SERVER_INFO = {
    name: 'asset-planner-mcp',
    version: '1.1.0'
};

const SECTOR_LABELS = {
    deposit: '입출금',
    savings: '저축',
    investment: '투자',
    pension: '연금',
    realestate: '부동산',
    car: '자동차',
    misc: '기타',
    loan: '대출'
};

const ALL_BRIEFING_SECTIONS = ['summary', 'accounts', 'stocks', 'cashflow', 'rebalance', 'history'];

const TOOLS = [
    {
        name: 'get_portfolio_briefing',
        description: '사용자의 전체 자산 포트폴리오 통합 브리핑(핵심 요약·월 현금흐름·할부·계좌별 예수금/월납입/꼬리표 용처·유입예정·대출 상환조건·보유 종목/달러 환노출/당일 등락률·고정지출/할부/예정 이벤트·8대 섹터 리밸런싱 괴리·히스토리 MDD 및 장기 추이)을 단 1회 호출로 읽기 전용 조회합니다. sections를 생략하면 전체를 반환합니다.',
        inputSchema: {
            type: 'object',
            properties: {
                sections: {
                    type: 'array',
                    items: {
                        type: 'string',
                        enum: ALL_BRIEFING_SECTIONS
                    },
                    description: '특정 섹션만 필요할 때 선택 (summary, accounts, stocks, cashflow, rebalance, history). 생략 시 전체 반환.'
                },
                stock_category: {
                    type: 'string',
                    description: '보유 종목 중 특정 자산군만 필터링할 때 입력 (예: 지수, 개별주, 채권, 금, 코인, 현금). 생략 시 전체.'
                }
            },
            additionalProperties: false
        }
    },
    {
        name: 'get_tax_preview',
        description: '사용자가 2026 연말정산 미리보기에 저장한 유효 공제 항목(0원/미입력 필드 제외)만 압축하여 읽기 전용으로 조회합니다.',
        inputSchema: {
            type: 'object',
            properties: {},
            additionalProperties: false
        }
    },
    {
        name: 'get_memos',
        description: '사용자의 투자 원칙 및 메모 목록과 본문을 읽기 전용으로 조회합니다.',
        inputSchema: {
            type: 'object',
            properties: {},
            additionalProperties: false
        }
    }
];

function fmtMan(v) {
    const num = Number(v) || 0;
    const rounded = Math.round(num * 10) / 10;
    return `${rounded.toLocaleString()}만`;
}

function fmtKstDateTime(isoStr) {
    if (!isoStr) return '알 수 없음';
    const d = new Date(isoStr);
    if (Number.isNaN(d.getTime())) return String(isoStr);
    const kst = new Date(d.getTime() + 9 * 60 * 60 * 1000);
    const yyyy = kst.getUTCFullYear();
    const mm = String(kst.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(kst.getUTCDate()).padStart(2, '0');
    const hh = String(kst.getUTCHours()).padStart(2, '0');
    const mi = String(kst.getUTCMinutes()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd} ${hh}:${mi} KST`;
}

async function fetchLiveUsdKrw(env) {
    // 1차: 설정된 TOSS_PROXY_URL 또는 공개 환율 API에서 실시간 USD/KRW 조회 (짧은 타임아웃)
    const tryFetch = async (url, extractor) => {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 2500);
        try {
            const res = await fetch(url, { signal: ctrl.signal });
            if (!res.ok) return 0;
            const json = await res.json();
            const val = Number(extractor(json)) || 0;
            return val > 800 && val < 3000 ? val : 0;
        } catch {
            return 0;
        } finally {
            clearTimeout(timer);
        }
    };

    const proxyBase = String(env?.TOSS_PROXY_URL || '').replace(/\/+$/, '');
    if (proxyBase) {
        const tossFx = await tryFetch(
            `${proxyBase}/api/v1/exchange-rate/USD/KRW`,
            j => j?.result?.exchangeRate || j?.result?.rate || j?.exchangeRate || j?.rate
        );
        if (tossFx > 0) return tossFx;
    }

    return tryFetch('https://open.er-api.com/v6/latest/USD', j => j?.rates?.KRW);
}

function classifyStockCategory(item, inheritedMap) {
    const ticker = String(item?.ticker || '').trim().toUpperCase();
    const explicit = (item?.assetCategory && item.assetCategory !== 'auto') ? item.assetCategory
        : (item?.category && item.category !== 'auto') ? item.category
        : (ticker && inheritedMap.has(ticker) ? inheritedMap.get(ticker) : null);
    if (explicit) return explicit;

    const name = String(item?.name || '');
    if (/GOLD|IAU|GLD|411060|319640|132030|금현물|금\s*99/i.test(ticker) || /금현물|금\s*99|골드|GOLD/i.test(name)) return '금';
    if (/BTC|ETH|SOL|XRP|DOGE|IBIT|FBTC|코인|가상자산|비트코인|이더리움/i.test(ticker) || /비트코인|이더리움|솔라나|리플|코인/i.test(name)) return '코인';
    if (/CD금리|KOFR|파킹|머니마켓|단기채|MMF/i.test(name) || /^(SGOV|BIL|SHV|357870|423160|459580)$/i.test(ticker)) return '현금';
    if (/^(TLT|IEF|SHY|BND|AGG|GOVT|EDV|TMF|TMV|LQD|HYG|TIP|VGIT|VGLT|VGSH|305080|453850|385560)$/i.test(ticker) || /국채|국고채|회사채|채권|미국채|장기채|중기채|종합채권|전단채|산금채/i.test(name)) return '채권';
    if (/S&P|SP500|나스닥|NASDAQ|코스피|KOSPI|KOSDAQ|다우|DOW|배당다우|반도체TOP|테크TOP|빅테크|ETF|KODEX|TIGER|ACE|RISE|SOL|PLUS|KIWOOM|HANARO|TIMEFOLIO/i.test(name) || /^(VOO|QQQ|QQQM|SPY|IVV|SCHD|JEPI|JEPQ|VT|VTI|QLD|TQQQ|SOXX|379800|379810|360750|449180|133690|360200|458730|446720|069500)$/i.test(ticker)) {
        return '지수';
    }
    return '개별주';
}

async function verifyUserAndGetEmail(token, supabaseUrl, anonKey) {
    const res = await fetch(`${supabaseUrl}/auth/v1/user`, {
        method: 'GET',
        headers: {
            apikey: anonKey,
            Authorization: `Bearer ${token}`
        }
    });
    if (!res.ok) return null;
    const user = await res.json();
    return user?.email || null;
}

async function fetchUserBundle(token, email, env) {
    const { url: supabaseUrl, anonKey, securityKey } = getSupabaseConfig(env);
    const queryUrl = `${supabaseUrl}/rest/v1/user_assets?select=data,updated_at,encryption_type&email=eq.${encodeURIComponent(email)}&order=updated_at.desc&limit=1`;
    const res = await fetch(queryUrl, {
        method: 'GET',
        headers: {
            apikey: anonKey,
            Authorization: `Bearer ${token}`,
            Accept: 'application/json'
        }
    });
    if (!res.ok) throw new Error(`Supabase query failed (${res.status})`);
    const rows = await res.json();
    const row = Array.isArray(rows) ? rows[0] : null;
    if (!row || !row.data) {
        return { errorText: '클라우드에 저장된 자산 데이터가 없습니다.' };
    }

    const encType = row.encryption_type || 'none';
    if (encType === 'secure') {
        return {
            errorText: '현재 계정은 [보안 모드(종단간 암호화)]가 활성화되어 있어 서버에서 데이터를 복호화할 수 없습니다. Gemini MCP 연동을 사용하려면 자산플래너 앱 설정에서 [일반 모드]로 전환해 주세요.'
        };
    }

    let parsed = row.data;
    if (encType === 'normal' || (typeof row.data === 'string' && row.data.startsWith('v2:'))) {
        parsed = await decryptNormalModeData(row.data, email, securityKey);
    } else if (typeof row.data === 'string') {
        parsed = JSON.parse(row.data);
    }

    if (!parsed || typeof parsed !== 'object') {
        return {
            errorText: '저장된 데이터 포맷을 읽을 수 없습니다. 웹사이트에서 로그인 후 Ctrl+S로 한 번 저장해 최신 포맷으로 갱신해 주세요.'
        };
    }

    return {
        updatedAt: row.updated_at,
        appData: parsed?.appData || parsed || {},
        assetHistory: Array.isArray(parsed?.assetHistory) ? parsed.assetHistory : []
    };
}

async function fetchTaxData(token, email, env) {
    const { url: supabaseUrl, anonKey } = getSupabaseConfig(env);
    const queryUrl = `${supabaseUrl}/rest/v1/user_additional_data?select=data,updated_at&email=eq.${encodeURIComponent(email)}&feature_type=eq.tax_settlement&limit=1`;
    const res = await fetch(queryUrl, {
        method: 'GET',
        headers: {
            apikey: anonKey,
            Authorization: `Bearer ${token}`,
            Accept: 'application/json'
        }
    });
    if (!res.ok) return null;
    const rows = await res.json();
    const row = Array.isArray(rows) ? rows[0] : null;
    if (!row?.data) return null;
    const parsed = typeof row.data === 'string' ? JSON.parse(row.data) : row.data;
    return { updatedAt: row.updated_at, data: parsed?.current || parsed };
}

function buildPortfolioBriefingText(bundle, requestedSections = null, stockCategoryFilter = '', liveFxRate = 0) {
    const appData = bundle.appData || {};
    const assets = appData.assets || {};
    const activeSet = new Set(
        Array.isArray(requestedSections) && requestedSections.length > 0
            ? requestedSections.filter(s => ALL_BRIEFING_SECTIONS.includes(s))
            : ALL_BRIEFING_SECTIONS
    );
    if (activeSet.size === 0) ALL_BRIEFING_SECTIONS.forEach(s => activeSet.add(s));

    const nonLoanKeys = ['deposit', 'savings', 'investment', 'pension', 'realestate', 'car', 'misc'];
    const curGross = nonLoanKeys.reduce((sum, k) => sum + (assets[k] || []).reduce((s, a) => s + (Number(a?.amount) || 0), 0), 0);
    const curLoan = (assets.loan || []).reduce((s, a) => s + (Number(a?.amount) || 0), 0);
    const curNet = curGross - curLoan;
    const debtRatio = curGross > 0 ? (curLoan / curGross) * 100 : 0;

    const lines = [];
    lines.push(`# 자산 플래너 포트폴리오 브리핑 (동기화: ${fmtKstDateTime(bundle.updatedAt)})`);
    lines.push('');

    // 1. 핵심 요약
    if (activeSet.has('summary')) {
        const sal = Number(appData.monthlySalary) || 0;
        const fixedExp = (appData.monthlyExpenses || []).reduce((s, e) => s + (Number(e?.amount) || 0), 0);
        const activeInstallment = (appData.expenseEvents || []).reduce((s, e) => s + (Number(e?.amount) || 0), 0);
        const avail = sal - fixedExp - activeInstallment;
        const saveRate = sal > 0 ? (avail / sal) * 100 : 0;
        const totalMonthlyContrib = nonLoanKeys.reduce((sum, k) => sum + (assets[k] || []).reduce((s, a) => s + (Number(a?.monthlyContrib) || 0), 0), 0);
        const totalLoanRepay = (assets.loan || []).reduce((s, l) => s + (Number(l?.monthlyContrib) || 0), 0);
        const fxRate = Number(liveFxRate) || Number(appData.lastUsdKrw || appData.fxRate) || 0;

        lines.push('## 1. 핵심 요약');
        lines.push(`- 순자산: ${Math.round(curNet).toLocaleString()}만 (총자산 ${Math.round(curGross).toLocaleString()}만 / 총부채 ${Math.round(curLoan).toLocaleString()}만 / 부채비율 ${debtRatio.toFixed(1)}%)`);
        lines.push(`- 월 현금흐름: 월급 ${sal.toLocaleString()}만(${appData.salaryDay || 25}일) - 고정지출 ${fixedExp.toLocaleString()}만${activeInstallment > 0 ? ` - 할부 ${activeInstallment.toLocaleString()}만` : ''} = 가용 ${fmtMan(avail)} (저축률 ${saveRate.toFixed(1)}%)`);
        if (totalMonthlyContrib > 0 || totalLoanRepay > 0) {
            lines.push(`- 월 배분 합계: 계좌 납입 ${fmtMan(totalMonthlyContrib)}${totalLoanRepay > 0 ? ` / 대출 상환 ${fmtMan(totalLoanRepay)}` : ''}`);
        }
        lines.push(`- 주거래/잉여금 계좌: ${appData.mainCashFlowAccount || '-'} / ${appData.residualAccount || '-'}${fxRate > 0 ? ` | 적용 환율: ${Math.round(fxRate).toLocaleString()}원/USD` : ''}`);
        lines.push('');
    }

    // 2. 계좌 및 부채 상세
    if (activeSet.has('accounts')) {
        lines.push('## 2. 계좌 및 부채 상세');
        lines.push('| 섹터 | 계좌명 | 잔액(만) | 월납입(만) | 출처 | 연이율 | 수수료 | 비고/예수금/목적자금 |');
        lines.push('|---|---|---:|---:|---|---:|---:|---|');

        nonLoanKeys.forEach(secKey => {
            (assets[secKey] || []).forEach(acc => {
                if (!acc) return;
                const notes = [];
                const baseAmt = Number(acc.baseAmount) || 0;
                if (baseAmt > 0) {
                    notes.push(`예수금 ${fmtMan(baseAmt)}${acc.cashCategory ? `(${acc.cashCategory})` : ''}`);
                }
                const pTags = Array.isArray(acc.purposeTags) ? acc.purposeTags : [];
                if (pTags.length > 0) {
                    const allocTags = pTags.filter(t => t?.type !== 'incoming');
                    const incTags = pTags.filter(t => t?.type === 'incoming');
                    if (allocTags.length > 0) {
                        notes.push(`[용처] ${allocTags.map(t => `${t.label} ${fmtMan(t.amount)}`).join(', ')}`);
                    }
                    if (incTags.length > 0) {
                        const incSum = incTags.reduce((s, t) => s + (Number(t.amount) || 0), 0);
                        const projected = (Number(acc.amount) || 0) + incSum;
                        notes.push(`[유입예정] ${incTags.map(t => `${t.label} +${fmtMan(t.amount)}`).join(', ')} (예정총액 ${fmtMan(projected)})`);
                    }
                }
                if (acc.memo && String(acc.memo).trim()) {
                    notes.push(String(acc.memo).replace(/\n/g, ' ').trim());
                }
                lines.push(`| ${SECTOR_LABELS[secKey]} | ${acc.name || '-'} | ${fmtMan(acc.amount)} | ${fmtMan(acc.monthlyContrib)} | ${acc.monthlyContributionFrom || '월 고정수입'} | ${acc.rate ?? 0}% | ${acc.feeRate ?? 0}% | ${notes.join(' / ') || '-'} |`);
            });
        });

        const loans = assets.loan || [];
        if (loans.length > 0) {
            lines.push('');
            lines.push('### 대출 상세');
            lines.push('| 대출명 | 잔액(만) | 금리 | 월상환(만) | 상환방식 | 출금계좌 | 시작월 | 만기 | 메모 |');
            lines.push('|---|---:|---:|---:|---|---|---|---|---|');
            loans.forEach(l => {
                if (!l) return;
                lines.push(`| ${l.name || '-'} | ${fmtMan(l.amount)} | ${l.rate ?? 0}% | ${fmtMan(l.monthlyContrib)} | ${l.repaymentMethod || l.repaymentType || '-'} | ${l.repaymentAccount === 'salary' ? '월급' : (l.repaymentAccount || '-')} | ${l.loanStartDate || '-'} | ${l.maturityMonth || l.loanTerm || '-'}개월 | ${String(l.memo || '-').replace(/\n/g, ' ')} |`);
            });
        }
        lines.push('');
    }

    // 3. 통합 보유 종목 & 달러 환노출
    if (activeSet.has('stocks')) {
        const inheritedMap = new Map();
        Object.values(assets).forEach(list => {
            if (!Array.isArray(list)) return;
            list.forEach(acc => {
                (acc?.linkedItems || []).forEach(st => {
                    const t = String(st?.ticker || '').trim().toUpperCase();
                    const explicit = (st?.assetCategory && st.assetCategory !== 'auto') ? st.assetCategory
                        : (st?.category && st.category !== 'auto') ? st.category : null;
                    if (t && explicit && !inheritedMap.has(t)) inheritedMap.set(t, explicit);
                });
            });
        });

        const stockRows = [];
        let totalStockVal = 0;
        let usdExposedVal = 0;

        Object.entries(assets).forEach(([secKey, list]) => {
            if (!Array.isArray(list)) return;
            list.forEach(acc => {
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
                        category: classifyStockCategory(item, inheritedMap),
                        shares,
                        avgPrice,
                        curPrice,
                        valMan,
                        profitPct,
                        changePct,
                        accountName: acc.name || SECTOR_LABELS[secKey] || '계좌'
                    });
                });
            });
        });

        const filtered = stockCategoryFilter
            ? stockRows.filter(r => r.category.toLowerCase().includes(String(stockCategoryFilter).toLowerCase()))
            : stockRows;

        if (filtered.length > 0) {
            filtered.sort((a, b) => b.valMan - a.valMan);
            const fxExposurePct = totalStockVal > 0 ? (usdExposedVal / totalStockVal) * 100 : 0;
            // 자산군별 합계·비중 사전 집계 (AI 산수 오차 방지)
            const catTotals = new Map();
            filtered.forEach(r => {
                catTotals.set(r.category, (catTotals.get(r.category) || 0) + r.valMan);
            });
            const catSummary = Array.from(catTotals.entries())
                .sort((a, b) => b[1] - a[1])
                .map(([cat, val]) => `${cat} ${totalStockVal > 0 ? ((val / totalStockVal) * 100).toFixed(1) : '0.0'}%(${fmtMan(val)})`)
                .join(' | ');

            lines.push(`## 3. 통합 보유 종목 & 환노출${stockCategoryFilter ? ` (필터: ${stockCategoryFilter})` : ''}`);
            lines.push(`- 총 보유 종목: ${filtered.length}건 (전체 평가액 ${fmtMan(totalStockVal)}) | 달러 환노출 비중: 투자종목 중 약 ${fxExposurePct.toFixed(1)}%`);
            if (catSummary) lines.push(`- 자산군 비중: ${catSummary}`);
            lines.push('| 종목명(티커) | 분류 | 수량 | 평단가 | 현재가 | 평가액(만) | 수익률 | 당일 | 비중 | 계좌 |');
            lines.push('|---|---|---:|---:|---:|---:|---:|---:|---:|---|');
            filtered.forEach(r => {
                const weight = totalStockVal > 0 ? (r.valMan / totalStockVal) * 100 : 0;
                const profStr = `${r.profitPct >= 0 ? '+' : ''}${r.profitPct.toFixed(1)}%`;
                const dayStr = `${r.changePct >= 0 ? '+' : ''}${r.changePct.toFixed(1)}%`;
                lines.push(`| ${r.name} (${r.ticker}) | ${r.category} | ${r.shares} | ${Math.round(r.avgPrice).toLocaleString()} | ${Math.round(r.curPrice).toLocaleString()} | ${Math.round(r.valMan * 10) / 10} | ${profStr} | ${dayStr} | ${weight.toFixed(1)}% | ${r.accountName} |`);
            });
            lines.push('');
        }
    }

    // 4. 지출 · 기간지출(할부) · 일회성 이벤트 · 미래 페이즈
    if (activeSet.has('cashflow')) {
        const exps = appData.monthlyExpenses || [];
        const expEvents = appData.expenseEvents || [];
        const oneTime = appData.oneTimeEvents || [];
        const phases = appData.futurePhases || [];
        if (exps.length > 0 || expEvents.length > 0 || oneTime.length > 0 || phases.length > 0) {
            lines.push('## 4. 지출 · 예정 이벤트 · 미래 페이즈');
            if (exps.length > 0) {
                lines.push(`- 고정지출: ${exps.map(e => `${e.name} ${fmtMan(e.amount)}(${e.day || '-'}일)`).join(', ')}`);
            }
            if (expEvents.length > 0) {
                lines.push(`- 기간지출/할부: ${expEvents.map(e => `${e.name} 월 ${fmtMan(e.amount)} (${e.startMonth || '?'}~${e.endMonth || '?'})`).join(', ')}`);
            }
            if (oneTime.length > 0) {
                lines.push(`- 일회성 이벤트: ${oneTime.map(e => `${e.date || e.month || '?'} ${e.name} ${Number(e.amount) >= 0 ? '+' : ''}${fmtMan(e.amount)}`).join(', ')}`);
            }
            if (phases.length > 0) {
                lines.push(`- 미래 페이즈 (${phases.length}개): ${phases.map(p => `[${p.startDate || p.date || '?'} ${p.name || '구간 변경'}]${p.data?.monthlySalary ? ` 월급 ${fmtMan(p.data.monthlySalary)}` : ''}`).join(' / ')}`);
            }
            lines.push('');
        }
    }

    // 5. 8대 섹터 리밸런싱 현황
    if (activeSet.has('rebalance')) {
        const targets = appData.rebalancingTargets || {};
        const nonLoanTotal = nonLoanKeys.reduce((sum, k) => sum + (assets[k] || []).reduce((s, a) => s + Math.max(0, Number(a?.amount) || 0), 0), 0);
        if (nonLoanTotal > 0) {
            lines.push('## 5. 8대 섹터 리밸런싱 현황');
            lines.push('| 섹터 | 현재액(만) | 현재비중 | 목표비중 | 괴리 | 과부족(만) |');
            lines.push('|---|---:|---:|---:|---:|---:|');
            nonLoanKeys.forEach(k => {
                const cur = (assets[k] || []).reduce((s, a) => s + Math.max(0, Number(a?.amount) || 0), 0);
                const tgtPct = Number(targets[k]) || 0;
                if (cur <= 0 && tgtPct <= 0) return;
                const curPct = (cur / nonLoanTotal) * 100;
                const diffPct = curPct - tgtPct;
                const diffAmt = (nonLoanTotal * (tgtPct / 100)) - cur;
                lines.push(`| ${SECTOR_LABELS[k]} | ${Math.round(cur).toLocaleString()} | ${curPct.toFixed(1)}% | ${tgtPct.toFixed(1)}% | ${diffPct >= 0 ? '+' : ''}${diffPct.toFixed(1)}%p | ${diffAmt >= 0 ? '+' : ''}${Math.round(diffAmt).toLocaleString()} |`);
            });
            lines.push('');
        }
    }

    // 6. 자산 히스토리 추이 & MDD (장기 월말 + 메모/★핀 + 최근 6건 스마트 압축)
    if (activeSet.has('history')) {
        const sorted = (bundle.assetHistory || [])
            .filter(h => h && h.date && Number.isFinite(Number(h.netWorth)))
            .sort((a, b) => String(a.date).localeCompare(String(b.date)));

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

            const keepSet = new Set();
            const byMonth = new Map();
            sorted.forEach(h => {
                byMonth.set(String(h.date).slice(0, 7), h.date);
                if (h.pinned || (h.memo && String(h.memo).trim())) keepSet.add(h.date);
            });
            byMonth.forEach(d => keepSet.add(d));
            sorted.slice(-6).forEach(h => keepSet.add(h.date));
            const compressed = sorted.filter(h => keepSet.has(h.date));

            lines.push(`## 6. 자산 히스토리 추이 & MDD (전체 ${sorted.length}건 중 ${compressed.length}건 압축)`);
            lines.push(`- 역대 최고 순자산: ${Math.round(peak).toLocaleString()}만 (${peakDate}) | 현재 고점 대비: ${curFromPeak.toFixed(1)}%`);
            lines.push(`- 역대 최대 낙폭(MDD): ${maxDdPct.toFixed(1)}% (${maxDdDate}) | 최장 회복기간: ${maxRecoveryDays}일`);
            lines.push('- 주요 추이 (월말 · 메모/★핀 · 최근 압축):');
            compressed.forEach(h => {
                const note = h.memo ? ` (${h.pinned ? '★' : ''}${String(h.memo).replace(/\n/g, ' ').trim()})` : (h.pinned ? ' (★핀)' : '');
                lines.push(`  - ${h.date}: ${Math.round(Number(h.netWorth) || 0).toLocaleString()}만${note}`);
            });
            lines.push('');
        }
    }

    return lines.join('\n').trim();
}

function buildCompactTaxText(tax) {
    if (!tax?.data) return '저장된 연말정산 미리보기 데이터가 없습니다.';
    const td = tax.data;
    const n = (v) => Number(v) || 0;
    const lines = [`# 2026 연말정산 미리보기 저장값 (갱신: ${fmtKstDateTime(tax.updatedAt)})`];

    const salaryVal = n(td.salaryManwon ?? td.totalSalary);
    const basicBits = [];
    if (salaryVal > 0) basicBits.push(`총급여 ${fmtMan(salaryVal)}`);
    if (n(td.dependents) > 0) basicBits.push(`부양가족(본인포함) ${n(td.dependents)}명`);
    if (n(td.numChildren) > 0) basicBits.push(`자녀 ${n(td.numChildren)}명`);
    if (td.withholdingRatio) basicBits.push(`원천징수 ${td.withholdingRatio}%`);
    if (n(td.customPrepaidTax) > 0) basicBits.push(`기납부세액(직접입력) ${fmtMan(td.customPrepaidTax)}`);
    if (td.smeReductionType && td.smeReductionType !== 'none') basicBits.push(`중소기업 감면(${td.smeReductionType})`);
    if (basicBits.length > 0) lines.push(`- 기본: ${basicBits.join(' | ')}`);

    const cardBits = [];
    if (n(td.creditCard) > 0) cardBits.push(`신용카드 ${fmtMan(td.creditCard)}`);
    if (n(td.debitCard) > 0) cardBits.push(`체크카드 ${fmtMan(td.debitCard)}`);
    if (n(td.cashReceipt) > 0) cardBits.push(`현금영수증 ${fmtMan(td.cashReceipt)}`);
    const cultureSum = n(td.cultureCredit) + n(td.cultureDebit) + n(td.cultureCash) + n(td.cultureBooks) + n(td.gymGeneral) + n(td.gymPtLesson);
    if (cultureSum > 0) cardBits.push(`문화·체육 ${fmtMan(cultureSum)}`);
    if (n(td.market) > 0) cardBits.push(`전통시장 ${fmtMan(td.market)}`);
    if (n(td.transit) > 0) cardBits.push(`대중교통 ${fmtMan(td.transit)}`);
    if (cardBits.length > 0) lines.push(`- 카드·소비: ${cardBits.join(' | ')}`);

    const finBits = [];
    if (n(td.pensionSavings) > 0) finBits.push(`연금저축 ${fmtMan(td.pensionSavings)}`);
    if (n(td.irp) > 0) finBits.push(`IRP ${fmtMan(td.irp)}`);
    if (n(td.isaPensionTransfer) > 0) finBits.push(`ISA연금전환 ${fmtMan(td.isaPensionTransfer)}`);
    if (n(td.housingSavings) > 0) finBits.push(`주택청약 ${fmtMan(td.housingSavings)}`);
    if (n(td.rentExpenses) > 0) finBits.push(`월세 ${fmtMan(td.rentExpenses)}`);
    if (n(td.housingLeaseRepay) > 0) finBits.push(`전세대출상환 ${fmtMan(td.housingLeaseRepay)}`);
    if (n(td.mortgageInterest) > 0) finBits.push(`주담대이자 ${fmtMan(td.mortgageInterest)}`);
    if (n(td.youthFund) > 0) finBits.push(`청년형장기펀드 ${fmtMan(td.youthFund)}`);
    if (n(td.ventureInvestment) > 0) finBits.push(`벤처투자 ${fmtMan(td.ventureInvestment)}`);
    if (finBits.length > 0) lines.push(`- 연금·주거·금융: ${finBits.join(' | ')}`);

    const etcBits = [];
    const insSum = n(td.insuranceExpenses) + n(td.disabledInsuranceExpenses);
    if (insSum > 0) etcBits.push(`보장성보험 ${fmtMan(insSum)}`);
    const medSum = n(td.medicalGeneral) + n(td.medicalSenior) + n(td.medicalInfertility) + n(td.medicalPremature);
    if (medSum > 0) etcBits.push(`의료비 ${fmtMan(medSum)}`);
    if (n(td.educationExpenses) > 0) etcBits.push(`교육비 ${fmtMan(td.educationExpenses)}`);
    const donSum = n(td.politicalDonation) + n(td.hometownUnder10) + n(td.hometown10to20) + n(td.hometownSpecialOver20) + n(td.hometownGeneralOver20) + n(td.specialDonation) + n(td.employeeStockDonation) + n(td.nonReligiousDonation) + n(td.religiousDonation);
    if (donSum > 0) etcBits.push(`기부금 ${fmtMan(donSum)}`);
    if (etcBits.length > 0) lines.push(`- 보험·의료·교육·기부: ${etcBits.join(' | ')}`);

    if (lines.length === 1) {
        lines.push('- 저장된 연말정산 유효 입력 항목 없음');
    }
    return lines.join('\n');
}

function buildMemosText(bundle) {
    const raw = bundle.appData?.memo;
    const memos = Array.isArray(raw)
        ? raw
        : (typeof raw === 'string' && raw.trim() ? [{ title: '기본 메모', content: raw }] : []);
    if (memos.length === 0) return '저장된 메모가 없습니다.';
    return memos.map((m, idx) => `## ${idx + 1}. ${m.title || '제목 없음'}\n${String(m.content || '(내용 없음)').trim()}`).join('\n\n');
}

export async function onRequestOptions() {
    return new Response(null, {
        status: 204,
        headers: {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type, Authorization, Mcp-Session-Id, Accept'
        }
    });
}

export async function onRequestGet({ request }) {
    const origin = new URL(request.url).origin;
    return jsonResponse({
        name: SERVER_INFO.name,
        version: SERVER_INFO.version,
        mode: 'read-only',
        oauth_protected_resource: `${origin}/.well-known/oauth-protected-resource`
    }, 200, { 'Access-Control-Allow-Origin': '*' });
}

export async function onRequestPost({ request, env }) {
    const reqUrl = new URL(request.url);
    const origin = reqUrl.origin;
    const { url: supabaseUrl, anonKey } = getSupabaseConfig(env);

    const corsHeaders = {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization, Mcp-Session-Id, Accept'
    };

    const authHeader = request.headers.get('Authorization') || '';
    const bearerMatch = authHeader.match(/^Bearer\s+(.+)$/i);
    const accessToken = bearerMatch ? bearerMatch[1].trim() : '';

    if (!accessToken) {
        return jsonResponse(
            { error: 'unauthorized', message: 'OAuth Bearer token is required.' },
            401,
            {
                ...corsHeaders,
                'WWW-Authenticate': `Bearer resource_metadata="${origin}/.well-known/oauth-protected-resource"`
            }
        );
    }

    const email = await verifyUserAndGetEmail(accessToken, supabaseUrl, anonKey);
    if (!email) {
        return jsonResponse(
            { error: 'invalid_token', message: 'Access token is invalid or expired.' },
            401,
            {
                ...corsHeaders,
                'WWW-Authenticate': `Bearer error="invalid_token", resource_metadata="${origin}/.well-known/oauth-protected-resource"`
            }
        );
    }

    let body;
    try {
        body = await request.json();
    } catch {
        return jsonResponse({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }, 400, corsHeaders);
    }

    const { id = null, method, params = {} } = body || {};

    if (method === 'initialize') {
        return jsonResponse({
            jsonrpc: '2.0',
            id,
            result: {
                protocolVersion: params?.protocolVersion || '2025-03-26',
                capabilities: { tools: {} },
                serverInfo: SERVER_INFO
            }
        }, 200, corsHeaders);
    }

    if (method === 'notifications/initialized' || method === 'ping') {
        return jsonResponse({ jsonrpc: '2.0', id, result: {} }, 200, corsHeaders);
    }

    if (method === 'tools/list') {
        return jsonResponse({
            jsonrpc: '2.0',
            id,
            result: { tools: TOOLS }
        }, 200, corsHeaders);
    }

    if (method === 'tools/call') {
        const toolName = params?.name;
        const args = params?.arguments || {};

        try {
            let text = '';
            if (toolName === 'get_tax_preview') {
                const tax = await fetchTaxData(accessToken, email, env);
                text = buildCompactTaxText(tax);
            } else if (
                toolName === 'get_portfolio_briefing' ||
                toolName === 'get_portfolio_summary' ||
                toolName === 'get_stock_holdings' ||
                toolName === 'get_asset_history' ||
                toolName === 'get_memos'
            ) {
                const needsFx = toolName === 'get_portfolio_briefing' || toolName === 'get_portfolio_summary';
                const [bundle, liveFx] = await Promise.all([
                    fetchUserBundle(accessToken, email, env),
                    needsFx ? fetchLiveUsdKrw(env) : Promise.resolve(0)
                ]);
                if (bundle.errorText) {
                    text = bundle.errorText;
                } else if (toolName === 'get_portfolio_briefing') {
                    text = buildPortfolioBriefingText(bundle, args?.sections, args?.stock_category || '', liveFx);
                } else if (toolName === 'get_portfolio_summary') {
                    // 구버전 툴명 하위 호환
                    text = buildPortfolioBriefingText(bundle, ['summary', 'accounts', 'cashflow', 'rebalance'], '', liveFx);
                } else if (toolName === 'get_stock_holdings') {
                    // 구버전 툴명 하위 호환
                    text = buildPortfolioBriefingText(bundle, ['stocks'], args?.category || '');
                } else if (toolName === 'get_asset_history') {
                    // 구버전 툴명 하위 호환
                    text = buildPortfolioBriefingText(bundle, ['history']);
                } else {
                    text = buildMemosText(bundle);
                }
            } else {
                return jsonResponse({
                    jsonrpc: '2.0',
                    id,
                    error: { code: -32601, message: `Unknown tool: ${toolName}` }
                }, 400, corsHeaders);
            }

            return jsonResponse({
                jsonrpc: '2.0',
                id,
                result: {
                    content: [{ type: 'text', text }],
                    isError: false
                }
            }, 200, corsHeaders);
        } catch (err) {
            return jsonResponse({
                jsonrpc: '2.0',
                id,
                result: {
                    content: [{ type: 'text', text: `데이터 조회 중 오류가 발생했습니다: ${err?.message || 'unknown error'}` }],
                    isError: true
                }
            }, 200, corsHeaders);
        }
    }

    return jsonResponse({
        jsonrpc: '2.0',
        id,
        error: { code: -32601, message: `Method not found: ${method}` }
    }, 404, corsHeaders);
}
