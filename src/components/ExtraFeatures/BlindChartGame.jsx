import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';

const STORAGE_KEY = 'blind_chart_game_v4';
const INITIAL_CASH = 1000; // 1,000만원
const TOTAL_TICKS = 60;
const PRE_TICKS = 16;

const CHART_ARCHETYPES = [
    {
        id: 'bull-run',
        name: '계단식 급등 추세장',
        tag: '상승 추세',
        summary: '중간 눌림목마다 저점을 높이며 강하게 우상향하는 상승 추세 패턴.',
        volatility: 0.03,
        keyframes: [1.0, 1.06, 1.18, 1.12, 1.32, 1.26, 1.54, 1.44, 1.76, 1.66, 2.04, 1.92, 2.28, 2.55]
    },
    {
        id: 'bear-drift',
        name: '데드캣 바운스 하락장',
        tag: '하락 추세',
        summary: '반등하는 척 매수세를 유인한 뒤 계속 저점을 깨는 하락 추세 패턴.',
        volatility: 0.034,
        keyframes: [1.0, 0.92, 0.98, 0.82, 0.88, 0.70, 0.76, 0.62, 0.54, 0.60, 0.46, 0.38, 0.42, 0.34]
    },
    {
        id: 'v-recovery',
        name: '패닉셀 후 V자 반등장',
        tag: 'V자 반등',
        summary: '초반 투매로 급락한 뒤 바닥을 다지고 전고점을 돌파하는 V자 반등 패턴.',
        volatility: 0.038,
        keyframes: [1.0, 0.94, 0.78, 0.62, 0.55, 0.62, 0.58, 0.72, 0.88, 0.84, 1.02, 1.18, 1.28, 1.38]
    },
    {
        id: 'pump-dump',
        name: '수직 폭등 후 설거지장',
        tag: '극한 변동성',
        summary: '단기간에 수 배 폭등했다가 고점에서 수직 낙하하는 급등락 패턴.',
        volatility: 0.058,
        keyframes: [1.0, 1.04, 1.22, 1.75, 2.80, 4.30, 5.40, 4.20, 4.90, 2.70, 1.75, 1.30, 1.50, 1.02]
    },
    {
        id: 'box-chop',
        name: '지옥의 박스권 횡보장',
        tag: '박스권',
        summary: '방향성 없이 상단과 하단을 반복 왕복하는 횡보 패턴.',
        volatility: 0.028,
        keyframes: [1.0, 1.11, 0.96, 1.13, 0.92, 1.10, 0.95, 1.14, 0.94, 1.11, 0.93, 1.12, 0.97, 1.04]
    },
    {
        id: 'double-top',
        name: '쌍봉 고점 후 급락장',
        tag: '하락 전환',
        summary: '전고점을 한 번 더 찍고 쌍봉을 형성한 뒤 지지선이 무너지는 패턴.',
        volatility: 0.032,
        keyframes: [1.0, 1.16, 1.34, 1.42, 1.24, 1.30, 1.43, 1.32, 1.12, 0.96, 0.84, 0.72, 0.76, 0.63]
    },
    {
        id: 'free-fall',
        name: '무한 폭락장',
        tag: '초급락',
        summary: '지지선 없이 끝없이 미끄러지는 극단적 폭락 패턴.',
        volatility: 0.048,
        keyframes: [1.0, 1.02, 0.94, 0.86, 0.74, 0.58, 0.43, 0.30, 0.21, 0.14, 0.09, 0.06, 0.05, 0.04]
    },
    {
        id: 'late-breakout',
        name: '횡보 후 막판 폭발장',
        tag: '막판 돌파',
        summary: '초중반 횡보하다가 막판 거래량과 함께 슈팅이 터지는 패턴.',
        volatility: 0.026,
        keyframes: [1.0, 1.02, 0.98, 1.01, 0.97, 1.03, 0.99, 1.04, 1.08, 1.24, 1.52, 1.88, 2.25, 2.55]
    }
];

