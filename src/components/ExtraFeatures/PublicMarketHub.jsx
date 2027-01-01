import React, { useState, useEffect, useMemo, useRef } from 'react';

const ALL_PROVINCES = [
    '서울', '경기', '인천', '부산', '대구', '광주', '대전', '울산', '세종',
    '강원', '충북', '충남', '전북', '전남', '경북', '경남', '제주'
];

// 대한민국 17개 시/도 전체 시·군·구 마스터 목록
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
const HIDDEN_PROV_KEY = 'cheongyak_hidden_provinces_v1';
const HIDDEN_SUB_KEY = 'cheongyak_hidden_subregions_v1';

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
            houseDetailType: '민영',
            rentType: '분양주택',
            priceCap: true,
            announceDate: fmt(-7),
            specialStart: fmt(-1),
            specialEnd: fmt(-1),
            rank1Date: fmt(0),
            rank2Date: fmt(2),
            applyStart: fmt(-1),
            applyEnd: fmt(2),
            winnerDate: fmt(9),
            contractStart: fmt(20),
            contractEnd: fmt(23),
            moveInYm: '2029.06',
            builder: '삼성물산',
            tel: '02-1588-0001',
            homepageUrl: 'https://www.applyhome.co.kr/',
            detailUrl: 'https://www.applyhome.co.kr/'
        },
        {
            id: 'demo-2',
            name: '[샘플] 힐스테이트 광교 센트럴파크',
            region: '경기',
            subRegion: '수원시',
            address: '경기도 수원시 영통구 이의동 1351 일원',
            supplyCount: 640,
            houseDetailType: '민영',
            rentType: '분양주택',
            priceCap: false,
            announceDate: fmt(-5),
            specialStart: fmt(0),
            specialEnd: fmt(0),
            rank1Date: fmt(1),
            rank2Date: fmt(3),
            applyStart: fmt(0),
            applyEnd: fmt(3),
            winnerDate: fmt(11),
            contractStart: fmt(22),
            contractEnd: fmt(25),
            moveInYm: '2029.11',
            builder: '현대건설',
            tel: '031-1588-0002',
            homepageUrl: 'https://www.applyhome.co.kr/',
            detailUrl: 'https://www.applyhome.co.kr/'
        },
        {
            id: 'demo-3',
            name: '[샘플] 판교 테크노밸리 푸르지오',
            region: '경기',
            subRegion: '성남시',
            address: '경기도 성남시 분당구 삼평동 625 일원',
            supplyCount: 318,
            houseDetailType: '민영',
            rentType: '분양주택',
            priceCap: true,
            announceDate: fmt(-3),
            specialStart: fmt(4),
            specialEnd: fmt(4),
            rank1Date: fmt(5),
            rank2Date: fmt(6),
            applyStart: fmt(4),
            applyEnd: fmt(6),
            winnerDate: fmt(14),
            contractStart: fmt(25),
            contractEnd: fmt(28),
            moveInYm: '2028.12',
            builder: '대우건설',
            tel: '031-1588-0003',
            homepageUrl: '',
            detailUrl: 'https://www.applyhome.co.kr/'
        },
        {
            id: 'demo-4',
            name: '[샘플] 송도 자이 더스타 리버뷰',
            region: '인천',
            subRegion: '연수구',
            address: '인천광역시 연수구 송도동 397-2 일원',
            supplyCount: 820,
            houseDetailType: '민영',
            rentType: '분양주택',
            priceCap: false,
            announceDate: fmt(-2),
            specialStart: fmt(6),
            specialEnd: fmt(6),
            rank1Date: fmt(7),
            rank2Date: fmt(8),
            applyStart: fmt(6),
            applyEnd: fmt(8),
            winnerDate: fmt(16),
            contractStart: fmt(27),
            contractEnd: fmt(30),
            moveInYm: '2030.03',
            builder: 'GS건설',
            tel: '032-1588-0004',
            homepageUrl: '',
            detailUrl: 'https://www.applyhome.co.kr/'
        },
        {
            id: 'demo-5',
            name: '[샘플] 동탄2 롯데캐슬 에듀포레',
            region: '경기',
            subRegion: '화성시',
            address: '경기도 화성시 오산동 967 일원',
            supplyCount: 512,
            houseDetailType: '국민',
            rentType: '분양주택',
            priceCap: true,
            announceDate: fmt(-14),
            specialStart: fmt(-6),
            specialEnd: fmt(-6),
            rank1Date: fmt(-5),
            rank2Date: fmt(-4),
            applyStart: fmt(-6),
            applyEnd: fmt(-4),
            winnerDate: fmt(3),
            contractStart: fmt(14),
            contractEnd: fmt(17),
            moveInYm: '2028.08',
            builder: '롯데건설',
            tel: '031-1588-0005',
            homepageUrl: '',
            detailUrl: 'https://www.applyhome.co.kr/'
        },
        {
            id: 'demo-6',
            name: '[샘플] 해운대 e편한세상 오션뷰',
            region: '부산',
            subRegion: '해운대구',
            address: '부산광역시 해운대구 우동 1408 일원',
            supplyCount: 390,
            houseDetailType: '민영',
            rentType: '분양주택',
            priceCap: false,
            announceDate: fmt(-4),
            specialStart: fmt(2),
            specialEnd: fmt(2),
            rank1Date: fmt(3),
            rank2Date: fmt(4),
            applyStart: fmt(2),
            applyEnd: fmt(4),
            winnerDate: fmt(12),
            contractStart: fmt(23),
            contractEnd: fmt(26),
            moveInYm: '2029.04',
            builder: 'DL이앤씨',
            tel: '051-1588-0006',
            homepageUrl: '',
            detailUrl: 'https://www.applyhome.co.kr/'
        }
    ];
}

