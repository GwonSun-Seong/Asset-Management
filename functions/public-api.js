// Cloudflare Pages Function: Secure Public Data Proxy (data.go.kr)
// Strictly read-only, Origin-locked, 3-endpoint allowlist, Edge-cached (6h ~ 24h)

const ALLOWED_REGIONS = new Set([
    '서울', '경기', '인천', '부산', '대구', '광주', '대전', '울산', '세종',
    '강원', '충북', '충남', '전북', '전남', '경북', '경남', '제주'
]);

function isAllowedOrigin(origin, requestUrl, env) {
    if (!origin) return true;
    try {
        const u = new URL(origin);
        const isLocalReq = requestUrl.hostname === 'localhost' || requestUrl.hostname === '127.0.0.1';
        if (u.hostname === 'localhost' || u.hostname === '127.0.0.1') {
            return isLocalReq;
        }
        if (origin === requestUrl.origin) return true;
        const extra = String(env?.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
        return extra.includes(origin);
    } catch {
        return false;
    }
}

function encodeServiceKey(rawKey) {
    const k = String(rawKey || '').trim();
    if (!k) return '';
    // If already percent-encoded (Encoding key), avoid double-encoding
    return k.includes('%') ? k : encodeURIComponent(k);
}

function jsonRes(body, status = 200, extraHeaders = {}) {
    return new Response(JSON.stringify(body), {
        status,
        headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'X-Content-Type-Options': 'nosniff',
            ...extraHeaders
        }
    });
}

async function handleHolidays(params, encodedKey) {
    const year = String(params.get('year') || new Date().getFullYear());
    const month = String(params.get('month') || (new Date().getMonth() + 1)).padStart(2, '0');
    if (!/^\d{4}$/.test(year) || !/^(0[1-9]|1[0-2])$/.test(month)) {
        return { status: 400, data: { error: 'Invalid year or month' } };
    }

    const url = `https://apis.data.go.kr/B090041/openapi/service/SpcdeInfoService/getRestDeInfo?serviceKey=${encodedKey}&solYear=${year}&solMonth=${month}&_type=json&numOfRows=50`;
    const res = await fetch(url);
    if (!res.ok) return { status: 502, data: { error: `Upstream error (${res.status})` } };

    const raw = await res.json();
    const itemNode = raw?.response?.body?.items?.item;
    const rawItems = Array.isArray(itemNode) ? itemNode : (itemNode ? [itemNode] : []);

    const holidays = rawItems
        .filter(it => it && String(it.isHoliday || 'Y') === 'Y' && it.locdate)
        .map(it => {
            const s = String(it.locdate);
            return {
                date: `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`,
                name: String(it.dateName || '공휴일')
            };
        });

    return { status: 200, ttl: 86400, data: { year: Number(year), month: Number(month), holidays } };
}

function normalizeDateStr(val) {
    const s = String(val || '').trim();
    if (/^\d{8}$/.test(s)) return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
    return s;
}

function extractSubRegion(address) {
    const cleaned = String(address || '').replace(/^\s*[\(\[]\d{5}[\)\]]\s*/, '').trim();
    const parts = cleaned.split(/\s+/).filter(Boolean);
    if (parts.length < 2) return '';
    if (/세종/.test(parts[0])) return '세종시';
    return parts[1] || '';
}

