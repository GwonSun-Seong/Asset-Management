import React, { useState, useMemo, useEffect } from 'react';

const SECTOR_LABELS = {
    deposit: '입출금',
    savings: '저축',
    investment: '투자',
    pension: '연금',
    realestate: '부동산',
    car: '자동차',
    misc: '기타',
    loan: '대출(상환)'
};

export default function AccountTransferModal({
    isOpen,
    onClose,
    appData,
    setAppData,
    addToast,
    initialFromKey = null
}) {
    const accounts = useMemo(() => {
        const list = [];
        const assets = appData?.assets || {};
        ['deposit', 'savings', 'investment', 'pension', 'realestate', 'car', 'misc', 'loan'].forEach(sector => {
            (assets[sector] || []).forEach((item, idx) => {
                if (!item || !item.name) return;
                const hasStocks = Array.isArray(item.linkedItems) && item.linkedItems.length > 0;
                const amount = Number(item.amount) || 0;
                const baseAmount = Number(item.baseAmount) || 0;
                list.push({
                    key: `${sector}:${idx}`,
                    sector,
                    idx,
                    id: item.id || `${sector}-${idx}`,
                    name: item.name,
                    sectorLabel: SECTOR_LABELS[sector] || sector,
                    amount,
                    baseAmount,
                    hasStocks,
                    availableCash: hasStocks ? baseAmount : amount,
                    purposeTags: Array.isArray(item.purposeTags) ? item.purposeTags : []
                });
            });
        });
        return list;
    }, [appData?.assets]);

    const sourceAccounts = useMemo(() => accounts.filter(a => a.sector !== 'loan'), [accounts]);

    const [fromKey, setFromKey] = useState('');
    const [toKey, setToKey] = useState('');
    const [transferAmount, setTransferAmount] = useState('');
    const [fromTagIdx, setFromTagIdx] = useState('');
    const [toTagIdx, setToTagIdx] = useState('');

    useEffect(() => {
        if (!isOpen) return;
        const defaultFrom = (initialFromKey && sourceAccounts.some(a => a.key === initialFromKey))
            ? initialFromKey
            : (sourceAccounts[0]?.key || '');
        const defaultTo = accounts.find(a => a.key !== defaultFrom)?.key || '';
        setFromKey(defaultFrom);
        setToKey(defaultTo);
        setTransferAmount('');
        setFromTagIdx('');
        setToTagIdx('');
    }, [isOpen, initialFromKey, sourceAccounts.length]);

    if (!isOpen) return null;

    const fromAcc = accounts.find(a => a.key === fromKey) || null;
    const toAcc = accounts.find(a => a.key === toKey) || null;
    const amtNum = Math.max(0, Number(transferAmount) || 0);
    const isLoanRepay = toAcc?.sector === 'loan';
    const isSameAccount = Boolean(fromKey && toKey && fromKey === toKey);
    const exceedsAvailable = fromAcc ? amtNum > fromAcc.availableCash + 0.0001 : false;
    const canSubmit = Boolean(fromAcc && toAcc && !isSameAccount && amtNum > 0);

    const handleSwap = () => {
        if (!fromAcc || !toAcc || toAcc.sector === 'loan') return;
        setFromKey(toAcc.key);
        setToKey(fromAcc.key);
        setFromTagIdx('');
        setToTagIdx('');
    };

    const handleSubmit = () => {
        if (!canSubmit) return;
        const roundedAmt = Math.round(amtNum * 100) / 100;

        setAppData(prev => {
            const nextAssets = JSON.parse(JSON.stringify(prev.assets || {}));
            const src = nextAssets[fromAcc.sector]?.[fromAcc.idx];
            const dst = nextAssets[toAcc.sector]?.[toAcc.idx];
            if (!src || !dst) return prev;

            // 1. 출금 계좌 차감 (주식 연동 계좌면 예수금 baseAmount도 함께 차감)
            src.amount = Math.max(0, Math.round(((Number(src.amount) || 0) - roundedAmt) * 100) / 100);
            if (Array.isArray(src.linkedItems) && src.linkedItems.length > 0) {
                src.baseAmount = Math.max(0, Math.round(((Number(src.baseAmount) || 0) - roundedAmt) * 100) / 100);
            }
            if (fromTagIdx !== '' && Array.isArray(src.purposeTags) && src.purposeTags[Number(fromTagIdx)]) {
                const t = src.purposeTags[Number(fromTagIdx)];
                t.amount = Math.max(0, Math.round(((Number(t.amount) || 0) - roundedAmt) * 100) / 100);
            }

            // 2. 입금 계좌 반영 (대출이면 원금 차감, 자산이면 증액 + 주식 연동 시 예수금 증액)
            if (toAcc.sector === 'loan') {
                dst.amount = Math.max(0, Math.round(((Number(dst.amount) || 0) - roundedAmt) * 100) / 100);
            } else {
                dst.amount = Math.round(((Number(dst.amount) || 0) + roundedAmt) * 100) / 100;
                if (Array.isArray(dst.linkedItems) && dst.linkedItems.length > 0) {
                    dst.baseAmount = Math.round(((Number(dst.baseAmount) || 0) + roundedAmt) * 100) / 100;
                }
                if (toTagIdx !== '' && Array.isArray(dst.purposeTags) && dst.purposeTags[Number(toTagIdx)]) {
                    const t = dst.purposeTags[Number(toTagIdx)];
                    t.amount = Math.round(((Number(t.amount) || 0) + roundedAmt) * 100) / 100;
                }
            }

            return { ...prev, assets: nextAssets };
        });

        if (addToast) {
            addToast(
                isLoanRepay
                    ? `[${fromAcc.name}] → [${toAcc.name}] ${roundedAmt.toLocaleString()}만원 대출 상환 반영 (Ctrl+Z로 취소 가능)`
                    : `[${fromAcc.name}] → [${toAcc.name}] ${roundedAmt.toLocaleString()}만원 이체 완료 (Ctrl+Z로 취소 가능)`,
                'success'
            );
        }
        onClose();
    };

    const afterFromAmt = fromAcc ? Math.max(0, Math.round((fromAcc.amount - amtNum) * 100) / 100) : 0;
    const afterToAmt = toAcc
        ? (isLoanRepay
            ? Math.max(0, Math.round((toAcc.amount - amtNum) * 100) / 100)
            : Math.round((toAcc.amount + amtNum) * 100) / 100)
        : 0;

    return (
        <div
            className="fixed inset-0 z-[10000] flex items-center justify-center p-3 sm:p-4 bg-slate-950/55 backdrop-blur-[2px] animate-in fade-in duration-150"
            onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
        >
            <div className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150">
                {/* 헤더 */}
                <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                    <div>
                        <h3 className="text-sm font-black text-slate-900 dark:text-white">계좌 간 원클릭 이체</h3>
                        <p className="text-[11px] text-slate-400 mt-0.5">출금·입금(또는 대출 상환)을 한 번에 반영합니다. Ctrl+Z로 즉시 되돌릴 수 있습니다.</p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>
                    </button>
                </div>

                {/* 본문 */}
                <div className="p-5 space-y-4">
                    {/* 출금 -> 입금 계좌 선택 */}
                    <div className="grid grid-cols-1 sm:grid-cols-11 gap-2 items-end">
                        <div className="sm:col-span-5 space-y-1">
                            <label className="text-[10px] font-bold text-slate-400">출금 계좌</label>
                            <select
                                value={fromKey}
                                onChange={(e) => { setFromKey(e.target.value); setFromTagIdx(''); }}
                                className="w-full px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-blue-500"
                            >
                                {sourceAccounts.map(acc => (
                                    <option key={acc.key} value={acc.key}>
                                        [{acc.sectorLabel}] {acc.name} ({acc.availableCash.toLocaleString()}만)
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="sm:col-span-1 flex justify-center pb-0.5">
                            <button
                                type="button"
                                onClick={handleSwap}
                                disabled={!toAcc || toAcc.sector === 'loan'}
                                title="출금/입금 계좌 맞바꾸기"
                                className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-950/60 text-slate-500 hover:text-blue-600 disabled:opacity-30 flex items-center justify-center transition-colors cursor-pointer"
                            >
                                ⇄
                            </button>
                        </div>

                        <div className="sm:col-span-5 space-y-1">
                            <label className="text-[10px] font-bold text-slate-400">입금 계좌 (대출 선택 시 원금 상환)</label>
                            <select
                                value={toKey}
                                onChange={(e) => { setToKey(e.target.value); setToTagIdx(''); }}
                                className="w-full px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-blue-500"
                            >
                                {accounts.map(acc => (
                                    <option key={acc.key} value={acc.key}>
                                        [{acc.sectorLabel}] {acc.name} ({acc.amount.toLocaleString()}만)
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>

                    {/* 이체 금액 입력 + 빠른 증액 버튼 */}
                    <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                            <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300">이체 금액 (만원)</label>
                            {fromAcc && (
                                <span className="text-[10px] font-mono text-slate-400">
                                    {fromAcc.hasStocks ? '출금 가능 예수금' : '현재 잔액'}: <strong className="text-slate-700 dark:text-slate-200">{fromAcc.availableCash.toLocaleString()}만</strong>
                                </span>
                            )}
                        </div>
                        <div className="flex items-center gap-2">
                            <input
                                type="number"
                                min="0"
                                step="0.1"
                                autoFocus
                                value={transferAmount}
                                onChange={(e) => setTransferAmount(e.target.value)}
                                onKeyDown={(e) => { if (e.key === 'Enter' && canSubmit) handleSubmit(); }}
                                placeholder="0"
                                className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-base font-black text-right text-slate-900 dark:text-white tabular-nums outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                            />
                            <span className="text-xs font-bold text-slate-400">만원</span>
                        </div>
                        <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                            {[10, 50, 100, 500].map(add => (
                                <button
                                    key={add}
                                    type="button"
                                    onClick={() => setTransferAmount(prev => String((Number(prev) || 0) + add))}
                                    className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[11px] font-bold text-slate-600 dark:text-slate-300 tabular-nums cursor-pointer"
                                >
                                    +{add}만
                                </button>
                            ))}
                            {fromAcc && fromAcc.availableCash > 0 && (
                                <button
                                    type="button"
                                    onClick={() => setTransferAmount(String(fromAcc.availableCash))}
                                    className="px-2 py-1 rounded-lg bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 text-[11px] font-bold text-blue-600 dark:text-blue-300 cursor-pointer"
                                >
                                    전액
                                </button>
                            )}
                        </div>
                    </div>

                    {/* 꼬리표 연동 옵션 (해당 계좌에 꼬리표가 있을 때만 표시) */}
                    {((fromAcc?.purposeTags?.length || 0) > 0 || (toAcc && !isLoanRepay && (toAcc.purposeTags?.length || 0) > 0)) && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                            {fromAcc?.purposeTags?.length > 0 && (
                                <div className="space-y-1">
                                    <label className="text-[10px] font-bold text-slate-400">출금 꼬리표 연동 (선택)</label>
                                    <select
                                        value={fromTagIdx}
                                        onChange={(e) => setFromTagIdx(e.target.value)}
                                        className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200"
                                    >
                                        <option value="">꼬리표 변경 안 함</option>
                                        {fromAcc.purposeTags.map((t, i) => (
                                            <option key={i} value={i}>{t.label} ({Number(t.amount || 0).toLocaleString()}만)</option>
                                        ))}
                                    </select>
                                </div>
                            )}
                            {toAcc && !isLoanRepay && toAcc.purposeTags?.length > 0 && (
                                <div className="space-y-1">
                                    <label className="text-[10px] font-bold text-slate-400">입금 꼬리표 연동 (선택)</label>
                                    <select
                                        value={toTagIdx}
                                        onChange={(e) => setToTagIdx(e.target.value)}
                                        className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200"
                                    >
                                        <option value="">꼬리표 변경 안 함</option>
                                        {toAcc.purposeTags.map((t, i) => (
                                            <option key={i} value={i}>{t.label} ({Number(t.amount || 0).toLocaleString()}만)</option>
                                        ))}
                                    </select>
                                </div>
                            )}
                        </div>
                    )}

                    {/* 실시간 Before -> After 미리보기 */}
                    {fromAcc && toAcc && !isSameAccount && amtNum > 0 && (
                        <div className={`p-3 rounded-xl border text-xs space-y-1.5 ${
                            exceedsAvailable
                                ? 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800'
                                : 'bg-slate-50/80 dark:bg-slate-800/50 border-slate-200/80 dark:border-slate-700/80'
                        }`}>
                            <div className="flex items-center justify-between tabular-nums">
                                <span className="font-bold text-slate-600 dark:text-slate-300 truncate">{fromAcc.name}</span>
                                <span className="font-mono">
                                    <span className="text-slate-400">{fromAcc.amount.toLocaleString()}만</span>
                                    <span className="mx-1.5 text-slate-300">→</span>
                                    <strong className="text-rose-600 dark:text-rose-400">{afterFromAmt.toLocaleString()}만</strong>
                                </span>
                            </div>
                            <div className="flex items-center justify-between tabular-nums">
                                <span className="font-bold text-slate-600 dark:text-slate-300 truncate">{toAcc.name} {isLoanRepay ? '(원금 차감)' : ''}</span>
                                <span className="font-mono">
                                    <span className="text-slate-400">{toAcc.amount.toLocaleString()}만</span>
                                    <span className="mx-1.5 text-slate-300">→</span>
                                    <strong className="text-emerald-600 dark:text-emerald-400">{afterToAmt.toLocaleString()}만</strong>
                                </span>
                            </div>
                            {exceedsAvailable && (
                                <div className="text-[10px] font-bold text-amber-700 dark:text-amber-300 pt-1">
                                    주의: 출금 가능 금액({fromAcc.availableCash.toLocaleString()}만)을 초과하여 0원으로 하한 처리됩니다.
                                </div>
                            )}
                        </div>
                    )}

                    {isSameAccount && (
                        <div className="text-[11px] font-bold text-rose-500">출금 계좌와 입금 계좌가 동일합니다.</div>
                    )}
                </div>

                {/* 푸터 */}
                <div className="px-5 py-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 flex items-center justify-end gap-2">
                    <button
                        type="button"
                        onClick={onClose}
                        className="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 cursor-pointer"
                    >
                        취소
                    </button>
                    <button
                        type="button"
                        disabled={!canSubmit}
                        onClick={handleSubmit}
                        className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-black shadow-xs transition-colors cursor-pointer"
                    >
                        {isLoanRepay ? '대출 상환 반영' : '이체 반영'}
                    </button>
                </div>
            </div>
        </div>
    );
}
