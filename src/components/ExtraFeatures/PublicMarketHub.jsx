import React, { useState, useEffect, useMemo, useRef } from 'react';

const ALL_REGIONS = [
    '전체', '서울', '경기', '인천', '부산', '대구', '광주', '대전', '울산', '세종',
    '강원', '충북', '충남', '전북', '전남', '경북', '경남', '제주'
];

// 대한민국 17개 시/도 전체 시·군·구 마스터 목록 (공고가 없는 날에도 원하는 지역 선택·즐겨찾기 가능)
const SUB_REGIONS_BY_PROVINCE = {
    서울: ['강남구', '강동구', '강북구', '강서구', '관악구', '광진구', '구로구', '금천구', '노원구', '도봉구', '동대문구', '동작구', '마포구', '서대문구', '서초구', '성동구', '성북구', '송파구', '양천구', '영등포구', '용산구', '은평구', '종로구', '중구', '중랑구'],
    경기: ['가평군', '고양시', '과천시', '광명시', '광주시', '구리시', '군포시', '김포시', '남양주시', '동두천시', '부천시', '성남시', '수원시', '시흥시', '안산시', '안성시', '안양시', '양주시', '양평군', '여주시', '연천군', '오산시', '용인시', '의왕시', '의정부시', '이천시', '파주시', '평택시', '포천시', '하남시', '화성시'],
    인천: ['강화군', '계양구', '남동구', '동구', '미추홀구', '부평구', '서구', '연수구', '옹진군', '중구'],
    부산: ['강서구', '금정구', '기장군', '남구', '동구', '동래구', '부산진구', '북구', '사상구', '사하구', '서구', '수영구', '연제구', '영도구', '중구', '해운대구'],
    대구: ['군위군', '남구', '달서구', '달성군', '동구', '북구', '서구', '수성구', '중구'],
    광주: ['광산구', '남구', '동구', '북구', '서구'],
    대전: ['대덕구', '동구', '서구', '유성구', '중구'],
    울산: ['남구', '동구', '북구', '울주군', '중구'],
    세종: ['세종시'],
    강원: ['강릉시', '고성군', '동해시', '삼척시', '속초시', '양구군', '양양군', '영월군', '원주시', '인제군', '정선군', '철원군', '춘천시', '태백시', '평창군', '홍천군', '화천군', '횡성군'],
    충북: ['괴산군', '단양군', '보은군', '영동군', '옥천군', '음성군', '제천시', '증평군', '진천군', '청주시', '충주시'],
    충남: ['계룡시', '공주시', '금산군', '논산시', '당진시', '보령시', '부여군', '서산시', '서천군', '아산시', '예산군', '천안시', '청양군', '태안군', '홍성군'],
    전북: ['고창군', '군산시', '김제시', '남원시', '무주군', '부안군', '순창군', '완주군', '익산시', '임실군', '장수군', '전주시', '정읍시', '진안군'],
    전남: ['강진군', '고흥군', '곡성군', '광양시', '구례군', '나주시', '담양군', '목포시', '무안군', '보성군', '순천시', '신안군', '여수시', '영광군', '영암군', '완도군', '장성군', '장흥군', '진도군', '함평군', '해남군', '화순군'],
    경북: ['경산시', '경주시', '고령군', '구미시', '김천시', '문경시', '봉화군', '상주시', '성주군', '안동시', '영덕군', '영양군', '영주시', '영천시', '예천군', '울릉군', '울진군', '의성군', '청도군', '청송군', '칠곡군', '포항시'],
    경남: ['거제시', '거창군', '고성군', '김해시', '남해군', '밀양시', '사천시', '산청군', '양산시', '의령군', '진주시', '창녕군', '창원시', '통영시', '하동군', '함안군', '함양군', '합천군'],
    제주: ['서귀포시', '제주시']
};

const FAV_STORAGE_KEY = 'cheongyak_fav_regions_v1';