async function handleCheongyak(params, encodedKey) {
    const region = String(params.get('region') || '').trim();
    if (region && !ALLOWED_REGIONS.has(region)) {
        return { status: 400, data: { error: 'Invalid region parameter' } };
    }

    const page = Math.max(1, Math.min(5, Number(params.get('page')) || 1));
    const perPage = Math.max(20, Math.min(100, Number(params.get('perPage')) || 100));

    // 최근 90일 이후 모집공고만 조회 (과거 2020년 공고가 먼저 반환되는 odcloud 기본 정렬 문제 해결)
    const since = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
    const sinceStr = `${since.getFullYear()}-${String(since.getMonth() + 1).padStart(2, '0')}-${String(since.getDate()).padStart(2, '0')}`;

    let url = `https://api.odcloud.kr/api/ApplyhomeInfoDetailSvc/v1/getAPTLttotPblancDetail?serviceKey=${encodedKey}&page=${page}&perPage=${perPage}&${encodeURIComponent('cond[RCRIT_PBLANC_DE::GTE]')}=${encodeURIComponent(sinceStr)}`;
    if (region) {
        url += `&${encodeURIComponent('cond[SUBSCRPT_AREA_CODE_NM::EQ]')}=${encodeURIComponent(region)}`;
    }

    const res = await fetch(url);
    if (!res.ok) return { status: 502, data: { error: `Upstream error (${res.status})` } };

    const raw = await res.json();
    const rows = Array.isArray(raw?.data) ? raw.data : [];

    const items = rows.map(r => {
        const address = r.HSSPLY_ADRES || '';
        const rawMoveIn = String(r.MVN_PREARNGE_YM || '').replace(/\D/g, '');
        const moveInYm = rawMoveIn.length === 6 ? `${rawMoveIn.slice(0, 4)}.${rawMoveIn.slice(4, 6)}` : (r.MVN_PREARNGE_YM || '');
        const rawHomepage = String(r.HMPG_ADRES || '').trim();
        const homepageUrl = rawHomepage
            ? (/^https?:\/\//i.test(rawHomepage) ? rawHomepage : `https://${rawHomepage}`)
            : '';

        return {
            id: `${r.HOUSE_MANAGE_NO || ''}-${r.PBLANC_NO || ''}`,
            name: r.HOUSE_NM || '단지명 미상',
            region: r.SUBSCRPT_AREA_CODE_NM || '',
            subRegion: extractSubRegion(address),
            address,
            supplyCount: Number(r.TOT_SUPLY_HSHLDCO) || 0,
            houseDetailType: r.HOUSE_DTL_SECD_NM || '',
            rentType: r.RENT_SECD_NM || '',
            priceCap: String(r.PARCPRC_ULS_AT || '').toUpperCase() === 'Y',
            announceDate: normalizeDateStr(r.RCRIT_PBLANC_DE),
            specialStart: normalizeDateStr(r.SPSPLY_RCEPT_BGNDE),
            specialEnd: normalizeDateStr(r.SPSPLY_RCEPT_ENDDE),
            rank1Date: normalizeDateStr(r.GNRL_RNK1_CRSPAREA_RCPTDE),
            rank2Date: normalizeDateStr(r.GNRL_RNK2_CRSPAREA_RCPTDE),
            applyStart: normalizeDateStr(r.RCEPT_BGNDE || r.GNRL_RNK1_CRSPAREA_RCPTDE),
            applyEnd: normalizeDateStr(r.RCEPT_ENDDE || r.GNRL_RNK1_ETC_AREA_RCPTDE),
            winnerDate: normalizeDateStr(r.PRZWNER_PRESNATN_DE),
            contractStart: normalizeDateStr(r.CNTRCT_CNCLS_BGNDE),
            contractEnd: normalizeDateStr(r.CNTRCT_CNCLS_ENDDE),
            moveInYm,
            builder: r.CNSTRCT_ENTRPS_NM || r.BSNS_MBY_NM || '',
            tel: r.MDHS_TELNO || '',
            homepageUrl,
            detailUrl: r.PBLANC_URL || 'https://www.applyhome.co.kr/'
        };
    });

    items.sort((a, b) => String(b.applyStart || b.announceDate).localeCompare(String(a.applyStart || a.announceDate)));

    return {
        status: 200,
        ttl: 21600, // 6 hours
        data: {
            totalCount: Number(raw?.matchCount ?? raw?.totalCount ?? items.length),
            region: region || '전체',
            since: sinceStr,
            items
        }
    };
}

async function handleGold(encodedKey) {
    // 금융위원회 일반상품시세정보 공식 경로(/service/ 포함 우선 시도 + 버전 폴백)
    const endpoints = [
        `https://apis.data.go.kr/1160100/service/GetGeneralProductInfoService/getGoldPriceInfo?serviceKey=${encodedKey}&resultType=json&numOfRows=10&pageNo=1`,
        `https://apis.data.go.kr/1160100/service/GetGeneralProductInfoService2/getGoldPriceInfo?serviceKey=${encodedKey}&resultType=json&numOfRows=10&pageNo=1`,
        `https://apis.data.go.kr/1160100/service/GetGeneralProductInfoService_V3/getGoldPriceInfo?serviceKey=${encodedKey}&resultType=json&numOfRows=10&pageNo=1`,
        `https://apis.data.go.kr/1160100/GetGeneralProductInfoService_V3/getGoldPriceInfo?serviceKey=${encodedKey}&resultType=json&numOfRows=10&pageNo=1`,
        `https://apis.data.go.kr/1160100/GetGeneralProductInfoService/getGoldPriceInfo?serviceKey=${encodedKey}&resultType=json&numOfRows=10&pageNo=1`
    ];

    let raw = null;
    for (const url of endpoints) {
        try {
            const res = await fetch(url);
            if (!res.ok) continue;
            const json = await res.json();
            const items = json?.response?.body?.items?.item;
            if (items) {
                raw = json;
                break;
            }
        } catch {
            // Try next version endpoint
        }
    }

    if (!raw) {
        return { status: 502, data: { error: 'KRX 금시세 조회에 실패했습니다.' } };
    }

    const itemNode = raw?.response?.body?.items?.item;
    const rawItems = Array.isArray(itemNode) ? itemNode : (itemNode ? [itemNode] : []);

    // Prefer standard 1kg gold (금 99.99_1Kg) or first valid row
    const picked = rawItems.find(it => /1Kg/i.test(String(it.itmsNm || ''))) || rawItems[0];
    if (!picked) {
        return { status: 200, ttl: 21600, data: { gold: null } };
    }

    const pricePerGram = Number(picked.clpr) || 0;
    const diff = Number(picked.vs) || 0;
    const changePct = Number(picked.fltRt) || 0;
    const basDt = String(picked.basDt || '');
    const formattedDate = basDt.length === 8 ? `${basDt.slice(0, 4)}-${basDt.slice(4, 6)}-${basDt.slice(6, 8)}` : basDt;

    return {
        status: 200,
        ttl: 21600, // 6 hours
        data: {
            gold: {
                name: picked.itmsNm || 'KRX 금 99.99%',
                baseDate: formattedDate,
                pricePerGram,
                pricePerDon: Math.round(pricePerGram * 3.75),
                diff,
                changePct,
                high: Number(picked.hipr) || pricePerGram,
                low: Number(picked.lopr) || pricePerGram
            }
        }
    };
}

export async function onRequestGet(context) {
    const { request, env } = context;
    const reqUrl = new URL(request.url);
    const origin = request.headers.get('origin') || '';

    if (!isAllowedOrigin(origin, reqUrl, env)) {
        return jsonRes({ error: 'Origin not allowed' }, 403);
    }

    const corsHeaders = origin ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' } : {};
    const type = String(reqUrl.searchParams.get('type') || '').trim();

    if (!['holidays', 'cheongyak', 'gold'].includes(type)) {
        return jsonRes({ error: 'Unsupported public API type' }, 400, corsHeaders);
    }

    const encodedKey = encodeServiceKey(env?.DATA_GO_KR_API_KEY);
    if (!encodedKey) {
        return jsonRes({ error: 'not_configured', message: 'DATA_GO_KR_API_KEY 환경변수가 설정되지 않았습니다.' }, 503, corsHeaders);
    }

    // Cloudflare Edge Cache lookup
    const cache = typeof caches !== 'undefined' ? caches.default : null;
    const cacheKey = new Request(reqUrl.toString(), { method: 'GET' });
    if (cache) {
        const cached = await cache.match(cacheKey);
        if (cached) {
            const headers = new Headers(cached.headers);
            Object.entries(corsHeaders).forEach(([k, v]) => headers.set(k, v));
            headers.set('X-Cache', 'HIT');
            return new Response(cached.body, { status: cached.status, headers });
        }
    }

    try {
        let result;
        if (type === 'holidays') result = await handleHolidays(reqUrl.searchParams, encodedKey);
        else if (type === 'cheongyak') result = await handleCheongyak(reqUrl.searchParams, encodedKey);
        else result = await handleGold(encodedKey);

        const ttl = result.ttl || 0;
        const response = jsonRes(result.data, result.status, {
            ...corsHeaders,
            'Cache-Control': ttl > 0 ? `public, max-age=${ttl}` : 'no-store',
            'X-Cache': 'MISS'
        });

        if (cache && result.status === 200 && ttl > 0) {
            context.waitUntil(cache.put(cacheKey, response.clone()));
        }
        return response;
    } catch (err) {
        console.error('[public-api] error:', err);
        return jsonRes({ error: 'Public API fetch failed' }, 502, corsHeaders);
    }
}