function generateCandles(archetype) {
    const total = PRE_TICKS + TOTAL_TICKS;
    const kf = archetype.keyframes;
    const basePrice = [10000, 25000, 50000, 80000, 120000][Math.floor(Math.random() * 5)];
    const ampScale = 0.85 + Math.random() * 0.35;
    const candles = [];
    let prevClose = basePrice * kf[0];

    for (let i = 0; i < total; i++) {
        const progress = i / (total - 1);
        const kfPos = progress * (kf.length - 1);
        const lo = Math.floor(kfPos);
        const hi = Math.min(kf.length - 1, lo + 1);
        const frac = kfPos - lo;
        const rawMult = kf[lo] + (kf[hi] - kf[lo]) * frac;
        const scaledMult = Math.max(0.015, 1 + (rawMult - 1) * ampScale);
        const targetPrice = basePrice * scaledMult;

        const noise = (Math.random() - 0.5) * 2 * archetype.volatility;
        const open = prevClose;
        const close = Math.max(basePrice * 0.005, targetPrice * (1 + noise));

        const wickUp = Math.random() * archetype.volatility * 0.85;
        const wickDown = Math.random() * archetype.volatility * 0.85;
        const high = Math.max(open, close) * (1 + wickUp);
        const low = Math.max(basePrice * 0.002, Math.min(open, close) * (1 - wickDown));

        const moveRatio = Math.abs(close - open) / Math.max(1, open);
        const volume = Math.round((40 + moveRatio * 2400) * (0.75 + Math.random() * 0.5));

        candles.push({ idx: i, open, high, low, close, volume });
        prevClose = close;
    }
    return candles;
}

