import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

/**
 * 토스 Open API 연동 실시간 시장 정보 & 환율 슬라이더 위젯 및 상세 모달
 */

export const MarketDetailModal = ({ isOpen, onClose, fxData, krData, usData, onRefresh, isLoading }) => {
    const [goldData, setGoldData] = useState(null);
    const [goldLoading, setGoldLoading] = useState(false);

    useEffect(() => {
        const handleKeyDown = (e) => {
            if (e.key === 'Escape') onClose();
        };
        if (isOpen) {
            window.addEventListener('keydown', handleKeyDown);
        }
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isOpen, onClose]);

    // 모달 열릴 때 금융위원회 KRX 공식 금현물 시세 조회 (전일 종가 기준, 1회 로드)
    useEffect(() => {
        if (!isOpen || goldData) return;
        let cancelled = false;
        setGoldLoading(true);
        fetch('/public-api?type=gold')
            .then(r => (r.ok ? r.json() : null))
            .then(data => {
                if (!cancelled && data?.gold) setGoldData(data.gold);
            })
            .catch(() => {})
            .finally(() => {
                if (!cancelled) setGoldLoading(false);
            });
        return () => { cancelled = true; };
    }, [isOpen, goldData]);

    if (!isOpen) return null;

    const formatKstTime = (isoString) => {
        if (!isoString) return '-';
        try {
            const d = new Date(isoString);
            return d.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false });
        } catch {
            return '-';
        }
    };

    // 전일 대비 변동 계산 (Toss basisPoint: 1 bp = 0.1원 또는 0.01원 단위)
    const formatFxChange = () => {
        if (!fxData) return '-';
        const bp = Math.abs(Number(fxData.basisPoint) || 0);
        const changeWon = (bp / 10).toFixed(1); // 40bp -> 4.0원
        if (fxData.rateChangeType === 'UP') return `▲ +${changeWon}원`;
        if (fxData.rateChangeType === 'DOWN') return `▼ -${changeWon}원`;
        return '― 0.0원';
    };

    const modalContent = (
        <div 
            className="fixed inset-0 z-[250] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fadeIn select-text"
            onClick={onClose}
        >
            <div 
                className="bg-white dark:bg-gray-900 border border-slate-200 dark:border-gray-800 rounded-2xl shadow-2xl max-w-2xl w-full max-h-[85vh] flex flex-col overflow-hidden animate-scaleUp z-10"
                onClick={(e) => e.stopPropagation()}
            >
                {/* Header */}
                <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900">
                    <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0 border border-blue-100 dark:border-blue-900/60">
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M3.055 11H5a2 2 0 012 2v1a2 2 0 002 2 2 2 0 012 2v2.945M8 3.935V5.5A2.5 2.5 0 0010.5 8h.5a2 2 0 012 2 2 2 0 104 0 2 2 0 012-2h1.064M15 20.488V18a2 2 0 012-2h3.064M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                            </svg>
                        </div>
                        <div>
                            <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white flex items-center gap-2 tracking-tight">
                                글로벌 증시 장 운영 · 실시간 환율
                                <span className="text-[10px] bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-300 border border-blue-200/70 dark:border-blue-800/60 font-bold px-2 py-0.5 rounded-md">
                                    실시간 연동
                                </span>
                            </h2>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                국내 및 미국 증시 세션별 운영 시간과 실시간 원/달러 고시 환율입니다.
                            </p>
                        </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                        <button
                            type="button"
                            onClick={onRefresh}
                            disabled={isLoading}
                            className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-colors disabled:opacity-50 cursor-pointer"
                            title="새로고침"
                        >
                            <svg className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                            </svg>
                        </button>
                        <button
                            type="button"
                            onClick={onClose}
                            className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400 transition-colors cursor-pointer"
                        >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                            </svg>
                        </button>
                    </div>
                </div>

                {/* Content */}
                <div className="p-6 overflow-y-auto space-y-5 custom-scrollbar text-sm">
                    {/* Section 1: 실시간 환율 */}
                    <div className="bg-slate-50/80 dark:bg-slate-800/60 p-4 rounded-xl border border-slate-200/80 dark:border-slate-700">
                        <div className="flex items-center justify-between mb-3">
                            <h3 className="font-bold text-slate-800 dark:text-white flex items-center gap-2 text-xs sm:text-sm">
                                <span className="px-1.5 py-0.5 rounded bg-slate-900 dark:bg-slate-700 text-white text-[10px] font-mono font-black">FX</span>
                                <span>USD / KRW 실시간 환율</span>
                            </h3>
                            {fxData?.updatedAt && (
                                <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                                    조회: {fxData.updatedAt}
                                </span>
                            )}
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                            <div className="bg-white dark:bg-slate-900 p-3 rounded-lg border border-slate-200/70 dark:border-slate-700/70">
                                <span className="text-[11px] font-semibold text-slate-400 block mb-1">실시간 환율</span>
                                <span className="text-base font-black font-mono text-slate-800 dark:text-white tabular-nums">
                                    ₩{Number(fxData?.rate || 0).toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 2 })}
                                </span>
                            </div>
                            <div className="bg-white dark:bg-slate-900 p-3 rounded-lg border border-slate-200/70 dark:border-slate-700/70">
                                <span className="text-[11px] font-semibold text-slate-400 block mb-1">기준 환율</span>
                                <span className="text-sm font-bold font-mono text-slate-700 dark:text-slate-200 tabular-nums">
                                    {fxData?.midRate ? `₩${Number(fxData.midRate).toLocaleString()}` : '-'}
                                </span>
                            </div>
                            <div className="bg-white dark:bg-slate-900 p-3 rounded-lg border border-slate-200/70 dark:border-slate-700/70">
                                <span className="text-[11px] font-semibold text-slate-400 block mb-1">전일 대비</span>
                                <span className={`text-sm font-bold font-mono flex items-center gap-1 tabular-nums ${
                                    fxData?.rateChangeType === 'UP' ? 'text-rose-500 dark:text-rose-400' :
                                    fxData?.rateChangeType === 'DOWN' ? 'text-blue-500 dark:text-blue-400' : 'text-slate-600 dark:text-slate-300'
                                }`}>
                                    {formatFxChange()}
                                </span>
                            </div>
                            <div className="bg-white dark:bg-slate-900 p-3 rounded-lg border border-slate-200/70 dark:border-slate-700/70">
                                <span className="text-[11px] font-semibold text-slate-400 block mb-1">고시 시간</span>
                                <span className="text-xs font-mono font-bold text-slate-600 dark:text-slate-300">
                                    {fxData?.validFrom ? `${formatKstTime(fxData.validFrom)} ~ ${formatKstTime(fxData.validUntil)}` : '1분 실시간'}
                                </span>
                            </div>
                        </div>
                    </div>

                    {/* Section 1-B: KRX 금현물 공식 시세 (금융위원회 공공데이터) */}
                    {(goldLoading || goldData) && (
                        <div className="bg-amber-50/50 dark:bg-amber-950/20 p-4 rounded-xl border border-amber-200/70 dark:border-amber-800/50">
                            <div className="flex items-center justify-between mb-3">
                                <h3 className="font-bold text-slate-800 dark:text-white flex items-center gap-2 text-xs sm:text-sm">
                                    <span className="px-1.5 py-0.5 rounded bg-amber-500 text-white text-[10px] font-mono font-black">GOLD</span>
                                    <span>KRX 금현물 시세 (99.99%)</span>
                                </h3>
                                <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                                    {goldData?.baseDate ? `기준: ${goldData.baseDate}` : '조회 중...'}
                                </span>
                            </div>
                            {goldLoading && !goldData ? (
                                <div className="text-xs text-slate-400 py-1">KRX 공식 금시세를 불러오는 중...</div>
                            ) : goldData ? (
                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                                    <div className="bg-white dark:bg-slate-900 p-3 rounded-lg border border-amber-200/60 dark:border-slate-700/70">
                                        <span className="text-[11px] font-semibold text-slate-400 block mb-1">1g 종가</span>
                                        <span className="text-base font-black font-mono text-slate-800 dark:text-white tabular-nums">
                                            ₩{Number(goldData.pricePerGram || 0).toLocaleString()}
                                        </span>
                                    </div>
                                    <div className="bg-white dark:bg-slate-900 p-3 rounded-lg border border-amber-200/60 dark:border-slate-700/70">
                                        <span className="text-[11px] font-semibold text-slate-400 block mb-1">1돈 (3.75g)</span>
                                        <span className="text-sm font-black font-mono text-amber-600 dark:text-amber-400 tabular-nums">
                                            ₩{Number(goldData.pricePerDon || 0).toLocaleString()}
                                        </span>
                                    </div>
                                    <div className="bg-white dark:bg-slate-900 p-3 rounded-lg border border-amber-200/60 dark:border-slate-700/70">
                                        <span className="text-[11px] font-semibold text-slate-400 block mb-1">전일 대비</span>
                                        <span className={`text-sm font-bold font-mono tabular-nums ${
                                            goldData.diff > 0 ? 'text-rose-500 dark:text-rose-400' :
                                            goldData.diff < 0 ? 'text-blue-500 dark:text-blue-400' : 'text-slate-600 dark:text-slate-300'
                                        }`}>
                                            {goldData.diff > 0 ? '▲' : goldData.diff < 0 ? '▼' : '―'} {Math.abs(goldData.diff || 0).toLocaleString()}원 ({goldData.changePct >= 0 ? '+' : ''}{Number(goldData.changePct || 0).toFixed(2)}%)
                                        </span>
                                    </div>
                                    <div className="bg-white dark:bg-slate-900 p-3 rounded-lg border border-amber-200/60 dark:border-slate-700/70">
                                        <span className="text-[11px] font-semibold text-slate-400 block mb-1">갱신 주기</span>
                                        <span className="text-xs font-mono font-bold text-slate-600 dark:text-slate-300">
                                            일 1회 (전일 종가)
                                        </span>
                                    </div>
                                </div>
                            ) : null}
                        </div>
                    )}

                    {/* Section 2: 국내 증시 장 운영 */}
                    <div className="bg-slate-50/80 dark:bg-slate-800/60 p-4 rounded-xl border border-slate-200/80 dark:border-slate-700">
                        <div className="flex items-center justify-between mb-3">
                            <h3 className="font-bold text-slate-800 dark:text-white flex items-center gap-2 text-xs sm:text-sm">
                                <span className="px-1.5 py-0.5 rounded bg-blue-600 text-white text-[10px] font-mono font-black">KR</span>
                                <span>국내 증시 운영 일정</span>
                            </h3>
                            <span className={`text-xs font-bold px-2.5 py-0.5 rounded-md ${
                                krData?.currentSession === 'REGULAR' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300' :
                                krData?.currentSession === 'PRE' || krData?.currentSession === 'AFTER' ? 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300' :
                                'bg-slate-200/80 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
                            }`}>
                                {krData?.sessionLabel || '조회 중...'}
                            </span>
                        </div>

                        {/* 세션 타임라인 */}
                        <div className="space-y-2">
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                <div className="bg-white dark:bg-gray-900 p-2.5 rounded-lg border border-slate-200/70 dark:border-gray-700/70">
                                    <div className="text-xs font-semibold text-slate-500 dark:text-gray-400 mb-1">
                                        장전 시간외
                                    </div>
                                    <div className="text-sm font-bold text-slate-800 dark:text-gray-100 font-mono">
                                        {krData?.preTime || '08:00 ~ 09:00'}
                                    </div>
                                </div>
                                <div className="bg-white dark:bg-gray-900 p-2.5 rounded-lg border-2 border-emerald-200 dark:border-emerald-800/60 shadow-sm">
                                    <div className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 mb-1">
                                        정규장
                                    </div>
                                    <div className="text-sm font-black text-emerald-700 dark:text-emerald-300 font-mono">
                                        {krData?.regularTime || '09:00 ~ 15:30'}
                                    </div>
                                </div>
                                <div className="bg-white dark:bg-gray-900 p-2.5 rounded-lg border border-slate-200/70 dark:border-gray-700/70">
                                    <div className="text-xs font-semibold text-slate-500 dark:text-gray-400 mb-1">
                                        장후 시간외
                                    </div>
                                    <div className="text-sm font-bold text-slate-800 dark:text-gray-100 font-mono">
                                        {krData?.afterTime || '15:30 ~ 20:00'}
                                    </div>
                                </div>
                            </div>

                            {/* 3영업일 캘린더 */}
                            <div className="mt-3 pt-3 border-t border-slate-200 dark:border-gray-700/60 flex items-center justify-between text-xs text-slate-500 dark:text-gray-400">
                                <span>전일: <strong className="text-slate-700 dark:text-gray-200">{krData?.previousBusinessDay?.date || '-'}</strong></span>
                                <span>당일: <strong className="text-blue-600 dark:text-blue-400">{krData?.today?.date || '오늘'}</strong></span>
                                <span>익일: <strong className="text-slate-700 dark:text-gray-200">{krData?.nextBusinessDay?.date || '-'}</strong></span>
                            </div>
                        </div>
                    </div>

                    {/* Section 3: 미국 증시 장 운영 */}
                    <div className="bg-slate-50/80 dark:bg-slate-800/60 p-4 rounded-xl border border-slate-200/80 dark:border-slate-700">
                        <div className="flex items-center justify-between mb-3">
                            <h3 className="font-bold text-slate-800 dark:text-white flex items-center gap-2 text-xs sm:text-sm">
                                <span className="px-1.5 py-0.5 rounded bg-indigo-600 text-white text-[10px] font-mono font-black">US</span>
                                <span>미국 증시 운영 일정</span>
                            </h3>
                            <span className={`text-xs font-bold px-2.5 py-0.5 rounded-md ${
                                usData?.currentSession === 'REGULAR' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300' :
                                usData?.currentSession === 'PRE' ? 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300' :
                                usData?.currentSession === 'DAY' ? 'bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300' :
                                usData?.currentSession === 'AFTER' ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300' :
                                'bg-slate-200/80 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
                            }`}>
                                {usData?.sessionLabel || '조회 중...'}
                            </span>
                        </div>

                        {/* 세션 타임라인 */}
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            <div className="bg-white dark:bg-gray-900 p-2.5 rounded-lg border border-slate-200/70 dark:border-gray-700/70">
                                <span className="text-[11px] font-semibold text-sky-600 dark:text-sky-400 block mb-1">데이마켓</span>
                                <span className="text-xs font-bold text-slate-800 dark:text-gray-100 font-mono">
                                    {usData?.dayTime || '09:00 ~ 16:50'}
                                </span>
                            </div>
                            <div className="bg-white dark:bg-gray-900 p-2.5 rounded-lg border border-slate-200/70 dark:border-gray-700/70">
                                <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 block mb-1">프리마켓</span>
                                <span className="text-xs font-bold text-slate-800 dark:text-gray-100 font-mono">
                                    {usData?.preTime || '17:00 ~ 22:30'}
                                </span>
                            </div>
                            <div className="bg-white dark:bg-gray-900 p-2.5 rounded-lg border-2 border-emerald-200 dark:border-emerald-800/60 shadow-sm">
                                <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 block mb-1">정규장</span>
                                <span className="text-xs font-black text-emerald-700 dark:text-emerald-300 font-mono">
                                    {usData?.regularTime || '22:30 ~ 05:00'}
                                </span>
                            </div>
                            <div className="bg-white dark:bg-gray-900 p-2.5 rounded-lg border border-slate-200/70 dark:border-gray-700/70">
                                <span className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 block mb-1">애프터마켓</span>
                                <span className="text-xs font-bold text-slate-800 dark:text-gray-100 font-mono">
                                    {usData?.afterTime || '05:00 ~ 07:00'}
                                </span>
                            </div>
                        </div>

                        {/* 3영업일 캘린더 */}
                        <div className="mt-3 pt-3 border-t border-slate-200 dark:border-gray-700/60 flex items-center justify-between text-xs text-slate-500 dark:text-gray-400">
                            <span>전일: <strong className="text-slate-700 dark:text-gray-200">{usData?.previousBusinessDay?.date || '-'}</strong></span>
                            <span>당일: <strong className="text-blue-600 dark:text-blue-400">{usData?.today?.date || '오늘'}</strong></span>
                            <span>익일: <strong className="text-slate-700 dark:text-gray-200">{usData?.nextBusinessDay?.date || '-'}</strong></span>
                        </div>
                    </div>
                </div>

                {/* Footer */}
                <div className="px-6 py-3 border-t border-slate-100 dark:border-gray-800 bg-slate-50/50 dark:bg-gray-800/50 flex justify-end">
                    <button
                        onClick={onClose}
                        className="px-4 py-2 bg-slate-800 hover:bg-slate-900 dark:bg-gray-700 dark:hover:bg-gray-600 text-white text-xs font-bold rounded-xl transition-all"
                    >
                        닫기
                    </button>
                </div>
            </div>
        </div>
    );

    return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : null;
};