// 토스/노션 캘린더 스타일의 고가독성 소프트 틴트 + 좌측 포인트 보더 팔레트
function getApplyStatus(startStr, endStr) {
    if (!startStr && !endStr) {
        return {
            id: 'notice',
            label: '공고',
            barCls: 'bg-slate-100 dark:bg-slate-800/80 border-l-[3px] border-slate-400 text-slate-700 dark:text-slate-200 hover:bg-slate-200/80',
            selectedCls: 'bg-slate-800 dark:bg-slate-200 border-l-[3px] border-slate-500 text-white dark:text-slate-900 shadow-xs',
            badgeCls: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
        };
    }
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    if (startStr && endStr && today >= startStr && today <= endStr) {
        return {
            id: 'open',
            label: '접수중',
            barCls: 'bg-emerald-50 dark:bg-emerald-950/60 border-l-[3px] border-emerald-500 text-emerald-900 dark:text-emerald-100 hover:bg-emerald-100/90 dark:hover:bg-emerald-900/70',
            selectedCls: 'bg-emerald-600 border-l-[3px] border-emerald-900 text-white shadow-xs',
            badgeCls: 'bg-emerald-600 text-white'
        };
    }
    if (startStr && today < startStr) {
        return {
            id: 'upcoming',
            label: '접수예정',
            barCls: 'bg-blue-50 dark:bg-blue-950/60 border-l-[3px] border-blue-500 text-blue-900 dark:text-blue-100 hover:bg-blue-100/90 dark:hover:bg-blue-900/70',
            selectedCls: 'bg-blue-600 border-l-[3px] border-blue-900 text-white shadow-xs',
            badgeCls: 'bg-blue-600 text-white'
        };
    }
    return {
        id: 'closed',
        label: '마감',
        barCls: 'bg-slate-100/80 dark:bg-slate-800/50 border-l-[3px] border-slate-300 dark:border-slate-600 text-slate-500 dark:text-slate-400 hover:bg-slate-200/70',
        selectedCls: 'bg-slate-600 border-l-[3px] border-slate-900 text-white shadow-xs',
        badgeCls: 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
    };
}

function isActiveStatus(item) {
    const st = getApplyStatus(item?.applyStart, item?.applyEnd);
    return st.id === 'open' || st.id === 'upcoming';
}