function getRankInfo(returnPct, liquidated) {
    if (liquidated) return { title: '강제 청산당함', emoji: '💀', color: 'text-red-500', bg: 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800' };
    if (returnPct >= 80) return { title: '전설의 단타신', emoji: '👑', color: 'text-amber-500', bg: 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700' };
    if (returnPct >= 30) return { title: '월스트리트 야수', emoji: '🦁', color: 'text-emerald-600 dark:text-emerald-400', bg: 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800' };
    if (returnPct >= 10) return { title: '감각적인 스캘퍼', emoji: '⚡', color: 'text-indigo-600 dark:text-indigo-400', bg: 'bg-indigo-50 dark:bg-indigo-950/40 border-indigo-200 dark:border-indigo-800' };
    if (returnPct >= 0) return { title: '소소한 커피값 방어', emoji: '☕', color: 'text-slate-700 dark:text-slate-300', bg: 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700' };
    if (returnPct >= -20) return { title: '수업료 납부 중', emoji: '📉', color: 'text-blue-600 dark:text-blue-400', bg: 'bg-blue-50 dark:bg-blue-950/40 border-blue-200 dark:border-blue-800' };
    return { title: '인간 지표 (반대로만 가세요)', emoji: '🤡', color: 'text-rose-600 dark:text-rose-400', bg: 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800' };
}

export default function BlindChartGame({ addToast = null }) {
    const [stats, setStats] = useState(() => {
        try {
            const saved = localStorage.getItem(STORAGE_KEY);
            if (saved) return JSON.parse(saved);
        } catch {}
        return { bestReturn: null, gamesPlayed: 0, unlockedIds: [] };
    });

    const [speed, setSpeed] = useState(1);
    const [phase, setPhase] = useState('ready'); // 'ready' | 'playing' | 'finished'
    const [archetype, setArchetype] = useState(() => CHART_ARCHETYPES[0]);
    const [candles, setCandles] = useState(() => generateCandles(CHART_ARCHETYPES[0]));
    const [tick, setTick] = useState(PRE_TICKS);

    const [cash, setCash] = useState(INITIAL_CASH);
    const [position, setPosition] = useState({ type: 'none', qty: 0, entryPrice: 0, margin: 0 });
    const [trades, setTrades] = useState([]);
    const [liquidated, setLiquidated] = useState(false);
    const [winTrades, setWinTrades] = useState(0);
    const [closedTrades, setClosedTrades] = useState(0);
    const lastIdRef = useRef(null);

    const setupNewRound = useCallback((autoStart = false) => {
        const pool = CHART_ARCHETYPES.filter(s => s.id !== lastIdRef.current);
        const picked = pool[Math.floor(Math.random() * pool.length)] || CHART_ARCHETYPES[0];
        lastIdRef.current = picked.id;
        setArchetype(picked);
        setCandles(generateCandles(picked));
        setTick(PRE_TICKS);
        setCash(INITIAL_CASH);
        setPosition({ type: 'none', qty: 0, entryPrice: 0, margin: 0 });
        setTrades([]);
        setLiquidated(false);
        setWinTrades(0);
        setClosedTrades(0);
        setPhase(autoStart ? 'playing' : 'ready');
    }, []);

    useEffect(() => {
        setupNewRound(false);
    }, [setupNewRound]);

    const currentCandle = candles[Math.min(tick - 1, candles.length - 1)] || candles[0];
    const currentPrice = currentCandle?.close || 10000;

    const unrealizedPnl = useMemo(() => {
        if (position.type === 'long') return (currentPrice - position.entryPrice) * position.qty;
        if (position.type === 'short') return (position.entryPrice - currentPrice) * position.qty;
        return 0;
    }, [position, currentPrice]);

    const positionReturnPct = position.type !== 'none' && position.margin > 0
        ? (unrealizedPnl / position.margin) * 100
        : 0;

    const totalEquity = useMemo(() => {
        if (position.type === 'none') return cash;
        return Math.max(0, cash + position.margin + unrealizedPnl);
    }, [cash, position, unrealizedPnl]);

    const returnPct = ((totalEquity - INITIAL_CASH) / INITIAL_CASH) * 100;

    const buyAndHoldPct = useMemo(() => {
        const startP = candles[PRE_TICKS - 1]?.close || 1;
        const endP = candles[candles.length - 1]?.close || 1;
        return ((endP - startP) / startP) * 100;
    }, [candles]);

    // 매도 (전량 청산)
    const handleSell = useCallback(() => {
        if (phase !== 'playing' || position.type === 'none' || position.qty <= 0) return;
        const price = currentPrice;
        const pnl = position.type === 'long'
            ? (price - position.entryPrice) * position.qty
            : (position.entryPrice - price) * position.qty;
        const returned = Math.max(0, position.margin + pnl);

        setCash(c => c + returned);
        setClosedTrades(n => n + 1);
        if (pnl > 0) setWinTrades(n => n + 1);
        setPosition({ type: 'none', qty: 0, entryPrice: 0, margin: 0 });
        setTrades(t => [...t, { tick: tick - 1, action: 'close', price, pnl, label: '매도' }]);
    }, [phase, position, currentPrice, tick]);

    // 롱 매수
    const handleLong = useCallback(() => {
        if (phase !== 'playing' || position.type === 'long') return;
        const price = currentPrice;
        let availableCash = cash;

        if (position.type === 'short') {
            const pnl = (position.entryPrice - price) * position.qty;
            availableCash = Math.max(0, cash + position.margin + pnl);
            setClosedTrades(n => n + 1);
            if (pnl > 0) setWinTrades(n => n + 1);
        }

        if (availableCash <= 1) return;
        setCash(0);
        setPosition({ type: 'long', qty: availableCash / price, entryPrice: price, margin: availableCash });
        setTrades(t => [...t, { tick: tick - 1, action: 'buy', price, label: '롱 매수' }]);
    }, [phase, position, currentPrice, cash, tick]);

    // 숏 매수
    const handleShort = useCallback(() => {
        if (phase !== 'playing' || position.type === 'short') return;
        const price = currentPrice;
        let availableCash = cash;

        if (position.type === 'long') {
            const pnl = (price - position.entryPrice) * position.qty;
            availableCash = Math.max(0, cash + position.margin + pnl);
            setClosedTrades(n => n + 1);
            if (pnl > 0) setWinTrades(n => n + 1);
        }

        if (availableCash <= 1) return;
        setCash(0);
        setPosition({ type: 'short', qty: availableCash / price, entryPrice: price, margin: availableCash });
        setTrades(t => [...t, { tick: tick - 1, action: 'short', price, label: '숏 매수' }]);
    }, [phase, position, currentPrice, cash, tick]);

    const finishRound = useCallback((finalEquity, wasLiquidated = false) => {
        setPhase('finished');
        const finalRet = ((finalEquity - INITIAL_CASH) / INITIAL_CASH) * 100;
        setStats(prev => {
            const nextUnlocked = Array.from(new Set([...(prev.unlockedIds || []), archetype.id]));
            const next = {
                bestReturn: prev.bestReturn === null ? finalRet : Math.max(prev.bestReturn, finalRet),
                gamesPlayed: (prev.gamesPlayed || 0) + 1,
                unlockedIds: nextUnlocked
            };
            try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch {}
            return next;
        });
        if (wasLiquidated && addToast) {
            addToast('💀 숏 포지션이 전액 청산되었습니다.', 'error');
        }
    }, [archetype.id, addToast]);

    useEffect(() => {
        if (phase !== 'playing') return;
        const intervalMs = Math.round(500 / speed);
        const timer = setInterval(() => {
            setTick(prev => (prev + 1 >= candles.length ? candles.length : prev + 1));
        }, intervalMs);
        return () => clearInterval(timer);
    }, [phase, speed, candles.length]);

    useEffect(() => {
        if (phase !== 'playing') return;
        if (position.type === 'short' && totalEquity <= INITIAL_CASH * 0.05) {
            setLiquidated(true);
            setCash(0);
            setPosition({ type: 'none', qty: 0, entryPrice: 0, margin: 0 });
            finishRound(0, true);
            return;
        }
        if (tick >= candles.length) {
            finishRound(totalEquity, false);
        }
    }, [tick, candles.length, phase, position.type, totalEquity, finishRound]);

    // 단축키: 1 롱매수 / 2 매도 / 3 숏매수 / Space 시작·재시작
    useEffect(() => {
        const onKey = (e) => {
            if (['INPUT', 'TEXTAREA'].includes(e.target?.tagName)) return;
            if (phase === 'playing') {
                if (e.key === '1') { e.preventDefault(); handleLong(); }
                else if (e.key === '2') { e.preventDefault(); handleSell(); }
                else if (e.key === '3') { e.preventDefault(); handleShort(); }
            } else if (e.code === 'Space') {
                e.preventDefault();
                if (phase === 'ready') setPhase('playing');
                else setupNewRound(true);
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [phase, handleLong, handleSell, handleShort, setupNewRound]);

    const visibleCandles = useMemo(() => candles.slice(0, tick), [candles, tick]);

    const chartData = useMemo(() => {
        const W = 740;
        const H = 320;
        const padL = 16;
        const padR = 70;
        const padT = 18;
        const priceH = 222;
        const volTop = 250;
        const volH = 50;

        const lows = visibleCandles.map(c => c.low);
        const highs = visibleCandles.map(c => c.high);
        if (position.type !== 'none' && position.entryPrice > 0) {
            lows.push(position.entryPrice);
            highs.push(position.entryPrice);
        }
        const minP = Math.min(...lows) * 0.965;
        const maxP = Math.max(...highs) * 1.035;
        const range = Math.max(0.0001, maxP - minP);

        const plotW = W - padL - padR;
        const stepX = plotW / Math.max(1, candles.length);
        const candleW = Math.max(3, Math.min(7.5, stepX * 0.65));

        const xOf = (idx) => padL + idx * stepX + stepX / 2;
        const yOf = (price) => padT + (1 - (price - minP) / range) * priceH;

        const makeMA = (period) => visibleCandles.map((c, idx) => {
            const slice = visibleCandles.slice(Math.max(0, idx - period + 1), idx + 1);
            const avg = slice.reduce((acc, s) => acc + s.close, 0) / slice.length;
            return `${idx === 0 ? 'M' : 'L'} ${xOf(idx).toFixed(1)} ${yOf(avg).toFixed(1)}`;
        }).join(' ');

        const maxVol = Math.max(1, ...visibleCandles.map(c => c.volume || 1));
        const yTicks = [0, 0.25, 0.5, 0.75, 1].map(t => {
            const p = minP + t * range;
            return { y: yOf(p), price: p };
        });

        return {
            W, H, padL, padR, padT, priceH, volTop, volH,
            candleW, xOf, yOf,
            ma5Path: makeMA(5),
            ma20Path: makeMA(20),
            maxVol,
            yTicks
        };
    }, [visibleCandles, candles.length, position]);

    const remainingTicks = Math.max(0, candles.length - tick);
    const remainingSec = (remainingTicks * 0.5 / speed).toFixed(1);
    const rank = getRankInfo(returnPct, liquidated);
    const beatHoldDiff = returnPct - buyAndHoldPct;
    const winRate = closedTrades > 0 ? Math.round((winTrades / closedTrades) * 100) : 0;

    return (
        <div className="space-y-4">
            {/* 상단 헤더 */}
            <div className="bg-white dark:bg-slate-850 rounded-3xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                        <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xl">📈</span>
                            <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white tracking-tight">
                                랜덤 차트 단타 서바이벌
                            </h2>
                            <span className="px-2 py-0.5 rounded-full bg-violet-50 dark:bg-violet-900/50 text-violet-600 dark:text-violet-300 text-[10px] font-black">
                                패턴 도감 {stats.unlockedIds?.length || 0} / {CHART_ARCHETYPES.length}
                            </span>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                            30초 랜덤 가상 차트 매매 게임 (<kbd className="px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono text-[10px]">1</kbd> 롱매수 · <kbd className="px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono text-[10px]">2</kbd> 매도 · <kbd className="px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono text-[10px]">3</kbd> 숏매수)
                        </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                        <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-[11px] font-bold">
                            {[1, 1.5, 2].map(sp => (
                                <button
                                    key={sp}
                                    type="button"
                                    disabled={phase === 'playing'}
                                    onClick={() => setSpeed(sp)}
                                    className={`px-2 py-1 rounded-lg transition-all cursor-pointer disabled:opacity-50 ${
                                        speed === sp
                                            ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-2xs'
                                            : 'text-slate-500 dark:text-slate-400'
                                    }`}
                                >
                                    {sp}x
                                </button>
                            ))}
                        </div>
                        {stats.bestReturn !== null && (
                            <div className="px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-xs font-black text-amber-700 dark:text-amber-300 tabular-nums">
                                🏆 최고 {stats.bestReturn >= 0 ? '+' : ''}{stats.bestReturn.toFixed(1)}%
                            </div>
                        )}
                    </div>
                </div>

                {/* 핵심 지표 3카드 */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800">
                        <div className="text-[10px] font-bold text-slate-400">총 평가자산 (시드 1,000만)</div>
                        <div className="flex items-baseline justify-between mt-0.5">
                            <span className="text-base font-black text-slate-900 dark:text-white tabular-nums">
                                {Math.round(totalEquity).toLocaleString()}만원
                            </span>
                            <span className={`text-xs font-black tabular-nums ${returnPct > 0 ? 'text-red-500' : returnPct < 0 ? 'text-blue-500' : 'text-slate-400'}`}>
                                {returnPct >= 0 ? '+' : ''}{returnPct.toFixed(2)}%
                            </span>
                        </div>
                    </div>

                    <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800">
                        <div className="text-[10px] font-bold text-slate-400">현재 포지션</div>
                        <div className="flex items-baseline justify-between mt-0.5">
                            <span className="text-sm font-black">
                                {position.type === 'long' && <span className="text-red-500">🔴 롱 보유</span>}
                                {position.type === 'short' && <span className="text-blue-500">🔵 숏 보유</span>}
                                {position.type === 'none' && <span className="text-slate-500">⚪ 현금 관망</span>}
                            </span>
                            {position.type !== 'none' ? (
                                <span className={`text-xs font-black tabular-nums ${positionReturnPct >= 0 ? 'text-red-500' : 'text-blue-500'}`}>
                                    {positionReturnPct >= 0 ? '+' : ''}{positionReturnPct.toFixed(1)}%
                                </span>
                            ) : (
                                <span className="text-[11px] font-semibold text-slate-400 tabular-nums">{Math.round(cash).toLocaleString()}만</span>
                            )}
                        </div>
                    </div>

                    <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800">
                        <div className="flex items-center justify-between">
                            <span className="text-[10px] font-bold text-slate-400">남은 시간</span>
                            <span className={`text-sm font-black tabular-nums ${phase === 'playing' && Number(remainingSec) <= 5 ? 'text-red-500 animate-pulse' : 'text-indigo-600 dark:text-indigo-400'}`}>
                                {phase === 'finished' ? '종료' : `${remainingSec}초`}
                            </span>
                        </div>
                        <div className="w-full h-1.5 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden mt-2">
                            <div
                                className="h-full bg-indigo-500 transition-all duration-150"
                                style={{ width: `${Math.max(0, Math.min(100, ((tick - PRE_TICKS) / TOTAL_TICKS) * 100))}%` }}
                            />
                        </div>
                    </div>
                </div>
            </div>

            {/* 캔들 + 거래량 차트 */}
            <div className="bg-slate-950 rounded-3xl p-4 sm:p-5 border border-slate-800 shadow-lg relative overflow-hidden">
                <div className="flex items-center justify-between mb-2 text-[11px] font-bold text-slate-400">
                    <div className="flex items-center gap-3">
                        <span className="text-white font-black tabular-nums text-sm">
                            ₩{Math.round(currentPrice).toLocaleString()}
                        </span>
                        <span className="flex items-center gap-1 text-amber-400"><span className="w-2.5 h-0.5 bg-amber-400 inline-block"></span>MA5</span>
                        <span className="flex items-center gap-1 text-violet-400"><span className="w-2.5 h-0.5 bg-violet-400 inline-block"></span>MA20</span>
                    </div>
                    <span className="tabular-nums">{Math.max(0, tick - PRE_TICKS)} / {TOTAL_TICKS}</span>
                </div>

                <svg viewBox={`0 0 ${chartData.W} ${chartData.H}`} className="w-full h-auto select-none">
                    {chartData.yTicks.map((t, i) => (
                        <g key={i}>
                            <line x1={chartData.padL} y1={t.y} x2={chartData.W - chartData.padR} y2={t.y} stroke="#1e293b" strokeWidth="1" />
                            <text x={chartData.W - chartData.padR + 6} y={t.y + 3} className="fill-slate-500 text-[9px] font-mono">
                                {Math.round(t.price).toLocaleString()}
                            </text>
                        </g>
                    ))}

                    <line
                        x1={chartData.xOf(PRE_TICKS - 1)}
                        y1={chartData.padT}
                        x2={chartData.xOf(PRE_TICKS - 1)}
                        y2={chartData.volTop + chartData.volH}
                        stroke="#475569"
                        strokeDasharray="3 3"
                        strokeWidth="1"
                    />

                    {/* 현재가 라이브 가격 태그 */}
                    <g>
                        <line
                            x1={chartData.padL}
                            y1={chartData.yOf(currentPrice)}
                            x2={chartData.W - chartData.padR}
                            y2={chartData.yOf(currentPrice)}
                            stroke="#64748b"
                            strokeDasharray="2 3"
                            strokeWidth="0.9"
                            opacity="0.7"
                        />
                        <rect
                            x={chartData.W - chartData.padR + 2}
                            y={chartData.yOf(currentPrice) - 8}
                            width={chartData.padR - 6}
                            height="16"
                            rx="4"
                            fill={currentCandle.close >= currentCandle.open ? '#dc2626' : '#2563eb'}
                        />
                        <text x={chartData.W - chartData.padR + 6} y={chartData.yOf(currentPrice) + 3} className="fill-white text-[9px] font-mono font-bold">
                            {Math.round(currentPrice).toLocaleString()}
                        </text>
                    </g>

                    {/* 진입 평단가 */}
                    {position.type !== 'none' && position.entryPrice > 0 && (
                        <g>
                            <line
                                x1={chartData.padL}
                                y1={chartData.yOf(position.entryPrice)}
                                x2={chartData.W - chartData.padR}
                                y2={chartData.yOf(position.entryPrice)}
                                stroke={position.type === 'long' ? '#ef4444' : '#3b82f6'}
                                strokeDasharray="4 3"
                                strokeWidth="1.5"
                            />
                            <text x={chartData.padL + 4} y={chartData.yOf(position.entryPrice) - 4} className={`text-[9px] font-black ${position.type === 'long' ? 'fill-red-400' : 'fill-blue-400'}`}>
                                {position.type === 'long' ? '롱 진입' : '숏 진입'}
                            </text>
                        </g>
                    )}

                    {visibleCandles.map((c, idx) => {
                        const x = chartData.xOf(idx);
                        const isUp = c.close >= c.open;
                        const color = isUp ? '#ef4444' : '#3b82f6';
                        const bodyTop = chartData.yOf(Math.max(c.open, c.close));
                        const bodyBottom = chartData.yOf(Math.min(c.open, c.close));
                        const bodyH = Math.max(1.5, bodyBottom - bodyTop);
                        const vBarH = Math.max(2, ((c.volume || 1) / chartData.maxVol) * chartData.volH);
                        return (
                            <g key={idx}>
                                <line x1={x} y1={chartData.yOf(c.high)} x2={x} y2={chartData.yOf(c.low)} stroke={color} strokeWidth="1.2" />
                                <rect x={x - chartData.candleW / 2} y={bodyTop} width={chartData.candleW} height={bodyH} fill={color} rx="1" />
                                <rect
                                    x={x - chartData.candleW / 2}
                                    y={chartData.volTop + chartData.volH - vBarH}
                                    width={chartData.candleW}
                                    height={vBarH}
                                    fill={color}
                                    opacity="0.38"
                                    rx="1"
                                />
                            </g>
                        );
                    })}

                    {chartData.ma20Path && <path d={chartData.ma20Path} fill="none" stroke="#a78bfa" strokeWidth="1.4" opacity="0.85" />}
                    {chartData.ma5Path && <path d={chartData.ma5Path} fill="none" stroke="#f59e0b" strokeWidth="1.5" opacity="0.9" />}

                    <line x1={chartData.padL} y1={chartData.volTop - 4} x2={chartData.W - chartData.padR} y2={chartData.volTop - 4} stroke="#1e293b" strokeWidth="1" />
                    <text x={chartData.W - chartData.padR + 6} y={chartData.volTop + 12} className="fill-slate-600 text-[9px] font-bold">VOL</text>

                    {trades.map((tr, i) => (
                        <circle
                            key={i}
                            cx={chartData.xOf(tr.tick)}
                            cy={chartData.yOf(tr.price)}
                            r="4"
                            fill={tr.action === 'buy' ? '#ef4444' : tr.action === 'short' ? '#3b82f6' : '#f8fafc'}
                            stroke="#0f172a"
                            strokeWidth="1.5"
                        />
                    ))}
                </svg>

                {phase === 'ready' && (
                    <div className="absolute inset-0 bg-slate-950/65 backdrop-blur-[2px] flex flex-col items-center justify-center gap-3 p-4 text-center">
                        <div className="text-lg sm:text-xl font-black text-white">초반 차트 흐름을 읽고 시작하세요</div>
                        <button
                            type="button"
                            onClick={() => setPhase('playing')}
                            className="px-7 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white font-black text-sm shadow-lg transition-all active:scale-95 cursor-pointer"
                        >
                            🚀 30초 단타 서바이벌 시작 (Space)
                        </button>
                    </div>
                )}
            </div>

            {/* 심플 3버튼: 롱매수 / 매도 / 숏매수 */}
            {phase !== 'finished' && (
                <div className="grid grid-cols-3 gap-2.5">
                    <button
                        type="button"
                        disabled={phase !== 'playing' || position.type === 'long'}
                        onClick={handleLong}
                        className={`py-4 px-4 rounded-2xl font-black text-sm sm:text-base shadow-sm transition-all active:scale-95 cursor-pointer flex flex-col items-center ${
                            position.type === 'long'
                                ? 'bg-red-600/20 border-2 border-red-500 text-red-500 cursor-default'
                                : 'bg-red-600 hover:bg-red-700 disabled:opacity-40 text-white'
                        }`}
                    >
                        <span>🔴 롱 매수</span>
                        <span className="text-[10px] opacity-80 font-semibold mt-0.5">단축키 [1]</span>
                    </button>

                    <button
                        type="button"
                        disabled={phase !== 'playing' || position.type === 'none'}
                        onClick={handleSell}
                        className="py-4 px-4 rounded-2xl bg-slate-900 hover:bg-black dark:bg-slate-700 dark:hover:bg-slate-600 disabled:opacity-35 text-white font-black text-sm sm:text-base shadow-sm transition-all active:scale-95 cursor-pointer flex flex-col items-center"
                    >
                        <span>💰 매도</span>
                        <span className="text-[10px] opacity-80 font-semibold mt-0.5">단축키 [2]</span>
                    </button>

                    <button
                        type="button"
                        disabled={phase !== 'playing' || position.type === 'short'}
                        onClick={handleShort}
                        className={`py-4 px-4 rounded-2xl font-black text-sm sm:text-base shadow-sm transition-all active:scale-95 cursor-pointer flex flex-col items-center ${
                            position.type === 'short'
                                ? 'bg-blue-600/20 border-2 border-blue-500 text-blue-500 cursor-default'
                                : 'bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white'
                        }`}
                    >
                        <span>🔵 숏 매수</span>
                        <span className="text-[10px] opacity-80 font-semibold mt-0.5">단축키 [3]</span>
                    </button>
                </div>
            )}

            {/* 종료 성적표 */}
            {phase === 'finished' && (
                <div className={`rounded-3xl p-5 sm:p-6 border-2 ${rank.bg} space-y-4 animate-in fade-in duration-200`}>
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                            <div className="text-4xl">{rank.emoji}</div>
                            <div>
                                <div className={`text-lg sm:text-xl font-black ${rank.color}`}>{rank.title}</div>
                                <div className="text-xs font-bold text-slate-600 dark:text-slate-300 mt-0.5">
                                    최종 수익률 <strong className="tabular-nums">{returnPct >= 0 ? '+' : ''}{returnPct.toFixed(2)}%</strong>
                                    {' '}({Math.round(totalEquity).toLocaleString()}만원) · 승률 {winRate}% ({winTrades}/{closedTrades})
                                </div>
                            </div>
                        </div>
                        <button
                            type="button"
                            onClick={() => setupNewRound(true)}
                            className="px-5 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white font-black text-sm shadow-md transition-all active:scale-95 cursor-pointer shrink-0"
                        >
                            🔄 다음 판 (Space)
                        </button>
                    </div>

                    <div className="p-4 rounded-2xl bg-white/85 dark:bg-slate-900/75 border border-slate-200/80 dark:border-slate-700/80 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                                <span className="px-2 py-0.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-[10px] font-black">패턴 공개</span>
                                <span className="font-black text-base text-slate-900 dark:text-white">{archetype.name}</span>
                                <span className="text-xs font-bold text-violet-500">{archetype.tag}</span>
                            </div>
                            <span className={`text-xs font-black tabular-nums ${beatHoldDiff >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}`}>
                                단순 존버({buyAndHoldPct >= 0 ? '+' : ''}{buyAndHoldPct.toFixed(1)}%) 대비 {beatHoldDiff >= 0 ? `+${beatHoldDiff.toFixed(1)}%p 승!` : `${beatHoldDiff.toFixed(1)}%p 패배`}
                            </span>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{archetype.summary}</p>
                    </div>
                </div>
            )}
        </div>
    );
}