export const MarketTickerSlide = ({ collapsed = false }) => {
    const [isConfigured, setIsConfigured] = useState(() => {
        const id = localStorage.getItem('toss_client_id');
        const secret = localStorage.getItem('toss_client_secret');
        return !!(id && id.trim() && secret && secret.trim());
    });

    const [currentSlide, setCurrentSlide] = useState(0);
    const [fxData, setFxData] = useState(null);
    const [krData, setKrData] = useState(null);
    const [usData, setUsData] = useState(null);
    const [isLoading, setIsLoading] = useState(false);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [isPaused, setIsPaused] = useState(false);
    const touchStartX = useRef(0);

    const totalSlides = 3;

    // Toss API 키 등록 여부 감지 (로컬 스토리지 변경 대응)
    useEffect(() => {
        const checkConfig = () => {
            const id = localStorage.getItem('toss_client_id');
            const secret = localStorage.getItem('toss_client_secret');
            setIsConfigured(!!(id && id.trim() && secret && secret.trim()));
        };

        window.addEventListener('storage', checkConfig);
        return () => window.removeEventListener('storage', checkConfig);
    }, []);

    const loadAllMarketData = async () => {
        const id = localStorage.getItem('toss_client_id');
        const secret = localStorage.getItem('toss_client_secret');
        if (!id || !secret || !id.trim() || !secret.trim()) {
            return;
        }

        setIsLoading(true);
        try {
            if (window.fetchTossExchangeRateDetails) {
                const fx = await window.fetchTossExchangeRateDetails();
                if (fx) setFxData(fx);
            }
            if (window.fetchTossMarketCalendar) {
                const kr = await window.fetchTossMarketCalendar('KR');
                if (kr) setKrData(kr);
                const us = await window.fetchTossMarketCalendar('US');
                if (us) setUsData(us);
            }
        } catch (err) {
            console.warn("MarketTickerSlide load error:", err);
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        if (!isConfigured) return;
        loadAllMarketData();
        const timer = setInterval(() => {
            loadAllMarketData();
        }, 60000);
        return () => clearInterval(timer);
    }, [isConfigured]);

    useEffect(() => {
        if (!isConfigured || isPaused) return;
        const slideTimer = setInterval(() => {
            setCurrentSlide((prev) => (prev + 1) % totalSlides);
        }, 5000);
        return () => clearInterval(slideTimer);
    }, [isConfigured, isPaused, totalSlides]);

    // 토스 API 미등록 사용자는 배너 자체를 렌더링하지 않음
    if (!isConfigured) {
        return null;
    }

    const nextSlide = (e) => {
        e?.stopPropagation();
        setCurrentSlide((prev) => (prev + 1) % totalSlides);
    };

    const prevSlide = (e) => {
        e?.stopPropagation();
        setCurrentSlide((prev) => (prev - 1 + totalSlides) % totalSlides);
    };

    const handleTouchStart = (e) => {
        touchStartX.current = e.touches[0].clientX;
    };

    const handleTouchEnd = (e) => {
        const diff = touchStartX.current - e.changedTouches[0].clientX;
        if (diff > 40) nextSlide();
        else if (diff < -40) prevSlide();
    };

    const formatFxChange = () => {
        if (!fxData) return null;
        const bp = Math.abs(Number(fxData.basisPoint) || 0);
        const changeWon = (bp / 10).toFixed(1);
        if (fxData.rateChangeType === 'UP') return <span className="text-rose-500 font-bold font-mono text-[9px] tabular-nums">+{changeWon}</span>;
        if (fxData.rateChangeType === 'DOWN') return <span className="text-blue-500 font-bold font-mono text-[9px] tabular-nums">-{changeWon}</span>;
        return null;
    };

    const fxRateValue = Number(fxData?.rate || localStorage.getItem('asset_last_usd_krw') || 1350).toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    const isAnyMarketOpen = krData?.currentSession === 'REGULAR' || usData?.currentSession === 'REGULAR' || usData?.currentSession === 'PRE' || usData?.currentSession === 'DAY';

    if (collapsed) {
        return (
            <>
                <div className="flex justify-center">
                    <button
                        type="button"
                        onClick={() => setIsModalOpen(true)}
                        title={`USD/KRW ₩${fxRateValue} · 클릭하여 증시/환율 보기`}
                        className="w-10 h-6 rounded-full bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 flex items-center justify-center transition-colors cursor-pointer"
                    >
                        <span className={`w-2 h-2 rounded-full ${isAnyMarketOpen ? 'bg-emerald-500' : 'bg-emerald-500/80'}`} />
                    </button>
                </div>
                <MarketDetailModal
                    isOpen={isModalOpen}
                    onClose={() => setIsModalOpen(false)}
                    fxData={fxData}
                    krData={krData}
                    usData={usData}
                    onRefresh={loadAllMarketData}
                    isLoading={isLoading}
                />
            </>
        );
    }

    return (
        <>
            <div 
                className="bg-slate-50/80 dark:bg-slate-800/70 hover:bg-slate-100/80 dark:hover:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 rounded-xl px-2.5 py-2 transition-colors relative overflow-hidden group select-none cursor-pointer"
                onMouseEnter={() => setIsPaused(true)}
                onMouseLeave={() => setIsPaused(false)}
                onTouchStart={handleTouchStart}
                onTouchEnd={handleTouchEnd}
                onClick={() => setIsModalOpen(true)}
                title="클릭하여 상세 장 운영 · 환율 정보 보기"
            >
                {/* 슬라이드 뷰 (초슬림 고밀도 1~2줄) */}
                {currentSlide === 0 && (
                    <div className="flex items-center justify-between gap-1.5 min-h-[24px]">
                        <div className="flex items-center gap-1.5 min-w-0">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 tracking-tight">USD/KRW</span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                            {formatFxChange()}
                            <span className="text-xs font-black font-mono text-slate-900 dark:text-white tabular-nums">
                                ₩{fxRateValue}
                            </span>
                        </div>
                    </div>
                )}

                {currentSlide === 1 && (
                    <div className="flex items-center justify-between gap-1.5 min-h-[24px]">
                        <div className="flex items-center gap-1.5 min-w-0">
                            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${krData?.currentSession === 'REGULAR' ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'}`} />
                            <span className="text-[10px] font-mono font-black text-blue-600 dark:text-blue-400">KR</span>
                            <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200 truncate">
                                {krData?.sessionLabel || '국내 증시'}
                            </span>
                        </div>
                        <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0 ${
                            krData?.currentSession === 'REGULAR'
                                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                                : 'bg-slate-200/70 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
                        }`}>
                            {krData?.currentSession === 'REGULAR' ? '정규장' : '장마감'}
                        </span>
                    </div>
                )}

                {currentSlide === 2 && (
                    <div className="flex items-center justify-between gap-1.5 min-h-[24px]">
                        <div className="flex items-center gap-1.5 min-w-0">
                            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${usData?.currentSession === 'REGULAR' ? 'bg-emerald-500 animate-pulse' : (usData?.currentSession === 'PRE' || usData?.currentSession === 'DAY') ? 'bg-amber-400' : 'bg-slate-400'}`} />
                            <span className="text-[10px] font-mono font-black text-indigo-600 dark:text-indigo-400">US</span>
                            <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200 truncate">
                                {usData?.sessionLabel || '미국 증시'}
                            </span>
                        </div>
                        <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0 ${
                            usData?.currentSession === 'REGULAR' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300' :
                            usData?.currentSession === 'PRE' ? 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300' :
                            usData?.currentSession === 'DAY' ? 'bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300' :
                            'bg-slate-200/70 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
                        }`}>
                            {usData?.currentSession === 'REGULAR' ? '정규장' : usData?.currentSession === 'PRE' ? '프리장' : usData?.currentSession === 'DAY' ? '데이장' : '장마감'}
                        </span>
                    </div>
                )}

                {/* 호버 시 미니 슬라이드 전환 인디케이터 */}
                <div className="flex items-center justify-between mt-1.5 pt-1 border-t border-slate-200/60 dark:border-slate-700/60">
                    <div className="flex items-center gap-1">
                        {[0, 1, 2].map((idx) => (
                            <button
                                key={idx}
                                type="button"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    setCurrentSlide(idx);
                                }}
                                className={`h-1 rounded-full transition-all cursor-pointer ${
                                    currentSlide === idx ? 'w-3.5 bg-slate-700 dark:bg-slate-300' : 'w-1 bg-slate-300 dark:bg-slate-600'
                                }`}
                            />
                        ))}
                    </div>
                    <div className="flex items-center gap-0.5 text-[10px] text-slate-400">
                        <button type="button" onClick={prevSlide} className="px-1 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer">‹</button>
                        <button type="button" onClick={nextSlide} className="px-1 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer">›</button>
                    </div>
                </div>
            </div>

            {/* 상세 팝업 모달 */}
            <MarketDetailModal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                fxData={fxData}
                krData={krData}
                usData={usData}
                onRefresh={loadAllMarketData}
                isLoading={isLoading}
            />
        </>
    );
};

export default MarketTickerSlide;