function buildLocalPreviewDummyItems() {
    const now = new Date();
    const fmt = (offsetDays) => {
        const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offsetDays);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    };
    return [
        {
            id: 'demo-1',
            name: '[샘플] 래미안 원페를라 더퍼스트',
            region: '서울',
            subRegion: '서초구',
            address: '서울특별시 서초구 방배동 818-14 일원',
            supplyCount: 482,
            announceDate: fmt(-7),
            applyStart: fmt(-1),
            applyEnd: fmt(2),
            winnerDate: fmt(9),
            builder: '삼성물산',
            detailUrl: 'https://www.applyhome.co.kr/'
        },
        {
            id: 'demo-2',
            name: '[샘플] 힐스테이트 광교 센트럴파크',
            region: '경기',
            subRegion: '수원시',
            address: '경기도 수원시 영통구 이의동 1351 일원',
            supplyCount: 640,
            announceDate: fmt(-5),
            applyStart: fmt(0),
            applyEnd: fmt(3),
            winnerDate: fmt(11),
            builder: '현대건설',
            detailUrl: 'https://www.applyhome.co.kr/'
        },
        {
            id: 'demo-3',
            name: '[샘플] 판교 테크노밸리 푸르지오',
            region: '경기',
            subRegion: '성남시',
            address: '경기도 성남시 분당구 삼평동 625 일원',
            supplyCount: 318,
            announceDate: fmt(-3),
            applyStart: fmt(4),
            applyEnd: fmt(6),
            winnerDate: fmt(14),
            builder: '대우건설',
            detailUrl: 'https://www.applyhome.co.kr/'
        },
        {
            id: 'demo-4',
            name: '[샘플] 송도 자이 더스타 리버뷰',
            region: '인천',
            subRegion: '연수구',
            address: '인천광역시 연수구 송도동 397-2 일원',
            supplyCount: 820,
            announceDate: fmt(-2),
            applyStart: fmt(6),
            applyEnd: fmt(8),
            winnerDate: fmt(16),
            builder: 'GS건설',
            detailUrl: 'https://www.applyhome.co.kr/'
        },
        {
            id: 'demo-5',
            name: '[샘플] 동탄2 롯데캐슬 에듀포레',
            region: '경기',
            subRegion: '화성시',
            address: '경기도 화성시 오산동 967 일원',
            supplyCount: 512,
            announceDate: fmt(-14),
            applyStart: fmt(-6),
            applyEnd: fmt(-4),
            winnerDate: fmt(3),
            builder: '롯데건설',
            detailUrl: 'https://www.applyhome.co.kr/'
        },
        {
            id: 'demo-6',
            name: '[샘플] 해운대 e편한세상 오션뷰',
            region: '부산',
            subRegion: '해운대구',
            address: '부산광역시 해운대구 우동 1408 일원',
            supplyCount: 390,
            announceDate: fmt(-4),
            applyStart: fmt(2),
            applyEnd: fmt(4),
            winnerDate: fmt(12),
            builder: 'DL이앤씨',
            detailUrl: 'https://www.applyhome.co.kr/'
        }
    ];
}

function getApplyStatus(startStr, endStr) {
    if (!startStr && !endStr) return { id: 'notice', label: '공고', barCls: 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200', badgeCls: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300' };
    const today = new Date().toISOString().slice(0, 10);
    if (startStr && endStr && today >= startStr && today <= endStr) {
        return { id: 'open', label: '접수중', barCls: 'bg-emerald-500 text-white', badgeCls: 'bg-emerald-500 text-white' };
    }
    if (startStr && today < startStr) {
        return { id: 'upcoming', label: '접수예정', barCls: 'bg-indigo-600 text-white', badgeCls: 'bg-indigo-600 text-white' };
    }
    return { id: 'closed', label: '마감', barCls: 'bg-slate-200/90 text-slate-500 dark:bg-slate-800 dark:text-slate-400', badgeCls: 'bg-slate-200 text-slate-500 dark:bg-slate-800 dark:text-slate-400' };
}

