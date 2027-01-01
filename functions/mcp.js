import {
    getSupabaseConfig,
    decryptNormalModeData,
    jsonResponse
} from './_lib/mcpAuth.js';

const SERVER_INFO = {
    name: 'asset-planner-mcp',
    version: '1.0.0'
};

const SECTOR_LABELS = {
    deposit: '입출금통장',
    savings: '저축',
    investment: '투자',
    pension: '연금',
    realestate: '부동산',
    car: '자동차',
    misc: '기타',
    loan: '대출(부채)'
};

const TOOLS = [
    {
        name: 'get_portfolio_summary',
        description: '사용자의 현재 순자산, 총자산, 총부채, 월 고정수입/지출, 섹터별 비중 및 계좌별 잔액·꼬리표 요약을 읽기 전용으로 조회합니다.',
        inputSchema: {
            type: 'object',
            properties: {},
            additionalProperties: false
        }
    },
    {
        name: 'get_stock_holdings',
        description: '사용자의 계좌별 보유 주식·ETF 종목(수량, 평단가, 현재가, 평가액, 수익률, 비중, 자산군 카테고리)을 읽기 전용으로 조회합니다.',
        inputSchema: {
            type: 'object',
            properties: {
                category: {
                    type: 'string',
                    description: '특정 자산군만 필터링할 때 입력 (예: 지수, 개별주, 채권, 금, 코인, 현금). 생략 시 전체 조회.'
                }
            },
            additionalProperties: false
        }
    },
    {
        name: 'get_asset_history',
        description: '사용자의 과거 순자산 히스토리 스냅샷 추이, 역대 최고 순자산, 최근 기간 대비 증감액을 읽기 전용으로 조회합니다.',
        inputSchema: {
            type: 'object',
            properties: {
                limit: {
                    type: 'number',
                    description: '최근 조회할 기록 개수 (기본 30, 최대 120)'
                }
            },
            additionalProperties: false
        }
    },
    {
        name: 'get_tax_preview',
        description: '사용자가 연말정산 미리보기에 저장해 둔 공제 입력값 및 급여 정보를 읽기 전용으로 조회합니다.',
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

function classifyStockCategory(item, inheritedMap) {
    if (item?.assetCategory && item.assetCategory !== 'auto') return item.assetCategory;
    if (item?.category && item.category !== 'auto') return item.category;
    const ticker = String(item?.ticker || '').trim().toUpperCase();
    if (ticker && inheritedMap.has(ticker)) return inheritedMap.get(ticker);

    const name = String(item?.name || '').toUpperCase();
    if (/금현물|골드|GOLD|GLD|IAU|411060|319640|132030/.test(name) || /^(GLD|IAU|411060|319640|132030)$/.test(ticker)) return '금';
    if (/비트코인|이더리움|솔라나|리플|코인|BTC|ETH|SOL|XRP|IBIT|FBTC/.test(name) || /^(BTC|ETH|SOL|XRP|IBIT|FBTC)$/.test(ticker)) return '코인';
    if (/CD금리|KOFR|파킹|단기채|머니마켓|MMF|SGOV|BIL|SHV|357870|423160|459580/.test(name) || /^(SGOV|BIL|SHV|357870|423160|459580)$/.test(ticker)) return '현금';
    if (/국채|채권|미국채|회사채|TLT|IEF|BND|AGG|305080|453850|385560/.test(name) || /^(TLT|IEF|BND|AGG|305080|453850|385560)$/.test(ticker)) return '채권';
    if (/S&P|나스닥|NASDAQ|코스피|KOSPI|KOSDAQ|다우|DOW|배당다우|SCHD|QQQ|SPY|VOO|VTI|IVV|QLD|TQQQ|SOXX|반도체TOP|테크TOP|미국빅테크|KODEX|TIGER|ACE|RISE|SOL|PLUS|KIWOOM|HANARO|TIMEFOLIO/.test(name) || /^(SPY|VOO|IVV|QQQ|QQQM|VTI|SCHD|QLD|TQQQ|SOXX|379810|360750|379800|133690|360200|458730|446720|069500)$/.test(ticker)) {
        return '지수';
    }
    return '개별주';
}

function fmtMan(v) {
    return `${Math.round(Number(v) || 0).toLocaleString()}만`;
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

function buildPortfolioSummaryText(bundle) {
    const appData = bundle.appData || {};
    const assets = appData.assets || {};
    let totalGross = 0;
    let totalLoan = 0;
    const sectorLines = [];

    Object.entries(SECTOR_LABELS).forEach(([sk, label]) => {
        const list = Array.isArray(assets[sk]) ? assets[sk] : [];
        if (list.length === 0) return;
        const sum = list.reduce((acc, a) => acc + (Number(a?.amount) || 0), 0);
        if (sk === 'loan') totalLoan += sum;
        else totalGross += sum;

        const accDetails = list.map(a => {
            const tags = Array.isArray(a.purposeTags) && a.purposeTags.length > 0
                ? ` [꼬리표: ${a.purposeTags.map(t => `${t.label} ${fmtMan(t.amount)}`).join(', ')}]`
                : '';
            const rateStr = Number(a.rate) ? ` (연 ${a.rate}%)` : '';
            return `  - ${a.name}: ${fmtMan(a.amount)}${rateStr}${tags}`;
        }).join('\n');

        sectorLines.push(`### ${label} (${fmtMan(sum)})\n${accDetails}`);
    });

    const netWorth = totalGross - totalLoan;
    const monthlySalary = Number(appData.monthlySalary) || 0;
    const monthlyExpenses = Array.isArray(appData.monthlyExpenses) ? appData.monthlyExpenses : [];
    const totalMonthlyExp = monthlyExpenses.reduce((s, e) => s + (Number(e?.amount) || 0), 0);
    const monthlySurplus = monthlySalary - totalMonthlyExp;
    const savingsRate = monthlySalary > 0 ? ((monthlySurplus / monthlySalary) * 100).toFixed(1) : '0.0';

    return [
        `# 내 자산 포트폴리오 요약 (동기화: ${bundle.updatedAt || '알 수 없음'})`,
        `- **순자산**: ${fmtMan(netWorth)}`,
        `- **총자산**: ${fmtMan(totalGross)} / **총부채**: ${fmtMan(totalLoan)} (부채비율 ${totalGross > 0 ? ((totalLoan / totalGross) * 100).toFixed(1) : '0.0'}%)`,
        `- **월 고정수입**: ${fmtMan(monthlySalary)} / **월 고정지출**: ${fmtMan(totalMonthlyExp)} / **월 저축여력**: ${fmtMan(monthlySurplus)} (저축률 ${savingsRate}%)`,
        '',
        ...sectorLines
    ].join('\n');
}

function buildStockHoldingsText(bundle, filterCategory) {
    const assets = bundle.appData?.assets || {};
    const inheritedMap = new Map();

    // Cross-account explicit category inheritance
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

    const rows = [];
    let totalStockManwon = 0;

    Object.values(assets).forEach(list => {
        if (!Array.isArray(list)) return;
        list.forEach(acc => {
            const items = Array.isArray(acc?.linkedItems) ? acc.linkedItems : [];
            items.forEach(st => {
                const shares = Number(st?.shares) || 0;
                const avg = Number(st?.avgPrice) || 0;
                const cur = Number(st?.currentPrice) || avg;
                if (shares <= 0) return;
                const valMan = (shares * cur) / 10000;
                const costMan = (shares * avg) / 10000;
                const profitPct = costMan > 0 ? ((valMan - costMan) / costMan) * 100 : 0;
                const cat = classifyStockCategory(st, inheritedMap);
                totalStockManwon += valMan;
                rows.push({
                    name: st.name || st.ticker || '미상',
                    ticker: st.ticker || '-',
                    category: cat,
                    shares,
                    avg: Math.round(avg),
                    cur: Math.round(cur),
                    valMan,
                    profitPct,
                    account: acc.name || '계좌'
                });
            });
        });
    });

    const filtered = filterCategory
        ? rows.filter(r => r.category.toLowerCase().includes(String(filterCategory).toLowerCase()))
        : rows;

    if (filtered.length === 0) {
        return filterCategory ? `'${filterCategory}' 카테고리에 해당하는 보유 종목이 없습니다.` : '연동된 보유 종목이 없습니다.';
    }

    filtered.sort((a, b) => b.valMan - a.valMan);
    const lines = [
        `# 보유 종목 현황 (전체 평가액 ${fmtMan(totalStockManwon)}${filterCategory ? `, 필터: ${filterCategory}` : ''})`,
        `| 종목명 (티커) | 자산군 | 수량 | 평단가 | 현재가 | 평가액 | 수익률 | 비중 | 계좌 |`,
        `|---|---|---:|---:|---:|---:|---:|---:|---|`,
        ...filtered.map(r => {
            const weight = totalStockManwon > 0 ? ((r.valMan / totalStockManwon) * 100).toFixed(1) : '0.0';
            return `| ${r.name} (${r.ticker}) | ${r.category} | ${r.shares} | ${r.avg.toLocaleString()} | ${r.cur.toLocaleString()} | ${r.valMan.toFixed(1)}만 | ${r.profitPct >= 0 ? '+' : ''}${r.profitPct.toFixed(1)}% | ${weight}% | ${r.account} |`;
        })
    ];
    return lines.join('\n');
}

function buildAssetHistoryText(bundle, limit = 30) {
    const history = (bundle.assetHistory || [])
        .filter(h => h && h.date)
        .sort((a, b) => String(a.date).localeCompare(String(b.date)));

    if (history.length === 0) return '저장된 자산 히스토리가 없습니다.';

    const safeLimit = Math.max(5, Math.min(120, Number(limit) || 30));
    const recent = history.slice(-safeLimit);
    const latest = recent[recent.length - 1];
    const first = recent[0];
    const ath = history.reduce((max, h) => ((Number(h.netWorth) || 0) > (Number(max.netWorth) || 0) ? h : max), history[0]);
    const diff = (Number(latest.netWorth) || 0) - (Number(first.netWorth) || 0);

    return [
        `# 자산 히스토리 (총 ${history.length}건 중 최근 ${recent.length}건)`,
        `- **최근 기록 (${latest.date})**: 순자산 ${fmtMan(latest.netWorth)} / 총자산 ${fmtMan(latest.grossWorth)}`,
        `- **조회 구간 변동 (${first.date} → ${latest.date})**: ${diff >= 0 ? '+' : ''}${fmtMan(diff)}`,
        `- **역대 최고 순자산**: ${fmtMan(ath.netWorth)} (${ath.date})`,
        '',
        '| 날짜 | 순자산 | 총자산 |',
        '|---|---:|---:|',
        ...recent.map(h => `| ${h.date} | ${fmtMan(h.netWorth)} | ${fmtMan(h.grossWorth)} |`)
    ].join('\n');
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

    const corsHeaders = { 'Access-Control-Allow-Origin': '*' };
    const wwwAuth = `Bearer resource_metadata="${origin}/.well-known/oauth-protected-resource", scope="read:portfolio"`;

    // 1. Verify Bearer JWT
    const authHeader = request.headers.get('Authorization') || '';
    if (!authHeader.startsWith('Bearer ')) {
        return jsonResponse({ error: 'unauthorized', message: 'OAuth Bearer token is required' }, 401, {
            ...corsHeaders,
            'WWW-Authenticate': wwwAuth
        });
    }

    const token = authHeader.slice(7).trim();
    const email = await verifyUserAndGetEmail(token, supabaseUrl, anonKey);
    if (!email) {
        return jsonResponse({ error: 'invalid_token', message: 'Token expired or invalid' }, 401, {
            ...corsHeaders,
            'WWW-Authenticate': wwwAuth
        });
    }

    // 2. Parse JSON-RPC 2.0 request
    let rpc;
    try {
        rpc = await request.json();
    } catch {
        return jsonResponse({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }, 400, corsHeaders);
    }

    const { id = null, method, params = {} } = rpc || {};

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
        if (id === null) return new Response(null, { status: 202, headers: corsHeaders });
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
        const toolName = String(params?.name || '');
        const toolArgs = params?.arguments || {};

        try {
            if (toolName === 'get_tax_preview') {
                const tax = await fetchTaxData(token, email, env);
                const text = tax?.data
                    ? `# 연말정산 저장값 (갱신: ${tax.updatedAt || '-'})\n\`\`\`json\n${JSON.stringify(tax.data, null, 2)}\n\`\`\``
                    : '클라우드에 저장된 연말정산 데이터가 없습니다.';
                return jsonResponse({
                    jsonrpc: '2.0',
                    id,
                    result: { content: [{ type: 'text', text }] }
                }, 200, corsHeaders);
            }

            const bundle = await fetchUserBundle(token, email, env);
            if (bundle.errorText) {
                return jsonResponse({
                    jsonrpc: '2.0',
                    id,
                    result: { content: [{ type: 'text', text: bundle.errorText }], isError: true }
                }, 200, corsHeaders);
            }

            let text = '';
            if (toolName === 'get_portfolio_summary') {
                text = buildPortfolioSummaryText(bundle);
            } else if (toolName === 'get_stock_holdings') {
                text = buildStockHoldingsText(bundle, toolArgs.category);
            } else if (toolName === 'get_asset_history') {
                text = buildAssetHistoryText(bundle, toolArgs.limit);
            } else if (toolName === 'get_memos') {
                text = buildMemosText(bundle);
            } else {
                return jsonResponse({
                    jsonrpc: '2.0',
                    id,
                    error: { code: -32601, message: `Unknown tool: ${toolName}` }
                }, 200, corsHeaders);
            }

            return jsonResponse({
                jsonrpc: '2.0',
                id,
                result: { content: [{ type: 'text', text }] }
            }, 200, corsHeaders);
        } catch (err) {
            console.error('[MCP] tool call error:', err);
            return jsonResponse({
                jsonrpc: '2.0',
                id,
                result: { content: [{ type: 'text', text: '데이터 조회 중 일시적인 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.' }], isError: true }
            }, 200, corsHeaders);
        }
    }

    return jsonResponse({
        jsonrpc: '2.0',
        id,
        error: { code: -32601, message: `Method not found: ${method}` }
    }, 200, corsHeaders);
}