function getDDayBadge(item) {
    const now = new Date();
    const todayMs = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const diffFrom = (dateStr) => {
        if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
        const t = new Date(`${dateStr}T00:00:00`).getTime();
        return Math.round((t - todayMs) / 86400000);
    };
    const st = getApplyStatus(item?.applyStart, item?.applyEnd);
    if (st.id === 'open') {
        const dEnd = diffFrom(item.applyEnd);
        if (dEnd === 0) return { text: '오늘 마감', cls: 'bg-rose-500 text-white' };
        if (dEnd !== null && dEnd > 0) return { text: `마감 D-${dEnd}`, cls: 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-200' };
    }
    if (st.id === 'upcoming') {
        const dStart = diffFrom(item.applyStart);
        if (dStart !== null && dStart > 0) return { text: `접수 D-${dStart}`, cls: 'bg-blue-100 dark:bg-blue-950/70 text-blue-800 dark:text-blue-200' };
    }
    const dWin = diffFrom(item?.winnerDate);
    if (dWin !== null && dWin >= 0) {
        return { text: dWin === 0 ? '오늘 발표' : `발표 D-${dWin}`, cls: 'bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-200' };
    }
    return null;
}

function buildMonthGrid(year, month) {
    const firstDow = new Date(year, month - 1, 1).getDay();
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

    // 숨긴 시/도 목록
    const [hiddenProvinces, setHiddenProvinces] = useState(() => {
        if (Array.isArray(currentAppData?.hiddenCheongyakProvinces)) {
            return currentAppData.hiddenCheongyakProvinces;
        }
        try {
            const saved = localStorage.getItem(HIDDEN_PROV_KEY);
            if (saved) {
                const parsed = JSON.parse(saved);
                if (Array.isArray(parsed)) return parsed;
            }
        } catch {}
        return [];
    });

    // 숨긴 시/군/구 목록 (형식: "경기::가평군")
    const [hiddenSubRegions, setHiddenSubRegions] = useState(() => {
        if (Array.isArray(currentAppData?.hiddenCheongyakSubRegions)) {
            return currentAppData.hiddenCheongyakSubRegions;
        }
        try {
            const saved = localStorage.getItem(HIDDEN_SUB_KEY);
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

    const hasHydratedHiddenRef = useRef(Array.isArray(currentAppData?.hiddenCheongyakProvinces));
    useEffect(() => {
        const dbHidden = currentAppData?.hiddenCheongyakProvinces;
        if (!hasHydratedHiddenRef.current && Array.isArray(dbHidden)) {
            hasHydratedHiddenRef.current = true;
            setHiddenProvinces(dbHidden);
        }
    }, [currentAppData?.hiddenCheongyakProvinces]);

    const hasHydratedHiddenSubRef = useRef(Array.isArray(currentAppData?.hiddenCheongyakSubRegions));
    useEffect(() => {
        const dbHiddenSub = currentAppData?.hiddenCheongyakSubRegions;
        if (!hasHydratedHiddenSubRef.current && Array.isArray(dbHiddenSub)) {
            hasHydratedHiddenSubRef.current = true;
            setHiddenSubRegions(dbHiddenSub);
        }
    }, [currentAppData?.hiddenCheongyakSubRegions]);

    const persistFavorites = (nextFavs) => {
        setFavorites(nextFavs);
        try { localStorage.setItem(FAV_STORAGE_KEY, JSON.stringify(nextFavs)); } catch {}
        if (onUpdateAppDataField) onUpdateAppDataField('favoriteCheongyakRegions', nextFavs);
    };

    const persistHiddenProvinces = (nextHidden) => {
        setHiddenProvinces(nextHidden);
        try { localStorage.setItem(HIDDEN_PROV_KEY, JSON.stringify(nextHidden)); } catch {}
        if (onUpdateAppDataField) onUpdateAppDataField('hiddenCheongyakProvinces', nextHidden);
    };

    const persistHiddenSubRegions = (nextHiddenSub) => {
        setHiddenSubRegions(nextHiddenSub);
        try { localStorage.setItem(HIDDEN_SUB_KEY, JSON.stringify(nextHiddenSub)); } catch {}
        if (onUpdateAppDataField) onUpdateAppDataField('hiddenCheongyakSubRegions', nextHiddenSub);
    };

    const hiddenProvSet = useMemo(() => new Set(hiddenProvinces), [hiddenProvinces]);
    const hiddenSubSet = useMemo(() => new Set(hiddenSubRegions), [hiddenSubRegions]);
    const totalHiddenCount = hiddenProvinces.length + hiddenSubRegions.length;

    const visibleProvinces = useMemo(
        () => ALL_PROVINCES.filter(p => !hiddenProvSet.has(p)),
        [hiddenProvSet]
    );

    const initialFav = favorites[0] || '';
    const [initReg, initSub] = initialFav.includes('::') ? initialFav.split('::') : [initialFav || '전체', '전체'];

    const [region, setRegion] = useState(() => (initReg && !hiddenProvinces.includes(initReg) ? initReg : '전체'));
    const [subRegion, setSubRegion] = useState(initSub || '전체');
    const [searchText, setSearchText] = useState('');
    const [calYm, setCalYm] = useState({ year: now.getFullYear(), month: now.getMonth() + 1 });
    const [selectedItem, setSelectedItem] = useState(null);

    const [allItems, setAllItems] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [isLocalPreview, setIsLocalPreview] = useState(false);

    // 한국천문연구원 특일(공휴일) 공공데이터 연동 (월별 메모리 캐시)
    const holidayCacheRef = useRef(new Map());
    const [holidayMap, setHolidayMap] = useState(() => new Map());

    useEffect(() => {
        const key = `${calYm.year}-${String(calYm.month).padStart(2, '0')}`;
        if (holidayCacheRef.current.has(key)) {
            setHolidayMap(holidayCacheRef.current.get(key));
            return;
        }
        let cancelled = false;
        fetch(`/public-api?type=holidays&year=${calYm.year}&month=${String(calYm.month).padStart(2, '0')}`)
            .then(res => (res.ok ? res.json() : null))
            .then(data => {
                if (cancelled) return;
                const map = new Map();
                if (Array.isArray(data?.holidays)) {
                    data.holidays.forEach(h => {
                        if (h?.date && h?.name) map.set(h.date, h.name);
                    });
                }
                holidayCacheRef.current.set(key, map);
                setHolidayMap(map);
            })
            .catch(() => {
                if (!cancelled) setHolidayMap(new Map());
            });
        return () => { cancelled = true; };
    }, [calYm.year, calYm.month]);

    // 전국 최근 90일 전체 공고 1회 조회
    useEffect(() => {
        let cancelled = false;
        setLoading(true);
        setError('');
        setIsLocalPreview(false);
        fetch('/public-api?type=cheongyak&perPage=100')
            .then(async res => {
                const json = await res.json().catch(() => ({}));
                if (!res.ok) throw new Error(json.message || json.error || `HTTP ${res.status}`);
                return json;
            })
            .then(data => {
                if (!cancelled) {
                    setAllItems(Array.isArray(data?.items) ? data.items : []);
                }
            })
            .catch(err => {
                if (cancelled) return;
                const isLocalHost = Boolean(import.meta.env.DEV) || ['localhost', '127.0.0.1'].includes(window.location.hostname);
                if (isLocalHost) {
                    setIsLocalPreview(true);
                    setAllItems(buildLocalPreviewDummyItems());
                } else {
                    setError(err.message);
                }
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });
        return () => { cancelled = true; };
    }, []);

    // 숨긴 시/도 + 숨긴 시/군/구를 모두 제외한 활성 지역 공고만 취급 ('전체'도 활성화된 지역들 중의 전체)
    const visibleItems = useMemo(
        () => allItems.filter(it => {
            if (hiddenProvSet.has(it.region)) return false;
            if (it.region && it.subRegion && hiddenSubSet.has(`${it.region}::${it.subRegion}`)) return false;
            return true;
        }),
        [allItems, hiddenProvSet, hiddenSubSet]
    );

    // 시/도별 예정·접수중(마감 제외) 건수 집계
    const provinceActiveCounts = useMemo(() => {
        const counts = new Map();
        let totalActive = 0;
        visibleItems.forEach(it => {
            if (!isActiveStatus(it)) return;
            totalActive += 1;
            if (it.region) {
                counts.set(it.region, (counts.get(it.region) || 0) + 1);
            }
        });
        counts.set('전체', totalActive);
        return counts;
    }, [visibleItems]);

    // 현재 선택된 시/도의 활성 공고 목록
    const regionScopedItems = useMemo(() => {
        if (region === '전체') return visibleItems;
        return visibleItems.filter(it => it.region === region);
    }, [visibleItems, region]);

    // 선택된 시/도의 활성 시/군/구 목록 (숨긴 시/군/구 제외) + 예정·접수중 건수만 집계
    const { subRegions, subRegionActiveCounts } = useMemo(() => {
        if (region === '전체') return { subRegions: [], subRegionActiveCounts: new Map() };
        const baseList = SUB_REGIONS_BY_PROVINCE[region] || [];
        const set = new Set(baseList);
        const counts = new Map();
        let regionActiveTotal = 0;
        regionScopedItems.forEach(it => {
            if (it.subRegion) set.add(it.subRegion);
            if (isActiveStatus(it)) {
                regionActiveTotal += 1;
                if (it.subRegion) {
                    counts.set(it.subRegion, (counts.get(it.subRegion) || 0) + 1);
                }
            }
        });
        const visibleSubs = Array.from(set)
            .filter(sr => !hiddenSubSet.has(`${region}::${sr}`))
            .sort((a, b) => a.localeCompare(b, 'ko'));
        counts.set('전체', regionActiveTotal);
        return {
            subRegions: ['전체', ...visibleSubs],
            subRegionActiveCounts: counts
        };
    }, [region, regionScopedItems, hiddenSubSet]);

    const filteredItems = useMemo(() => {
        const q = searchText.trim().toLowerCase();
        return regionScopedItems.filter(it => {
            if (region !== '전체' && subRegion !== '전체' && it.subRegion !== subRegion) return false;
            if (!q) return true;
            return (
                String(it.name || '').toLowerCase().includes(q) ||
                String(it.address || '').toLowerCase().includes(q) ||
                String(it.subRegion || '').toLowerCase().includes(q) ||
                String(it.region || '').toLowerCase().includes(q) ||
                String(it.builder || '').toLowerCase().includes(q)
            );
        });
    }, [regionScopedItems, region, subRegion, searchText]);

    const activeFilteredItems = useMemo(
        () => filteredItems.filter(isActiveStatus),
        [filteredItems]
    );

    useEffect(() => {
        if (filteredItems.length === 0) {
            setSelectedItem(null);
        } else if (!selectedItem || !filteredItems.some(it => it.id === selectedItem.id)) {
            setSelectedItem(activeFilteredItems[0] || filteredItems[0]);
        }
    }, [filteredItems, activeFilteredItems]); // eslint-disable-line react-hooks/exhaustive-deps

    // 시/도 숨기기
    const handleHideProvince = (prov, e) => {
        e.stopPropagation();
        if (visibleProvinces.length <= 1) {
            if (addToast) addToast('최소 1개 시/도는 남겨두어야 합니다.', 'info');
            return;
        }
        persistHiddenProvinces(Array.from(new Set([...hiddenProvinces, prov])));
        if (region === prov) {
            setRegion('전체');
            setSubRegion('전체');
        }
    };

    // 시/군/구 숨기기
    const handleHideSubRegion = (sr, e) => {
        e.stopPropagation();
        if (region === '전체' || sr === '전체') return;
        const key = `${region}::${sr}`;
        persistHiddenSubRegions(Array.from(new Set([...hiddenSubRegions, key])));
        if (subRegion === sr) {
            setSubRegion('전체');
        }
    };

    // 숨긴 시/도 및 시/군/구 모두 원래대로 복원
    const handleResetAllRegions = () => {
        persistHiddenProvinces([]);
        persistHiddenSubRegions([]);
        if (addToast) addToast('숨긴 시/도와 시/군/구를 모두 원래대로 복원했습니다.', 'success');
    };

    // 즐겨찾기 토글
    const currentFavKey = region === '전체' ? '' : (subRegion !== '전체' ? `${region}::${subRegion}` : region);
    const isCurrentFavorited = currentFavKey ? favorites.includes(currentFavKey) : false;

    const toggleFavoriteCurrent = () => {
        if (!currentFavKey) return;
        if (isCurrentFavorited) {
            persistFavorites(favorites.filter(f => f !== currentFavKey));
            if (addToast) addToast('관심 지역에서 제거했습니다.', 'info');
        } else {
            const next = [currentFavKey, ...favorites.filter(f => f !== currentFavKey)].slice(0, 8);
            persistFavorites(next);
            if (addToast) addToast(`⭐ '${currentFavKey.replace('::', ' ')}'을 관심 지역에 고정했습니다.`, 'success');
        }
    };

    const applyFavorite = (favKey) => {
        const [r, s] = favKey.includes('::') ? favKey.split('::') : [favKey, '전체'];
        if (hiddenProvSet.has(r)) {
            persistHiddenProvinces(hiddenProvinces.filter(p => p !== r));
        }
        if (s !== '전체' && hiddenSubSet.has(`${r}::${s}`)) {
            persistHiddenSubRegions(hiddenSubRegions.filter(k => k !== `${r}::${s}`));
        }
        setRegion(r);
        setSubRegion(s);
    };

    const calendarCells = useMemo(() => buildMonthGrid(calYm.year, calYm.month), [calYm]);

    // 주(Week) 단위로 분리 + 다일(N일) 연속 가로 바 레인 배치 (Google/Notion 캘린더 방식)
    const calendarWeeks = useMemo(() => {
        const weeks = [];
        for (let i = 0; i < calendarCells.length; i += 7) {
            const days = calendarCells.slice(i, i + 7);
            const firstValidIdx = days.findIndex(Boolean);
            let lastValidIdx = -1;
            for (let j = 6; j >= 0; j--) {
                if (days[j]) { lastValidIdx = j; break; }
            }
            if (firstValidIdx === -1) continue;

            const weekStartStr = days[firstValidIdx];
            const weekEndStr = days[lastValidIdx];
            const segments = [];

            filteredItems.forEach(item => {
                const st = getApplyStatus(item.applyStart, item.applyEnd);
                if (item.applyStart) {
                    const sStr = item.applyStart;
                    const eStr = item.applyEnd && item.applyEnd >= sStr ? item.applyEnd : sStr;
                    if (sStr <= weekEndStr && eStr >= weekStartStr) {
                        const clampedStart = sStr < weekStartStr ? weekStartStr : sStr;
                        const clampedEnd = eStr > weekEndStr ? weekEndStr : eStr;
                        const startCol = days.indexOf(clampedStart);
                        const endCol = days.indexOf(clampedEnd);
                        if (startCol !== -1 && endCol !== -1 && endCol >= startCol) {
                            segments.push({
                                key: `a-${item.id}`,
                                kind: 'apply',
                                startCol,
                                endCol,
                                span: endCol - startCol + 1,
                                isStart: sStr === clampedStart,
                                isEnd: eStr === clampedEnd,
                                status: st,
                                item
                            });
                        }
                    }
                }
                if (item.winnerDate && item.winnerDate >= weekStartStr && item.winnerDate <= weekEndStr) {
                    const col = days.indexOf(item.winnerDate);
                    if (col !== -1) {
                        segments.push({
                            key: `w-${item.id}`,
                            kind: 'winner',
                            startCol: col,
                            endCol: col,
                            span: 1,
                            isStart: true,
                            isEnd: true,
                            status: null,
                            item
                        });
                    }
                }
            });

            // 긴 기간 바 우선, 같은 시작일이면 접수중 > 예정 > 발표 순 정렬
            segments.sort((a, b) => {
                if (a.startCol !== b.startCol) return a.startCol - b.startCol;
                if (b.span !== a.span) return b.span - a.span;
                return a.kind === 'apply' ? -1 : 1;
            });

            // 겹치지 않는 가로 레인(Lane) 배정
            const lanes = [];
            segments.forEach(seg => {
                let placed = false;
                for (let l = 0; l < lanes.length; l++) {
                    const last = lanes[l][lanes[l].length - 1];
                    if (last.endCol < seg.startCol) {
                        lanes[l].push(seg);
                        placed = true;
                        break;
                    }
                }
                if (!placed) lanes.push([seg]);
            });

            weeks.push({ days, lanes });
        }
        return weeks;
    }, [calendarCells, filteredItems]);

    const shiftMonth = (delta) => {
        setCalYm(prev => {
            const d = new Date(prev.year, prev.month - 1 + delta, 1);
            return { year: d.getFullYear(), month: d.getMonth() + 1 };
        });
    };

    const jumpToItemMonth = (item) => {
        setSelectedItem(item);
        const refDate = item.applyStart || item.winnerDate || item.announceDate;
        if (refDate && /^\d{4}-\d{2}-\d{2}$/.test(refDate)) {
            setCalYm({ year: Number(refDate.slice(0, 4)), month: Number(refDate.slice(5, 7)) });
        }
    };

    return (
        <div className="bg-white dark:bg-slate-850 rounded-3xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-4">
            {/* 상단 헤더 + 원래대로 버튼 + 검색 */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div>
                    <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xl">🏢</span>
                        <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white tracking-tight">
                            청약홈 APT 분양 캘린더
                        </h2>
                        <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-800/60">
                            접수·예정 {activeFilteredItems.length}건
                        </span>
                        <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                            최근 90일 {filteredItems.length}건
                        </span>
                        {isLocalPreview && (
                            <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300">
                                🧪 로컬 미리보기 샘플
                            </span>
                        )}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        시/도 · 시/군/구에 마우스를 올려 안 보는 지역은 숨길 수 있습니다 · 숫자는 예정/접수중 기준
                    </p>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                    <button
                        type="button"
                        onClick={handleResetAllRegions}
                        disabled={totalHiddenCount === 0}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all flex items-center gap-1.5 ${
                            totalHiddenCount > 0
                                ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800 hover:bg-blue-100 cursor-pointer'
                                : 'bg-slate-50 dark:bg-slate-900 text-slate-400 dark:text-slate-600 border-slate-200/70 dark:border-slate-800 cursor-not-allowed'
                        }`}
                        title="숨긴 시/도와 시/군/구를 모두 다시 표시합니다"
                    >
                        <span>↺</span>
                        <span>원래대로</span>
                        {totalHiddenCount > 0 && (
                            <span className="px-1.5 py-0.2 rounded-full bg-blue-600 text-white text-[10px] font-black">
                                {totalHiddenCount}
                            </span>
                        )}
                    </button>
                    <input
                        type="text"
                        placeholder="단지명·시군구·시공사 검색..."
                        value={searchText}
                        onChange={(e) => setSearchText(e.target.value)}
                        className="w-full sm:w-56 px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                </div>
            </div>

            {/* ⭐ 내 관심 지역 즐겨찾기 바 */}
            <div className="flex items-center gap-2 flex-wrap px-3 py-2 rounded-2xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200/80 dark:border-slate-800 text-xs">
                <span className="text-[11px] font-black text-amber-600 dark:text-amber-400 flex items-center gap-1 shrink-0">
                    <span>⭐</span> 관심 지역
                </span>
                {favorites.length === 0 ? (
                    <span className="text-[11px] text-slate-400 font-medium">
                        지역을 고른 뒤 [☆ 고정]을 누르면 다음부터 바로 열립니다.
                    </span>
                ) : (
                    favorites.map(fav => {
                        const isActive = currentFavKey === fav;
                        return (
                            <span key={fav} className={`group relative inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-bold border transition-all ${
                                isActive
                                    ? 'bg-amber-500 text-white border-amber-500'
                                    : 'bg-white dark:bg-slate-850 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-amber-400'
                            }`}>
                                <button type="button" onClick={() => applyFavorite(fav)} className="cursor-pointer">
                                    {fav.replace('::', ' · ')}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => persistFavorites(favorites.filter(f => f !== fav))}
                                    className="opacity-0 group-hover:opacity-100 ml-0.5 cursor-pointer transition-opacity hover:text-rose-500"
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
                                ? 'bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200'
                                : 'bg-amber-500 hover:bg-amber-600 text-white'
                        }`}
                    >
                        {isCurrentFavorited ? '★ 고정됨' : `☆ '${currentFavKey.replace('::', ' ')}' 고정`}
                    </button>
                )}
            </div>

            {/* 1단계: 활성 시/도 필터 (호버 시 × 숨기기 표시 · 숫자는 예정/접수중만) */}
            <div className="space-y-2">
                <div className="flex items-center gap-1.5 flex-wrap">
                    {['전체', ...visibleProvinces].map(r => {
                        const cnt = provinceActiveCounts.get(r) || 0;
                        const isSelected = region === r;
                        return (
                            <div key={r} className="group relative inline-flex">
                                <button
                                    type="button"
                                    onClick={() => { setRegion(r); setSubRegion('전체'); }}
                                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 border ${
                                        isSelected
                                            ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white shadow-xs'
                                            : 'bg-white dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 border-slate-200/80 dark:border-slate-700 hover:border-slate-400 dark:hover:border-slate-500'
                                    }`}
                                >
                                    <span>{r}</span>
                                    {cnt > 0 && (
                                        <span className={`text-[10px] font-black px-1.5 py-0.2 rounded-full tabular-nums ${
                                            isSelected
                                                ? 'bg-white/20 dark:bg-slate-900/15 text-white dark:text-slate-900'
                                                : 'bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300'
                                        }`}>
                                            {cnt}
                                        </span>
                                    )}
                                </button>
                                {r !== '전체' && (
                                    <button
                                        type="button"
                                        onClick={(e) => handleHideProvince(r, e)}
                                        className="opacity-0 group-hover:opacity-100 focus:opacity-100 absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-slate-700 hover:bg-rose-500 text-white text-[10px] font-black flex items-center justify-center shadow-xs transition-all cursor-pointer z-10"
                                        title={`${r} 숨기기`}
                                    >
                                        ×
                                    </button>
                                )}
                            </div>
                        );
                    })}
                </div>

                {/* 2단계: 시/군/구 세부 필터 (호버 시 × 숨기기 지원 · 숫자는 예정/접수중만) */}
                {subRegions.length > 1 && (
                    <div className="flex items-center gap-1.5 flex-wrap pl-3 py-1 border-l-2 border-blue-400 dark:border-blue-600">
                        <span className="text-[11px] font-black text-blue-600 dark:text-blue-400 mr-1">{region}</span>
                        {subRegions.map(sr => {
                            const cnt = subRegionActiveCounts.get(sr) || 0;
                            const isSelected = subRegion === sr;
                            return (
                                <div key={sr} className="group relative inline-flex">
                                    <button
                                        type="button"
                                        onClick={() => setSubRegion(sr)}
                                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer flex items-center gap-1 border ${
                                            isSelected
                                                ? 'bg-blue-600 text-white border-blue-600 shadow-2xs'
                                                : cnt > 0
                                                    ? 'bg-blue-50/70 dark:bg-blue-950/40 text-blue-800 dark:text-blue-200 border-blue-200/70 dark:border-blue-800/60 hover:bg-blue-100'
                                                    : 'bg-slate-50 dark:bg-slate-900 text-slate-500 dark:text-slate-400 border-slate-200/60 dark:border-slate-800 hover:border-slate-300'
                                        }`}
                                    >
                                        <span>{sr}</span>
                                        {cnt > 0 && sr !== '전체' && (
                                            <span className={`text-[9px] font-black px-1 rounded-full tabular-nums ${
                                                isSelected ? 'bg-white/25 text-white' : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                            }`}>
                                                {cnt}
                                            </span>
                                        )}
                                    </button>
                                    {sr !== '전체' && (
                                        <button
                                            type="button"
                                            onClick={(e) => handleHideSubRegion(sr, e)}
                                            className="opacity-0 group-hover:opacity-100 focus:opacity-100 absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-slate-700 hover:bg-rose-500 text-white text-[10px] font-black flex items-center justify-center shadow-xs transition-all cursor-pointer z-10"
                                            title={`${sr} 숨기기`}
                                        >
                                            ×
                                        </button>
                                    )}
                                </div>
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
            ) : (
                /* 📅 월간 청약 캘린더 + 우측 상세 패널 (lg 이상 2단 나란히 배치) */
                <div className="grid grid-cols-1 lg:grid-cols-[1.65fr_1fr] gap-4 items-start">
                    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-white dark:bg-slate-900/30">
                        {/* 달력 컨트롤 바 */}
                        <div className="px-4 py-3 bg-slate-50/90 dark:bg-slate-900/80 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 flex-wrap">
                            <div className="flex items-center gap-2">
                                <button type="button" onClick={() => shiftMonth(-1)} className="w-7 h-7 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-black text-slate-700 dark:text-slate-200 hover:bg-slate-100 cursor-pointer">◀</button>
                                <span className="text-sm font-black text-slate-900 dark:text-white tabular-nums min-w-[96px] text-center">
                                    {calYm.year}년 {calYm.month}월
                                </span>
                                <button type="button" onClick={() => shiftMonth(1)} className="w-7 h-7 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-black text-slate-700 dark:text-slate-200 hover:bg-slate-100 cursor-pointer">▶</button>
                                <button
                                    type="button"
                                    onClick={() => setCalYm({ year: now.getFullYear(), month: now.getMonth() + 1 })}
                                    className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 cursor-pointer"
                                >
                                    오늘
                                </button>
                            </div>
                            <div className="flex items-center gap-3 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                                <span className="flex items-center gap-1.5">
                                    <span className="w-2.5 h-2.5 rounded-xs bg-emerald-100 border-l-2 border-emerald-500 inline-block"></span>접수중
                                </span>
                                <span className="flex items-center gap-1.5">
                                    <span className="w-2.5 h-2.5 rounded-xs bg-blue-100 border-l-2 border-blue-500 inline-block"></span>예정
                                </span>
                                <span className="flex items-center gap-1.5">
                                    <span className="w-2.5 h-2.5 rounded-xs bg-amber-100 border-l-2 border-amber-500 inline-block"></span>발표
                                </span>
                            </div>
                        </div>

                        {/* 요일 헤더 */}
                        <div className="grid grid-cols-7 border-b border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/40 text-center text-[11px] font-bold py-2">
                            {['일', '월', '화', '수', '목', '금', '토'].map((d, i) => (
                                <div key={d} className={i === 0 ? 'text-rose-500' : i === 6 ? 'text-blue-500' : 'text-slate-500 dark:text-slate-400'}>{d}</div>
                            ))}
                        </div>

                        {/* 주 단위 연속 가로 바 캘린더 + 특일 공휴일 표시 */}
                        <div className="divide-y divide-slate-200/70 dark:divide-slate-800">
                            {calendarWeeks.map((week, wIdx) => {
                                const visibleLanes = week.lanes.slice(0, 4);
                                const hiddenLaneCount = Math.max(0, week.lanes.length - 4);
                                return (
                                    <div key={`week-${wIdx}`} className="relative min-h-[104px]">
                                        {/* 배경 7열 구분선 & 오늘/빈칸 하이라이트 */}
                                        <div className="grid grid-cols-7 divide-x divide-slate-200/70 dark:divide-slate-800 absolute inset-0 pointer-events-none">
                                            {week.days.map((dateStr, dIdx) => {
                                                const isToday = dateStr === todayStr;
                                                return (
                                                    <div
                                                        key={`bg-${wIdx}-${dIdx}`}
                                                        className={
                                                            !dateStr
                                                                ? 'bg-slate-50/60 dark:bg-slate-950/35'
                                                                : isToday
                                                                    ? 'bg-blue-50/45 dark:bg-blue-950/25'
                                                                    : ''
                                                        }
                                                    />
                                                );
                                            })}
                                        </div>

                                        {/* 전경: 날짜/공휴일 행 + 연속 가로 이벤트 레인 */}
                                        <div className="relative z-10 pb-2">
                                            {/* 날짜 & 공휴일명 헤더 */}
                                            <div className="grid grid-cols-7">
                                                {week.days.map((dateStr, dIdx) => {
                                                    if (!dateStr) return <div key={`hd-${wIdx}-${dIdx}`} className="h-7" />;
                                                    const dayNum = Number(dateStr.slice(8, 10));
                                                    const isToday = dateStr === todayStr;
                                                    const holidayName = holidayMap.get(dateStr) || '';
                                                    const isRed = dIdx === 0 || Boolean(holidayName);
                                                    return (
                                                        <div key={dateStr} className="px-1.5 pt-1.5 pb-1 flex items-center gap-1 min-w-0">
                                                            <span className={`text-xs font-bold tabular-nums leading-none shrink-0 ${
                                                                isToday
                                                                    ? 'w-5 h-5 rounded-full bg-blue-600 text-white flex items-center justify-center text-[11px] font-black'
                                                                    : isRed
                                                                        ? 'text-rose-500'
                                                                        : dIdx === 6
                                                                            ? 'text-blue-500'
                                                                            : 'text-slate-700 dark:text-slate-300'
                                                            }`}>
                                                                {dayNum}
                                                            </span>
                                                            {holidayName && (
                                                                <span className="text-[10px] font-bold text-rose-500 truncate" title={holidayName}>
                                                                    {holidayName}
                                                                </span>
                                                            )}
                                                        </div>
                                                    );
                                                })}
                                            </div>

                                            {/* 다일 연속 가로 바 레인 */}
                                            <div className="space-y-1 mt-0.5">
                                                {visibleLanes.map((lane, lIdx) => (
                                                    <div key={`lane-${wIdx}-${lIdx}`} className="grid grid-cols-7">
                                                        {lane.map(seg => {
                                                            const isSel = selectedItem?.id === seg.item.id;
                                                            const edgeRounded = seg.isStart && seg.isEnd
                                                                ? 'rounded-md mx-1'
                                                                : seg.isStart
                                                                    ? 'rounded-l-md ml-1'
                                                                    : seg.isEnd
                                                                        ? 'rounded-r-md mr-1'
                                                                        : '';

                                                            if (seg.kind === 'winner') {
                                                                return (
                                                                    <button
                                                                        key={seg.key}
                                                                        type="button"
                                                                        onClick={() => setSelectedItem(seg.item)}
                                                                        style={{ gridColumn: `${seg.startCol + 1} / span 1` }}
                                                                        className={`text-left px-1.5 py-0.5 rounded-md mx-1 text-[10.5px] font-bold truncate cursor-pointer transition-colors ${
                                                                            isSel
                                                                                ? 'bg-amber-500 border-l-[3px] border-amber-800 text-white shadow-xs'
                                                                                : 'bg-amber-50 dark:bg-amber-950/60 border-l-[3px] border-amber-400 text-amber-900 dark:text-amber-100 hover:bg-amber-100/90'
                                                                        }`}
                                                                        title={`[당첨발표] ${seg.item.name}`}
                                                                    >
                                                                        🏆 {seg.item.name}
                                                                    </button>
                                                                );
                                                            }

                                                            const colorCls = isSel ? seg.status.selectedCls : seg.status.barCls;
                                                            const borderFix = seg.isStart ? '' : '!border-l-0';
                                                            return (
                                                                <button
                                                                    key={seg.key}
                                                                    type="button"
                                                                    onClick={() => setSelectedItem(seg.item)}
                                                                    style={{ gridColumn: `${seg.startCol + 1} / span ${seg.span}` }}
                                                                    className={`text-left px-2 py-0.5 text-[10.5px] font-bold truncate cursor-pointer transition-colors flex items-center gap-1.5 ${edgeRounded} ${colorCls} ${borderFix}`}
                                                                    title={`${seg.item.name} (${seg.item.applyStart} ~ ${seg.item.applyEnd})`}
                                                                >
                                                                    <span className="truncate">{seg.item.name}</span>
                                                                    {seg.span >= 2 && seg.item.supplyCount > 0 && (
                                                                        <span className={`text-[9.5px] font-semibold shrink-0 ${isSel ? 'opacity-85' : 'opacity-65'}`}>
                                                                            {seg.item.region} · {seg.item.supplyCount.toLocaleString()}세대
                                                                        </span>
                                                                    )}
                                                                </button>
                                                            );
                                                        })}
                                                    </div>
                                                ))}
                                                {hiddenLaneCount > 0 && (
                                                    <div className="px-2 text-[10px] font-bold text-slate-400">
                                                        +{hiddenLaneCount}개 일정 더 있음 (우측 목록에서 확인)
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    {/* 우측: 선택 단지 상세 카드 + 예정/접수중 빠른 이동 */}
                    <div className="space-y-3">
                        {selectedItem ? (() => {
                            const st = getApplyStatus(selectedItem.applyStart, selectedItem.applyEnd);
                            const dday = getDDayBadge(selectedItem);
                            return (
                                <div className="p-4 rounded-2xl bg-slate-50/90 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-3">
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-black ${st.badgeCls}`}>{st.label}</span>
                                        {dday && (
                                            <span className={`px-2 py-0.5 rounded-md text-[10px] font-black ${dday.cls}`}>{dday.text}</span>
                                        )}
                                        <span className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[10px] font-bold text-slate-600 dark:text-slate-300">
                                            {selectedItem.region}{selectedItem.subRegion ? ` · ${selectedItem.subRegion}` : ''}
                                        </span>
                                        {selectedItem.priceCap && (
                                            <span className="px-2 py-0.5 rounded-md bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-300 border border-rose-200/70 dark:border-rose-800/60 text-[10px] font-black">
                                                분양가상한제
                                            </span>
                                        )}
                                    </div>

                                    <div>
                                        <h3 className="text-base font-black text-slate-900 dark:text-white leading-snug">{selectedItem.name}</h3>
                                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{selectedItem.address}</p>
                                    </div>

                                    {/* 핵심 스펙 3칸 요약 */}
                                    <div className="grid grid-cols-3 gap-2">
                                        <div className="p-2.5 rounded-xl bg-white dark:bg-slate-850 border border-slate-200/80 dark:border-slate-800">
                                            <div className="text-[10px] font-bold text-slate-400">총 공급규모</div>
                                            <div className="text-xs font-black text-blue-600 dark:text-blue-400 tabular-nums mt-0.5">
                                                {selectedItem.supplyCount > 0 ? `${selectedItem.supplyCount.toLocaleString()}세대` : '-'}
                                            </div>
                                        </div>
                                        <div className="p-2.5 rounded-xl bg-white dark:bg-slate-850 border border-slate-200/80 dark:border-slate-800">
                                            <div className="text-[10px] font-bold text-slate-400">입주예정</div>
                                            <div className="text-xs font-black text-slate-800 dark:text-slate-200 tabular-nums mt-0.5">
                                                {selectedItem.moveInYm || '-'}
                                            </div>
                                        </div>
                                        <div className="p-2.5 rounded-xl bg-white dark:bg-slate-850 border border-slate-200/80 dark:border-slate-800">
                                            <div className="text-[10px] font-bold text-slate-400">주택유형</div>
                                            <div className="text-xs font-black text-slate-800 dark:text-slate-200 truncate mt-0.5">
                                                {selectedItem.houseDetailType || selectedItem.rentType || '민영'}
                                            </div>
                                        </div>
                                    </div>

                                    {/* 단계별 상세 청약 일정표 */}
                                    <div className="p-3 rounded-xl bg-white dark:bg-slate-850 border border-slate-200/80 dark:border-slate-800 space-y-1.5 text-xs">
                                        <div className="flex justify-between">
                                            <span className="text-slate-400 font-bold">모집공고일</span>
                                            <span className="font-bold text-slate-700 dark:text-slate-300 tabular-nums">{selectedItem.announceDate || '-'}</span>
                                        </div>
                                        {selectedItem.specialStart && (
                                            <div className="flex justify-between">
                                                <span className="text-slate-400 font-bold">특별공급</span>
                                                <span className="font-bold text-blue-600 dark:text-blue-400 tabular-nums">
                                                    {selectedItem.specialStart}{selectedItem.specialEnd && selectedItem.specialEnd !== selectedItem.specialStart ? ` ~ ${selectedItem.specialEnd}` : ''}
                                                </span>
                                            </div>
                                        )}
                                        {(selectedItem.rank1Date || selectedItem.rank2Date) && (
                                            <div className="flex justify-between">
                                                <span className="text-slate-400 font-bold">1순위 / 2순위</span>
                                                <span className="font-bold text-slate-700 dark:text-slate-300 tabular-nums">
                                                    {selectedItem.rank1Date || '-'} / {selectedItem.rank2Date || '-'}
                                                </span>
                                            </div>
                                        )}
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
                                        {selectedItem.contractStart && (
                                            <div className="flex justify-between">
                                                <span className="text-slate-400 font-bold">정당계약기간</span>
                                                <span className="font-bold text-slate-700 dark:text-slate-300 tabular-nums">
                                                    {selectedItem.contractStart} ~ {selectedItem.contractEnd || '-'}
                                                </span>
                                            </div>
                                        )}
                                        {selectedItem.builder && (
                                            <div className="flex justify-between pt-1.5 border-t border-slate-100 dark:border-slate-800">
                                                <span className="text-slate-400 font-bold">시공사/시행사</span>
                                                <span className="font-semibold text-slate-700 dark:text-slate-300 truncate max-w-[175px]">{selectedItem.builder}</span>
                                            </div>
                                        )}
                                        {selectedItem.tel && (
                                            <div className="flex justify-between">
                                                <span className="text-slate-400 font-bold">문의처</span>
                                                <span className="font-semibold text-slate-600 dark:text-slate-300 tabular-nums">{selectedItem.tel}</span>
                                            </div>
                                        )}
                                    </div>

                                    <div className="flex items-center gap-2">
                                        <a
                                            href={selectedItem.detailUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="flex-1 py-2.5 text-center rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black transition-colors"
                                        >
                                            청약홈 공고 보기 ↗
                                        </a>
                                        {selectedItem.homepageUrl && selectedItem.homepageUrl !== selectedItem.detailUrl && (
                                            <a
                                                href={selectedItem.homepageUrl}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="px-3.5 py-2.5 text-center rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-black transition-colors"
                                            >
                                                홈페이지 ↗
                                            </a>
                                        )}
                                    </div>
                                </div>
                            );
                        })() : (
                            <div className="p-6 rounded-2xl bg-slate-50 dark:bg-slate-900/40 border border-dashed border-slate-200 dark:border-slate-800 text-center text-xs font-bold text-slate-400">
                                달력에서 분양 단지를 클릭하면 상세 일정이 표시됩니다.
                            </div>
                        )}

                        {/* 예정 · 접수중 빠른 선택 미니 리스트 */}
                        {activeFilteredItems.length > 0 && (
                            <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 space-y-2">
                                <div className="flex items-center justify-between">
                                    <span className="text-xs font-black text-slate-800 dark:text-slate-200">
                                        📌 예정 · 접수중 ({activeFilteredItems.length}건)
                                    </span>
                                    <span className="text-[10px] text-slate-400 font-bold">클릭 시 해당 월 이동</span>
                                </div>
                                <div className="space-y-1.5 max-h-[240px] overflow-y-auto pr-0.5">
                                    {activeFilteredItems.map(item => {
                                        const st = getApplyStatus(item.applyStart, item.applyEnd);
                                        const dday = getDDayBadge(item);
                                        const isSel = selectedItem?.id === item.id;
                                        return (
                                            <button
                                                key={item.id}
                                                type="button"
                                                onClick={() => jumpToItemMonth(item)}
                                                className={`w-full text-left p-2.5 rounded-xl border transition-all cursor-pointer ${
                                                    isSel
                                                        ? 'bg-blue-50/80 dark:bg-blue-950/40 border-blue-400 dark:border-blue-600'
                                                        : 'bg-slate-50/70 dark:bg-slate-900/50 border-slate-200/80 dark:border-slate-800 hover:border-blue-300'
                                                }`}
                                            >
                                                <div className="flex items-center justify-between gap-1.5">
                                                    <span className="text-xs font-bold text-slate-900 dark:text-white truncate">{item.name}</span>
                                                    {dday && <span className={`px-1.5 py-0.5 rounded text-[10px] font-black shrink-0 ${dday.cls}`}>{dday.text}</span>}
                                                </div>
                                                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 mt-1 font-medium">
                                                    <span className="truncate">
                                                        {item.region}{item.subRegion ? ` ${item.subRegion}` : ''} · {item.supplyCount > 0 ? `${item.supplyCount.toLocaleString()}세대` : '-'}{item.moveInYm ? ` · 입주 ${item.moveInYm}` : ''}
                                                    </span>
                                                    <span className={`shrink-0 ml-1 font-bold ${st.id === 'open' ? 'text-emerald-600' : 'text-blue-600'}`}>
                                                        {item.applyStart?.slice(5)}~{item.applyEnd?.slice(5)}
                                                    </span>
                                                </div>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