function buildMonthGrid(year, month) {
    const firstDow = new Date(year, month - 1, 1).getDay(); // 0=Sun
    const daysInMonth = new Date(year, month, 0).getDate();
    const cells = [];
    for (let i = 0; i < firstDow; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
        cells.push(`${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
    }
    while (cells.length % 7 !== 0) cells.push(null);
    return cells;
}

export default function PublicMarketHub({
    currentAppData = null,
    onUpdateAppDataField = null,
    addToast = null
}) {
    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

    // 즐겨찾기 지역 (형식: "경기" 또는 "경기::수원시")
    const [favorites, setFavorites] = useState(() => {
        if (Array.isArray(currentAppData?.favoriteCheongyakRegions)) {
            return currentAppData.favoriteCheongyakRegions;
        }
        try {
            const saved = localStorage.getItem(FAV_STORAGE_KEY);
            if (saved) {
                const parsed = JSON.parse(saved);
                if (Array.isArray(parsed)) return parsed;
            }
        } catch {}
        return [];
    });

    const hasHydratedFavRef = useRef(Array.isArray(currentAppData?.favoriteCheongyakRegions));
    useEffect(() => {
        const dbFav = currentAppData?.favoriteCheongyakRegions;
        if (!hasHydratedFavRef.current && Array.isArray(dbFav)) {
            hasHydratedFavRef.current = true;
            setFavorites(dbFav);
            if (dbFav.length > 0) {
                const first = dbFav[0];
                if (first.includes('::')) {
                    const [r, s] = first.split('::');
                    setRegion(r);
                    setSubRegion(s);
                } else {
                    setRegion(first);
                    setSubRegion('전체');
                }
            }
        }
    }, [currentAppData?.favoriteCheongyakRegions]);

    const persistFavorites = (nextFavs) => {
        setFavorites(nextFavs);
        try { localStorage.setItem(FAV_STORAGE_KEY, JSON.stringify(nextFavs)); } catch {}
        if (onUpdateAppDataField) onUpdateAppDataField('favoriteCheongyakRegions', nextFavs);
    };

    // 초기 선택: 즐겨찾기 첫 항목이 있으면 자동 선택, 없으면 전체
    const initialFav = favorites[0] || '';
    const [initReg, initSub] = initialFav.includes('::') ? initialFav.split('::') : [initialFav || '전체', '전체'];

    const [region, setRegion] = useState(initReg || '전체');
    const [subRegion, setSubRegion] = useState(initSub || '전체');
    const [searchText, setSearchText] = useState('');
    const [viewMode, setViewMode] = useState('calendar'); // 'calendar' | 'list'
    const [calYm, setCalYm] = useState({ year: now.getFullYear(), month: now.getMonth() + 1 });
    const [selectedItem, setSelectedItem] = useState(null);

    const [cheongyakList, setCheongyakList] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [isLocalPreview, setIsLocalPreview] = useState(false);

    // 지역 변경 시 전체 최근 90일 공고(최대 100건) 조회 (로컬 dev에서 키 미설정 시에만 미리보기 샘플 자동 표시)
    useEffect(() => {
        let cancelled = false;
        setLoading(true);
        setError('');
        setIsLocalPreview(false);
        const q = region === '전체' ? '' : `&region=${encodeURIComponent(region)}`;
        fetch(`/public-api?type=cheongyak&perPage=100${q}`)
            .then(async res => {
                const json = await res.json().catch(() => ({}));
                if (!res.ok) throw new Error(json.message || json.error || `HTTP ${res.status}`);
                return json;
            })
            .then(data => {
                if (!cancelled) {
                    const list = Array.isArray(data?.items) ? data.items : [];
                    setCheongyakList(list);
                    if (list.length > 0) setSelectedItem(list[0]);
                    else setSelectedItem(null);
                }
            })
            .catch(err => {
                if (cancelled) return;
                const isLocalHost = Boolean(import.meta.env.DEV) || ['localhost', '127.0.0.1'].includes(window.location.hostname);
                if (isLocalHost) {
                    const allDummy = buildLocalPreviewDummyItems();
                    const scoped = region === '전체' ? allDummy : allDummy.filter(d => d.region === region);
                    setIsLocalPreview(true);
                    setCheongyakList(scoped);
                    setSelectedItem(scoped[0] || null);
                } else {
                    setError(err.message);
                }
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });
        return () => { cancelled = true; };
    }, [region]);

    // 선택된 시/도 전체 시/군/구 목록 (공고 유무와 무관하게 전체 행정구역 표시 + 공고 건수 카운트)
    const { subRegions, subRegionCounts } = useMemo(() => {
        if (region === '전체') return { subRegions: [], subRegionCounts: new Map() };
        const baseList = SUB_REGIONS_BY_PROVINCE[region] || [];
        const set = new Set(baseList);
        const counts = new Map();
        cheongyakList.forEach(it => {
            if (it.subRegion) {
                set.add(it.subRegion);
                counts.set(it.subRegion, (counts.get(it.subRegion) || 0) + 1);
            }
        });
        return {
            subRegions: ['전체', ...Array.from(set).sort((a, b) => a.localeCompare(b, 'ko'))],
            subRegionCounts: counts
        };
    }, [region, cheongyakList]);

    const filteredItems = useMemo(() => {
        const q = searchText.trim().toLowerCase();
        return cheongyakList.filter(it => {
            if (region !== '전체' && subRegion !== '전체' && it.subRegion !== subRegion) return false;
            if (!q) return true;
            return (
                String(it.name || '').toLowerCase().includes(q) ||
                String(it.address || '').toLowerCase().includes(q) ||
                String(it.subRegion || '').toLowerCase().includes(q) ||
                String(it.region || '').toLowerCase().includes(q)
            );
        });
    }, [cheongyakList, region, subRegion, searchText]);

    // 필터 변경 시 우측 상세 카드도 현재 필터 목록에 맞게 동기화
    useEffect(() => {
        if (filteredItems.length === 0) {
            setSelectedItem(null);
        } else if (!selectedItem || !filteredItems.some(it => it.id === selectedItem.id)) {
            setSelectedItem(filteredItems[0]);
        }
    }, [filteredItems]); // eslint-disable-line react-hooks/exhaustive-deps

    // 즐겨찾기 토글 (현재 선택된 지역 또는 시/도+시/군/구)
    const currentFavKey = region === '전체' ? '' : (subRegion !== '전체' ? `${region}::${subRegion}` : region);
    const isCurrentFavorited = currentFavKey ? favorites.includes(currentFavKey) : false;

    const toggleFavoriteCurrent = () => {
        if (!currentFavKey) return;
        if (isCurrentFavorited) {
            const next = favorites.filter(f => f !== currentFavKey);
            persistFavorites(next);
            if (addToast) addToast(`관심 지역에서 제거했습니다.`, 'info');
        } else {
            const next = [currentFavKey, ...favorites.filter(f => f !== currentFavKey)].slice(0, 8);
            persistFavorites(next);
            if (addToast) addToast(`⭐ '${currentFavKey.replace('::', ' ')}'을 관심 지역에 고정했습니다.`, 'success');
        }
    };

    const applyFavorite = (favKey) => {
        if (favKey.includes('::')) {
            const [r, s] = favKey.split('::');
            setRegion(r);
            setSubRegion(s);
        } else {
            setRegion(favKey);
            setSubRegion('전체');
        }
    };

    // 캘린더 그리드 & 날짜별 이벤트 매핑
    const calendarCells = useMemo(() => buildMonthGrid(calYm.year, calYm.month), [calYm]);

    const eventsByDate = useMemo(() => {
        const map = new Map();
        const addEv = (dateStr, ev) => {
            if (!map.has(dateStr)) map.set(dateStr, []);
            map.get(dateStr).push(ev);
        };
        filteredItems.forEach(item => {
            const st = getApplyStatus(item.applyStart, item.applyEnd);
            if (item.applyStart) {
                const start = new Date(`${item.applyStart}T00:00:00`);
                const end = item.applyEnd ? new Date(`${item.applyEnd}T00:00:00`) : start;
                const diffDays = Math.min(14, Math.max(0, Math.round((end - start) / 86400000)));
                for (let i = 0; i <= diffDays; i++) {
                    const d = new Date(start.getTime() + i * 86400000);
                    const ds = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
                    addEv(ds, {
                        kind: 'apply',
                        isStart: i === 0,
                        isEnd: i === diffDays,
                        status: st,
                        item
                    });
                }
            }
            if (item.winnerDate) {
                addEv(item.winnerDate, { kind: 'winner', item });
            }
        });
        return map;
    }, [filteredItems]);

    const shiftMonth = (delta) => {
        setCalYm(prev => {
            const d = new Date(prev.year, prev.month - 1 + delta, 1);
            return { year: d.getFullYear(), month: d.getMonth() + 1 };
        });
    };

    return (
        <div className="bg-white dark:bg-slate-850 rounded-3xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-4">
            {/* 상단 헤더 + 뷰 전환 + 검색 */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div>
                    <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xl">🏢</span>
                        <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white tracking-tight">
                            청약홈 APT 분양 공고
                        </h2>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800/60">
                            최근 90일 · {filteredItems.length}건
                        </span>
                        {isLocalPreview && (
                            <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300">
                                🧪 로컬 미리보기 샘플
                            </span>
                        )}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        17개 시/도 및 시/군/구 세부 필터 · 관심 지역 즐겨찾기 · 접수/발표 캘린더 한눈에 보기
                    </p>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                    <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-xs font-bold">
                        <button
                            type="button"
                            onClick={() => setViewMode('calendar')}
                            className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${viewMode === 'calendar' ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-2xs' : 'text-slate-500 dark:text-slate-400'}`}
                        >
                            📅 캘린더
                        </button>
                        <button
                            type="button"
                            onClick={() => setViewMode('list')}
                            className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${viewMode === 'list' ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-2xs' : 'text-slate-500 dark:text-slate-400'}`}
                        >
                            ☰ 목록
                        </button>
                    </div>
                    <input
                        type="text"
                        placeholder="단지명·시군구·주소 검색..."
                        value={searchText}
                        onChange={(e) => setSearchText(e.target.value)}
                        className="w-full sm:w-52 px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                </div>
            </div>

            {/* ⭐ 내 관심 지역 즐겨찾기 바 */}
            <div className="flex items-center gap-2 flex-wrap p-2.5 rounded-2xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200/70 dark:border-amber-800/50 text-xs">
                <span className="text-[11px] font-black text-amber-700 dark:text-amber-300 flex items-center gap-1 shrink-0">
                    <span>⭐</span> 관심 지역
                </span>
                {favorites.length === 0 ? (
                    <span className="text-[11px] text-amber-700/70 dark:text-amber-400/70 font-medium">
                        아래에서 지역을 고른 뒤 [⭐ 관심지역 고정]을 누르면 다음부터 바로 열립니다.
                    </span>
                ) : (
                    favorites.map(fav => {
                        const isActive = currentFavKey === fav;
                        return (
                            <span key={fav} className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-black border transition-all ${
                                isActive
                                    ? 'bg-amber-500 text-white border-amber-500'
                                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-amber-200 dark:border-amber-800'
                            }`}>
                                <button type="button" onClick={() => applyFavorite(fav)} className="cursor-pointer">
                                    {fav.replace('::', ' · ')}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => persistFavorites(favorites.filter(f => f !== fav))}
                                    className="opacity-65 hover:opacity-100 ml-0.5 cursor-pointer"
                                    title="즐겨찾기 해제"
                                >
                                    ×
                                </button>
                            </span>
                        );
                    })
                )}
                {region !== '전체' && (
                    <button
                        type="button"
                        onClick={toggleFavoriteCurrent}
                        className={`ml-auto px-2.5 py-1 rounded-xl text-[11px] font-black transition-all cursor-pointer shrink-0 ${
                            isCurrentFavorited
                                ? 'bg-amber-200/80 dark:bg-amber-900/60 text-amber-900 dark:text-amber-200'
                                : 'bg-amber-500 hover:bg-amber-600 text-white'
                        }`}
                    >
                        {isCurrentFavorited ? '★ 고정됨' : `☆ '${currentFavKey.replace('::', ' ')}' 고정`}
                    </button>
                )}
            </div>

            {/* 1단계: 17개 전체 시/도 필터 */}
            <div className="space-y-2">
                <div className="flex items-center gap-1.5 flex-wrap">
                    {ALL_REGIONS.map(r => (
                        <button
                            key={r}
                            type="button"
                            onClick={() => { setRegion(r); setSubRegion('전체'); }}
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

                {/* 2단계: 시/군/구 전체 세부 필터 (공고 건수 표시, 공고 0건 지역도 즐겨찾기 가능) */}
                {subRegions.length > 1 && (
                    <div className="flex items-center gap-1 flex-wrap pl-2.5 border-l-2 border-indigo-300 dark:border-indigo-700">
                        <span className="text-[10px] font-black text-indigo-500 mr-1">{region} 시/군/구</span>
                        {subRegions.map(sr => {
                            const cnt = sr === '전체' ? cheongyakList.length : (subRegionCounts.get(sr) || 0);
                            return (
                                <button
                                    key={sr}
                                    type="button"
                                    onClick={() => setSubRegion(sr)}
                                    className={`px-2 py-0.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer flex items-center gap-1 ${
                                        subRegion === sr
                                            ? 'bg-indigo-600 text-white shadow-2xs'
                                            : cnt > 0
                                                ? 'bg-indigo-50/80 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100'
                                                : 'bg-slate-50 dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:bg-slate-100'
                                    }`}
                                >
                                    <span>{sr}</span>
                                    {cnt > 0 && sr !== '전체' && (
                                        <span className={`text-[9px] font-black px-1 rounded ${subRegion === sr ? 'bg-white/25 text-white' : 'bg-indigo-200/70 dark:bg-indigo-900 text-indigo-700 dark:text-indigo-200'}`}>
                                            {cnt}
                                        </span>
                                    )}
                                </button>
                            );
                        })}
                    </div>
                )}
            </div>

            {loading ? (
                <div className="py-12 text-center text-xs font-bold text-slate-400">청약홈 최근 90일 전체 공고를 불러오는 중...</div>
            ) : error ? (
                <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-xs font-bold text-amber-800 dark:text-amber-300">
                    ⚠️ {error}
                </div>
            ) : viewMode === 'calendar' ? (
                /* 📅 월간 청약 캘린더 뷰 */
                <div className="grid grid-cols-1 xl:grid-cols-[1.8fr_1fr] gap-4 items-start">
                    <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 overflow-hidden">
                        {/* 달력 컨트롤 바 */}
                        <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                                <button type="button" onClick={() => shiftMonth(-1)} className="w-7 h-7 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-black hover:bg-slate-100 cursor-pointer">◀</button>
                                <span className="text-sm font-black text-slate-900 dark:text-white tabular-nums min-w-[92px] text-center">
                                    {calYm.year}년 {calYm.month}월
                                </span>
                                <button type="button" onClick={() => shiftMonth(1)} className="w-7 h-7 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-black hover:bg-slate-100 cursor-pointer">▶</button>
                                <button
                                    type="button"
                                    onClick={() => setCalYm({ year: now.getFullYear(), month: now.getMonth() + 1 })}
                                    className="px-2 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[10px] font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
                                >
                                    오늘
                                </button>
                            </div>
                            <div className="flex items-center gap-2.5 text-[10px] font-bold">
                                <span className="flex items-center gap-1 text-emerald-600"><span className="w-2 h-2 rounded-sm bg-emerald-500 inline-block"></span>접수중</span>
                                <span className="flex items-center gap-1 text-indigo-600"><span className="w-2 h-2 rounded-sm bg-indigo-600 inline-block"></span>예정</span>
                                <span className="flex items-center gap-1 text-amber-600">🏆 발표</span>
                            </div>
                        </div>

                        {/* 요일 헤더 */}
                        <div className="grid grid-cols-7 border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/30 text-center text-[11px] font-black py-1.5">
                            {['일', '월', '화', '수', '목', '금', '토'].map((d, i) => (
                                <div key={d} className={i === 0 ? 'text-rose-500' : i === 6 ? 'text-blue-500' : 'text-slate-500 dark:text-slate-400'}>{d}</div>
                            ))}
                        </div>

                        {/* 날짜 셀 */}
                        <div className="grid grid-cols-7 divide-x divide-y divide-slate-100 dark:divide-slate-800/80">
                            {calendarCells.map((dateStr, idx) => {
                                if (!dateStr) {
                                    return <div key={`empty-${idx}`} className="min-h-[82px] bg-slate-50/30 dark:bg-slate-950/20" />;
                                }
                                const dayNum = Number(dateStr.slice(8, 10));
                                const dow = idx % 7;
                                const isToday = dateStr === todayStr;
                                const dayEvents = eventsByDate.get(dateStr) || [];
                                return (
                                    <div key={dateStr} className={`min-h-[82px] p-1 space-y-0.5 ${isToday ? 'bg-indigo-50/50 dark:bg-indigo-950/25' : ''}`}>
                                        <div className="flex items-center justify-between px-0.5">
                                            <span className={`text-[11px] font-black tabular-nums ${
                                                isToday ? 'px-1.5 py-0.2 rounded-full bg-indigo-600 text-white' :
                                                dow === 0 ? 'text-rose-500' : dow === 6 ? 'text-blue-500' : 'text-slate-700 dark:text-slate-300'
                                            }`}>
                                                {dayNum}
                                            </span>
                                            {dayEvents.length > 3 && (
                                                <span className="text-[9px] font-bold text-slate-400">+{dayEvents.length - 3}</span>
                                            )}
                                        </div>
                                        <div className="space-y-0.5">
                                            {dayEvents.slice(0, 3).map((ev, eIdx) => {
                                                const isSel = selectedItem?.id === ev.item.id;
                                                if (ev.kind === 'winner') {
                                                    return (
                                                        <button
                                                            key={`w-${eIdx}`}
                                                            type="button"
                                                            onClick={() => setSelectedItem(ev.item)}
                                                            className={`w-full text-left px-1 py-0.5 rounded text-[9px] font-bold truncate cursor-pointer block ${
                                                                isSel ? 'bg-amber-500 text-white' : 'bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200 hover:bg-amber-200'
                                                            }`}
                                                            title={`[당첨발표] ${ev.item.name}`}
                                                        >
                                                            🏆 {ev.item.name}
                                                        </button>
                                                    );
                                                }
                                                return (
                                                    <button
                                                        key={`a-${eIdx}`}
                                                        type="button"
                                                        onClick={() => setSelectedItem(ev.item)}
                                                        className={`w-full text-left px-1 py-0.5 text-[9px] font-bold truncate cursor-pointer block transition-all ${ev.status.barCls} ${
                                                            ev.isStart && ev.isEnd ? 'rounded' : ev.isStart ? 'rounded-l' : ev.isEnd ? 'rounded-r' : ''
                                                        } ${isSel ? 'ring-2 ring-slate-900 dark:ring-white' : ''}`}
                                                        title={`${ev.item.name} (${ev.item.applyStart} ~ ${ev.item.applyEnd})`}
                                                    >
                                                        {ev.isStart ? '▸ ' : ''}{ev.item.name}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    {/* 우측: 선택된 단지 상세 카드 + 이달 주요 일정 요약 */}
                    <div className="space-y-3">
                        {selectedItem ? (() => {
                            const st = getApplyStatus(selectedItem.applyStart, selectedItem.applyEnd);
                            return (
                                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 space-y-3">
                                    <div className="flex items-center justify-between gap-2">
                                        <div className="flex items-center gap-1.5">
                                            <span className={`px-2 py-0.5 rounded-md text-[10px] font-black ${st.badgeCls}`}>{st.label}</span>
                                            <span className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[10px] font-bold text-slate-600 dark:text-slate-300">
                                                {selectedItem.region}{selectedItem.subRegion ? ` · ${selectedItem.subRegion}` : ''}
                                            </span>
                                        </div>
                                        {selectedItem.supplyCount > 0 && (
                                            <span className="text-xs font-black text-indigo-600 dark:text-indigo-400 tabular-nums">
                                                {selectedItem.supplyCount.toLocaleString()}세대
                                            </span>
                                        )}
                                    </div>

                                    <div>
                                        <h3 className="text-base font-black text-slate-900 dark:text-white leading-snug">{selectedItem.name}</h3>
                                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">{selectedItem.address}</p>
                                    </div>

                                    <div className="p-3 rounded-xl bg-white dark:bg-slate-850 border border-slate-200/70 dark:border-slate-800 space-y-1.5 text-xs">
                                        <div className="flex justify-between">
                                            <span className="text-slate-400 font-bold">모집공고일</span>
                                            <span className="font-bold text-slate-700 dark:text-slate-300 tabular-nums">{selectedItem.announceDate || '-'}</span>
                                        </div>
                                        <div className="flex justify-between">
                                            <span className="text-slate-400 font-bold">청약 접수기간</span>
                                            <span className="font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                                                {selectedItem.applyStart || '-'} ~ {selectedItem.applyEnd || '-'}
                                            </span>
                                        </div>
                                        <div className="flex justify-between">
                                            <span className="text-slate-400 font-bold">당첨자 발표</span>
                                            <span className="font-black text-amber-600 dark:text-amber-400 tabular-nums">{selectedItem.winnerDate || '-'}</span>
                                        </div>
                                        {selectedItem.builder && (
                                            <div className="flex justify-between">
                                                <span className="text-slate-400 font-bold">시공사/시행사</span>
                                                <span className="font-semibold text-slate-700 dark:text-slate-300 truncate max-w-[170px]">{selectedItem.builder}</span>
                                            </div>
                                        )}
                                    </div>

                                    <a
                                        href={selectedItem.detailUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="block w-full py-2.5 text-center rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black transition-colors"
                                    >
                                        청약홈 공식 상세 공고 보기 ↗
                                    </a>
                                </div>
                            );
                        })() : (
                            <div className="p-6 rounded-2xl bg-slate-50 dark:bg-slate-900/40 border border-dashed border-slate-200 dark:border-slate-800 text-center text-xs font-bold text-slate-400">
                                달력에서 분양 단지를 클릭하면 상세 일정이 표시됩니다.
                            </div>
                        )}
                    </div>
                </div>
            ) : filteredItems.length === 0 ? (
                <div className="py-10 text-center text-xs font-bold text-slate-400">조건에 맞는 분양 공고가 없습니다.</div>
            ) : (
                /* ☰ 전체 목록 뷰 (잘림 없이 전체 표시) */
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                    {filteredItems.map(item => {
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
                                            <span className={`px-2 py-0.5 rounded-md text-[10px] font-black ${st.badgeCls}`}>{st.label}</span>
                                            <span className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[10px] font-bold text-slate-600 dark:text-slate-300">
                                                {item.region}{item.subRegion ? ` · ${item.subRegion}` : ''}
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
