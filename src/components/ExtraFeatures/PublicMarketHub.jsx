import React, { useState, useEffect, useMemo } from 'react';

const REGIONS = ['전체', '서울', '경기', '인천', '부산', '대구', '대전', '광주', '세종', '충남', '경남'];

function getApplyStatus(startStr, endStr) {
    if (!startStr && !endStr) return { label: '공고', cls: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300' };
    const today = new Date().toISOString().slice(0, 10);
    if (startStr && endStr && today >= startStr && today <= endStr) {
        return { label: '접수중', cls: 'bg-emerald-500 text-white' };
    }
    if (startStr && today < startStr) {
        return { label: '접수예정', cls: 'bg-indigo-600 text-white' };
    }
    return { label: '마감', cls: 'bg-slate-200 text-slate-500 dark:bg-slate-800 dark:text-slate-400' };
}

export default function PublicMarketHub() {
    const [region, setRegion] = useState('전체');
    const [searchText, setSearchText] = useState('');
    const [cheongyakList, setCheongyakList] = useState([]);
    const [cheongyakLoading, setCheongyakLoading] = useState(true);
    const [cheongyakError, setCheongyakError] = useState('');

    // 한국부동산원 청약홈 아파트 분양정보 조회
    useEffect(() => {
        let cancelled = false;
        setCheongyakLoading(true);
        setCheongyakError('');
        const q = region === '전체' ? '' : `&region=${encodeURIComponent(region)}`;
        fetch(`/public-api?type=cheongyak&perPage=30${q}`)
            .then(async res => {
                const json = await res.json().catch(() => ({}));
                if (!res.ok) throw new Error(json.message || json.error || `HTTP ${res.status}`);
                return json;
            })
            .then(data => {
                if (!cancelled) setCheongyakList(Array.isArray(data?.items) ? data.items : []);
            })
            .catch(err => {
                if (!cancelled) setCheongyakError(err.message);
            })
            .finally(() => {
                if (!cancelled) setCheongyakLoading(false);
            });
        return () => { cancelled = true; };
    }, [region]);

    const filteredCheongyak = useMemo(() => {
        const q = searchText.trim().toLowerCase();
        if (!q) return cheongyakList;
        return cheongyakList.filter(it =>
            String(it.name || '').toLowerCase().includes(q) ||
            String(it.address || '').toLowerCase().includes(q) ||
            String(it.region || '').toLowerCase().includes(q)
        );
    }, [cheongyakList, searchText]);

    return (
        <div className="bg-white dark:bg-slate-850 rounded-3xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xl">🏢</span>
                        <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white tracking-tight">
                            청약홈 APT 분양 공고
                        </h2>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800/60">
                            한국부동산원 공공데이터
                        </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        최근 아파트 입주자모집공고 일정과 공급 규모를 지역별로 바로 확인합니다.
                    </p>
                </div>
                <input
                    type="text"
                    placeholder="단지명·주소 검색..."
                    value={searchText}
                    onChange={(e) => setSearchText(e.target.value)}
                    className="w-full sm:w-56 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
            </div>

            {/* 지역 필터 칩 */}
            <div className="flex items-center gap-1.5 flex-wrap">
                {REGIONS.map(r => (
                    <button
                        key={r}
                        type="button"
                        onClick={() => setRegion(r)}
                        className={`px-2.5 py-1 rounded-xl text-[11px] font-bold transition-all cursor-pointer ${
                            region === r
                                ? 'bg-indigo-600 text-white shadow-xs'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                        }`}
                    >
                        {r}
                    </button>
                ))}
            </div>

            {cheongyakLoading ? (
                <div className="py-12 text-center text-xs font-bold text-slate-400">청약홈 최신 분양 공고를 불러오는 중...</div>
            ) : cheongyakError ? (
                <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-xs font-bold text-amber-800 dark:text-amber-300">
                    ⚠️ {cheongyakError}
                    <p className="text-[11px] font-medium text-amber-700/80 dark:text-amber-400/80 mt-1">
                        로컬 테스트 시 프로젝트 루트 <code>.env.local</code>에 <code>DATA_GO_KR_API_KEY=인증키</code>를 넣고 개발 서버를 재시작해 주세요.
                    </p>
                </div>
            ) : filteredCheongyak.length === 0 ? (
                <div className="py-10 text-center text-xs font-bold text-slate-400">조건에 맞는 분양 공고가 없습니다.</div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                    {filteredCheongyak.slice(0, 18).map(item => {
                        const st = getApplyStatus(item.applyStart, item.applyEnd);
                        return (
                            <a
                                key={item.id}
                                href={item.detailUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="p-4 rounded-2xl bg-slate-50/70 dark:bg-slate-900/50 border border-slate-200/80 dark:border-slate-800 hover:border-indigo-400 dark:hover:border-indigo-600 transition-all flex flex-col justify-between gap-2.5 group"
                            >
                                <div className="space-y-1.5">
                                    <div className="flex items-center justify-between gap-2">
                                        <div className="flex items-center gap-1.5">
                                            <span className={`px-2 py-0.5 rounded-md text-[10px] font-black ${st.cls}`}>{st.label}</span>
                                            <span className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[10px] font-bold text-slate-600 dark:text-slate-300">
                                                {item.region || '전국'}
                                            </span>
                                        </div>
                                        <span className="text-[10px] font-bold text-slate-400 tabular-nums">
                                            {item.supplyCount > 0 ? `${item.supplyCount.toLocaleString()}세대` : ''}
                                        </span>
                                    </div>
                                    <h3 className="text-sm font-black text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors line-clamp-1">
                                        {item.name}
                                    </h3>
                                    <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">{item.address || item.builder}</p>
                                </div>

                                <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800 space-y-1 text-[11px]">
                                    <div className="flex justify-between">
                                        <span className="text-slate-400">청약 접수</span>
                                        <span className="font-bold text-slate-800 dark:text-slate-200 tabular-nums">
                                            {item.applyStart || '-'} ~ {item.applyEnd || '-'}
                                        </span>
                                    </div>
                                    <div className="flex justify-between">
                                        <span className="text-slate-400">당첨 발표</span>
                                        <span className="font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">{item.winnerDate || '-'}</span>
                                    </div>
                                </div>
                            </a>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
