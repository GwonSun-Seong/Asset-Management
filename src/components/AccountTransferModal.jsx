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

function findBestCounterpartKey(tagLabel, selfKey, accounts, isIncoming) {
    const clean = String(tagLabel || '').toLowerCase().replace(/[^a-z0-9가-힣\s]/g, ' ');
    const tokens = clean.split(/\s+/).filter(t => t.length >= 2 && !['빚', '용도', '예정', '자금', '이체', '상환', '돈'].includes(t));
    const candidates = accounts.filter(a => a.key !== selfKey && (isIncoming ? a.sector !== 'loan' : true));
    if (candidates.length === 0) return isIncoming ? '__EXTERNAL_IN__' : '__EXTERNAL_OUT__';

    let best = null;
    let bestScore = 0;
    candidates.forEach(acc => {
        const nameLower = String(acc.name || '').toLowerCase();
        let score = 0;
        tokens.forEach(tok => {
            if (nameLower.includes(tok)) score += tok.length * 3;
        });
        if (!isIncoming && /대출|빚|상환/.test(tagLabel) && acc.sector === 'loan') score += 4;
        if (/증권|주식|투자|연금|isa/i.test(tagLabel) && (acc.sector === 'investment' || acc.sector === 'pension')) score += 3;
        if (score > bestScore) {
            bestScore = score;
            best = acc;
        }
    });

    if (best) return best.key;
    return isIncoming ? '__EXTERNAL_IN__' : candidates[0].key;
}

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
                    purposeTags: Array.isArray(item.purposeTags) ? item.purposeTags : []
                });
            });
        });
        return list;
    }, [appData]);

    // 전 계좌의 꼬리표(allocate) · 유입표(incoming) 평탄화 목록
    const allTags = useMemo(() => {
        const rows = [];
        accounts.forEach(acc => {
            acc.purposeTags.forEach(tag => {
                const amt = Number(tag?.amount) || 0;
                if (!tag || amt <= 0) return;
                const isIncoming = tag.type === 'incoming';
                rows.push({
                    uid: `${acc.key}::${tag.id || tag.label}`,
                    tagId: tag.id,
                    label: tag.label || '목적 자금',
                    amount: amt,
                    type: isIncoming ? 'incoming' : 'allocate',
                    isIncoming,
                    ownerAccount: acc
                });
            });
        });
        return rows;
    }, [accounts]);

    const [activeTab, setActiveTab] = useState('tags'); // 'tags' | 'manual'
    const [counterpartMap, setCounterpartMap] = useState({});
    const [removeTagAfter, setRemoveTagAfter] = useState(true);

    // 직접 이체용 상태
    const [fromKey, setFromKey] = useState('');
    const [toKey, setToKey] = useState('');
    const [amountInput, setAmountInput] = useState('');

    useEffect(() => {
        if (!isOpen) return;
        setActiveTab(allTags.length > 0 ? 'tags' : 'manual');
        setRemoveTagAfter(true);

        // 각 꼬리표/유입표에 대해 가장 유사한 상대 계좌 자동 추천
        const nextMap = {};
        allTags.forEach(row => {
            nextMap[row.uid] = findBestCounterpartKey(row.label, row.ownerAccount.key, accounts, row.isIncoming);
        });
        setCounterpartMap(nextMap);

        const nonLoans = accounts.filter(a => a.sector !== 'loan');
        const defaultFrom = initialFromKey && accounts.some(a => a.key === initialFromKey)
            ? initialFromKey
            : (nonLoans[0]?.key || accounts[0]?.key || '');
        const defaultTo = accounts.find(a => a.key !== defaultFrom)?.key || '';
        setFromKey(defaultFrom);
        setToKey(defaultTo);
        setAmountInput('');
    }, [isOpen]); // eslint-disable-line react-hooks/exhaustive-deps

    // 핵심 이체 실행기 (단일 setAppData 호출 → Ctrl+Z 1회 원복 보장)
    const runTransfer = ({ srcAcc, dstAcc, amount, removeTagInfo = null, customSummary = '' }) => {
        const amt = Math.round((Number(amount) || 0) * 100) / 100;
        if (amt <= 0) return;

        setAppData(prev => {
            if (!prev?.assets) return prev;
            const nextAssets = {};
            Object.keys(prev.assets).forEach(sk => {
                nextAssets[sk] = Array.isArray(prev.assets[sk]) ? prev.assets[sk].map(item => ({ ...item })) : prev.assets[sk];
            });

            // 1. 출금 계좌 차감
            if (srcAcc && nextAssets[srcAcc.sector]?.[srcAcc.idx]) {
                const src = nextAssets[srcAcc.sector][srcAcc.idx];
                src.amount = Math.max(0, Math.round(((Number(src.amount) || 0) - amt) * 100) / 100);
                if (Array.isArray(src.linkedItems) && src.linkedItems.length > 0) {
                    src.baseAmount = Math.max(0, Math.round(((Number(src.baseAmount) || 0) - amt) * 100) / 100);
                }
            }

            // 2. 입금 계좌 가산 (대출이면 원금 상환 차감)
            if (dstAcc && nextAssets[dstAcc.sector]?.[dstAcc.idx]) {
                const dst = nextAssets[dstAcc.sector][dstAcc.idx];
                if (dstAcc.sector === 'loan') {
                    dst.amount = Math.max(0, Math.round(((Number(dst.amount) || 0) - amt) * 100) / 100);
                } else {
                    dst.amount = Math.round(((Number(dst.amount) || 0) + amt) * 100) / 100;
                    if (Array.isArray(dst.linkedItems) && dst.linkedItems.length > 0) {
                        dst.baseAmount = Math.round(((Number(dst.baseAmount) || 0) + amt) * 100) / 100;
                    }
                }
            }

            // 3. 정산된 꼬리표/유입표 자동 삭제
            if (removeTagInfo && removeTagAfter) {
                const ownerList = nextAssets[removeTagInfo.sector];
                if (ownerList?.[removeTagInfo.idx]) {
                    const owner = ownerList[removeTagInfo.idx];
                    const tags = Array.isArray(owner.purposeTags) ? owner.purposeTags : [];
                    owner.purposeTags = tags.filter(t =>
                        removeTagInfo.tagId ? t.id !== removeTagInfo.tagId : t.label !== removeTagInfo.label
                    );
                }
            }

            return { ...prev, assets: nextAssets };
        });

        if (addToast) {
            addToast(customSummary || `이체 완료 (${amt.toLocaleString()}만 · Ctrl+Z로 취소 가능)`, 'success');
        }
    };

    const handleExecuteTagRow = (row) => {
        const counterpartKey = counterpartMap[row.uid];
        const counterpartAcc = accounts.find(a => a.key === counterpartKey) || null;

        let srcAcc = null;
        let dstAcc = null;
        let msg = '';

        if (row.isIncoming) {
            // 유입표: 상대 계좌(또는 외부) -> 현재 계좌
            dstAcc = row.ownerAccount;
            if (counterpartKey === '__EXTERNAL_IN__') {
                srcAcc = null;
                msg = `[${row.label}] 외부 유입 → ${dstAcc.name} +${row.amount.toLocaleString()}만 반영 (Ctrl+Z 취소)`;
            } else {
                srcAcc = counterpartAcc;
                msg = `[${row.label}] ${srcAcc?.name || '출금'} → ${dstAcc.name} ${row.amount.toLocaleString()}만 이체 완료`;
            }
        } else {
            // 꼬리표(용처): 현재 계좌 -> 상대 계좌(또는 대출 상환 / 외부 지출)
            srcAcc = row.ownerAccount;
            if (counterpartKey === '__EXTERNAL_OUT__') {
                dstAcc = null;
                msg = `[${row.label}] ${srcAcc.name}에서 외부 지출 -${row.amount.toLocaleString()}만 반영 (Ctrl+Z 취소)`;
            } else {
                dstAcc = counterpartAcc;
                const actionWord = dstAcc?.sector === 'loan' ? '원금 상환' : '이체';
                msg = `[${row.label}] ${srcAcc.name} → ${dstAcc?.name || '입금'} ${row.amount.toLocaleString()}만 ${actionWord} 완료`;
            }
        }

        runTransfer({
            srcAcc,
            dstAcc,
            amount: row.amount,
            removeTagInfo: {
                sector: row.ownerAccount.sector,
                idx: row.ownerAccount.idx,
                tagId: row.tagId,
                label: row.label
            },
            customSummary: msg
        });
    };

    const fromAcc = useMemo(() => accounts.find(a => a.key === fromKey) || null, [accounts, fromKey]);
    const toAcc = useMemo(() => accounts.find(a => a.key === toKey) || null, [accounts, toKey]);
    const transferAmt = Math.max(0, Number(amountInput) || 0);
    const canManualTransfer = Boolean(fromAcc && toAcc && fromAcc.key !== toAcc.key && transferAmt > 0);

    const handleManualExecute = () => {
        if (!canManualTransfer) return;
        const actionWord = toAcc.sector === 'loan' ? '대출 원금 상환' : '이체';
        runTransfer({
            srcAcc: fromAcc,
            dstAcc: toAcc,
            amount: transferAmt,
            customSummary: `${fromAcc.name} → ${toAcc.name} ${transferAmt.toLocaleString()}만 ${actionWord} 완료 (Ctrl+Z 취소)`
        });
        onClose();
    };

    if (!isOpen) return null;

    return (
        <div
            className="fixed inset-0 z-[120] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-150"
            onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
        >
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl w-full max-w-2xl max-h-[88vh] flex flex-col overflow-hidden">
                {/* 헤더 */}
                <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                    <div>
                        <h2 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                            <span>⇄</span>
                            <span>계좌 이체 · 꼬리표 원클릭 정산</span>
                        </h2>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                            등록된 꼬리표·유입표를 원클릭으로 실제 이체(또는 대출 상환)하고 꼬리표까지 한 번에 정리합니다.
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                        ✕
                    </button>
                </div>

                {/* 탭 전환 */}
                <div className="px-5 pt-3 flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-xs font-bold">
                        <button
                            type="button"
                            onClick={() => setActiveTab('tags')}
                            className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${
                                activeTab === 'tags'
                                    ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-400 shadow-2xs'
                                    : 'text-slate-500 dark:text-slate-400'
                            }`}
                        >
                            <span>🏷️</span>
                            <span>꼬리표 · 유입표 원클릭 ({allTags.length})</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => setActiveTab('manual')}
                            className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${
                                activeTab === 'manual'
                                    ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-400 shadow-2xs'
                                    : 'text-slate-500 dark:text-slate-400'
                            }`}
                        >
                            <span>⇄</span>
                            <span>직접 계좌 지정</span>
                        </button>
                    </div>

                    {activeTab === 'tags' && allTags.length > 0 && (
                        <label className="flex items-center gap-1.5 text-[11px] font-bold text-slate-600 dark:text-slate-300 cursor-pointer select-none">
                            <input
                                type="checkbox"
                                checked={removeTagAfter}
                                onChange={(e) => setRemoveTagAfter(e.target.checked)}
                                className="rounded border-slate-300 text-blue-600"
                            />
                            <span>이체 후 꼬리표 자동 삭제</span>
                        </label>
                    )}
                </div>

                {/* 본문 */}
                <div className="p-5 overflow-y-auto flex-1 space-y-3">
                    {activeTab === 'tags' ? (
                        allTags.length === 0 ? (
                            <div className="py-12 text-center space-y-2 bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-dashed border-slate-200 dark:border-slate-700">
                                <div className="text-sm font-black text-slate-600 dark:text-slate-300">등록된 꼬리표 · 유입표가 없습니다</div>
                                <p className="text-xs text-slate-400">
                                    계좌 카드에서 꼬리표(용처)나 유입표를 추가하면 여기서 원클릭으로 이체할 수 있습니다.
                                </p>
                                <button
                                    type="button"
                                    onClick={() => setActiveTab('manual')}
                                    className="mt-2 px-3.5 py-1.5 rounded-xl bg-blue-600 text-white text-xs font-bold cursor-pointer"
                                >
                                    직접 계좌 지정으로 이동 →
                                </button>
                            </div>
                        ) : (
                            <div className="space-y-2.5">
                                {allTags.map(row => {
                                    const selectedCp = counterpartMap[row.uid] || (row.isIncoming ? '__EXTERNAL_IN__' : '__EXTERNAL_OUT__');
                                    const cpOptions = accounts.filter(a => a.key !== row.ownerAccount.key && (row.isIncoming ? a.sector !== 'loan' : true));
                                    return (
                                        <div
                                            key={row.uid}
                                            className={`p-3.5 rounded-2xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                                                row.isIncoming
                                                    ? 'bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800/60'
                                                    : 'bg-slate-50/80 dark:bg-slate-800/50 border-slate-200/80 dark:border-slate-700/70'
                                            }`}
                                        >
                                            <div className="space-y-1.5 flex-1 min-w-0">
                                                <div className="flex items-center gap-2 flex-wrap">
                                                    <span className={`px-2 py-0.5 rounded-md text-[10px] font-black ${
                                                        row.isIncoming
                                                            ? 'bg-emerald-600 text-white'
                                                            : 'bg-blue-600 text-white'
                                                    }`}>
                                                        {row.isIncoming ? '유입표 +' : '꼬리표'}
                                                    </span>
                                                    <span className="font-black text-sm text-slate-900 dark:text-white truncate">{row.label}</span>
                                                    <span className="font-black text-sm text-blue-600 dark:text-blue-400 tabular-nums">
                                                        {row.amount.toLocaleString()}만원
                                                    </span>
                                                </div>

                                                <div className="flex items-center gap-1.5 flex-wrap text-xs">
                                                    {row.isIncoming ? (
                                                        <>
                                                            <select
                                                                value={selectedCp}
                                                                onChange={(e) => setCounterpartMap(prev => ({ ...prev, [row.uid]: e.target.value }))}
                                                                className="px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100 max-w-[200px]"
                                                            >
                                                                <option value="__EXTERNAL_IN__">외부 유입 (잔액만 +증가)</option>
                                                                {cpOptions.map(acc => (
                                                                    <option key={acc.key} value={acc.key}>
                                                                        [{acc.sectorLabel}] {acc.name} ({acc.amount.toLocaleString()}만)
                                                                    </option>
                                                                ))}
                                                            </select>
                                                            <span className="font-black text-emerald-600">→</span>
                                                            <span className="font-bold text-slate-800 dark:text-slate-200 px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800">
                                                                {row.ownerAccount.name}
                                                            </span>
                                                        </>
                                                    ) : (
                                                        <>
                                                            <span className="font-bold text-slate-800 dark:text-slate-200 px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                                                                {row.ownerAccount.name}
                                                            </span>
                                                            <span className="font-black text-blue-600">→</span>
                                                            <select
                                                                value={selectedCp}
                                                                onChange={(e) => setCounterpartMap(prev => ({ ...prev, [row.uid]: e.target.value }))}
                                                                className="px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100 max-w-[210px]"
                                                            >
                                                                {cpOptions.map(acc => (
                                                                    <option key={acc.key} value={acc.key}>
                                                                        [{acc.sectorLabel}] {acc.name} ({acc.amount.toLocaleString()}만)
                                                                    </option>
                                                                ))}
                                                                <option value="__EXTERNAL_OUT__">외부 지출 (잔액만 -차감)</option>
                                                            </select>
                                                        </>
                                                    )}
                                                </div>
                                            </div>

                                            <button
                                                type="button"
                                                onClick={() => handleExecuteTagRow(row)}
                                                className={`px-4 py-2 rounded-xl text-xs font-black text-white shadow-xs transition-all active:scale-95 cursor-pointer shrink-0 ${
                                                    row.isIncoming
                                                        ? 'bg-emerald-600 hover:bg-emerald-700'
                                                        : 'bg-blue-600 hover:bg-blue-700'
                                                }`}
                                            >
                                                원클릭 이체
                                            </button>
                                        </div>
                                    );
                                })}
                            </div>
                        )
                    ) : (
                        <div className="space-y-4">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-1">출금 계좌</label>
                                    <select
                                        value={fromKey}
                                        onChange={(e) => setFromKey(e.target.value)}
                                        className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white"
                                    >
                                        {accounts.filter(a => a.sector !== 'loan').map(acc => (
                                            <option key={acc.key} value={acc.key}>
                                                [{acc.sectorLabel}] {acc.name} ({acc.amount.toLocaleString()}만)
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-1">입금 계좌 (대출 선택 시 상환)</label>
                                    <select
                                        value={toKey}
                                        onChange={(e) => setToKey(e.target.value)}
                                        className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white"
                                    >
                                        {accounts.filter(a => a.key !== fromKey).map(acc => (
                                            <option key={acc.key} value={acc.key}>
                                                [{acc.sectorLabel}] {acc.name} ({acc.amount.toLocaleString()}만)
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            <div>
                                <div className="flex items-center justify-between mb-1">
                                    <label className="text-xs font-bold text-slate-500 dark:text-slate-400">이체 금액 (만원)</label>
                                    <div className="flex items-center gap-1">
                                        {[10, 50, 100, 500].map(v => (
                                            <button
                                                key={v}
                                                type="button"
                                                onClick={() => setAmountInput(String((Number(amountInput) || 0) + v))}
                                                className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-600 dark:text-slate-300 hover:bg-blue-50 cursor-pointer"
                                            >
                                                +{v}만
                                            </button>
                                        ))}
                                        {fromAcc && (
                                            <button
                                                type="button"
                                                onClick={() => setAmountInput(String(fromAcc.hasStocks ? fromAcc.baseAmount : fromAcc.amount))}
                                                className="px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/50 text-[10px] font-black text-blue-600 dark:text-blue-400 cursor-pointer"
                                            >
                                                전액
                                            </button>
                                        )}
                                    </div>
                                </div>
                                <input
                                    type="number"
                                    min="0"
                                    step="any"
                                    placeholder="이체할 금액 (만원)"
                                    value={amountInput}
                                    onChange={(e) => setAmountInput(e.target.value)}
                                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-black text-slate-900 dark:text-white tabular-nums"
                                />
                            </div>

                            <div className="flex justify-end">
                                <button
                                    type="button"
                                    disabled={!canManualTransfer}
                                    onClick={handleManualExecute}
                                    className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white text-xs font-black shadow-sm cursor-pointer"
                                >
                                    {toAcc?.sector === 'loan' ? '대출 원금 상환 실행' : '이체 실행'}
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
