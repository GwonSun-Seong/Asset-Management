import React, { useState, useEffect } from 'react';

export default function TaxProfileWizardModal({
    isOpen,
    onClose,
    initialProfile,
    onComplete
}) {
    const [step, setStep] = useState(1);
    const [draft, setDraft] = useState(initialProfile || {});

    useEffect(() => {
        if (isOpen) {
            setStep(1);
            setDraft(initialProfile || {});
        }
    }, [isOpen, initialProfile]);

    if (!isOpen) return null;

    const toggle = (key) => {
        setDraft(prev => ({ ...prev, [key]: !prev[key] }));
    };

    const handleFinish = () => {
        onComplete({ ...draft, wizardCompleted: true, showAllFields: false });
        onClose();
    };

    const CheckTile = ({ checked, onClick, title, desc }) => (
        <button
            type="button"
            onClick={onClick}
            className={`w-full p-3 rounded-xl border text-left transition-all cursor-pointer flex items-start justify-between gap-3 ${
                checked
                    ? 'bg-indigo-50/80 dark:bg-indigo-950/50 border-indigo-400 dark:border-indigo-600'
                    : 'bg-white dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
            }`}
        >
            <div className="min-w-0">
                <div className={`text-xs font-black ${checked ? 'text-indigo-700 dark:text-indigo-300' : 'text-slate-800 dark:text-slate-100'}`}>
                    {title}
                </div>
                {desc && <div className="text-[11px] text-slate-400 mt-0.5 leading-snug">{desc}</div>}
            </div>
            <span className={`w-5 h-5 rounded-md flex items-center justify-center text-[11px] font-black shrink-0 mt-0.5 transition-colors ${
                checked
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-700 text-transparent border border-slate-200 dark:border-slate-600'
            }`}>
                ✓
            </span>
        </button>
    );

    return (
        <div
            className="fixed inset-0 z-[10000] flex items-center justify-center p-3 sm:p-4 bg-slate-950/55 backdrop-blur-[2px] animate-in fade-in duration-150"
            onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
        >
            <div className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150">
                {/* 헤더 */}
                <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                    <div>
                        <div className="flex items-center gap-2">
                            <span className="text-[10px] font-mono font-black px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-300">
                                STEP {step} / 3
                            </span>
                            <h3 className="text-sm font-black text-slate-900 dark:text-white">
                                내 연말정산 맞춤 진단
                            </h3>
                        </div>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                            해당되는 항목만 체크하면 불필요한 입력칸을 모두 숨겨드립니다.
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>
                    </button>
                </div>

                {/* 프로그레스 바 */}
                <div className="w-full h-1 bg-slate-100 dark:bg-slate-800">
                    <div
                        className="h-full bg-indigo-600 transition-all duration-300"
                        style={{ width: `${(step / 3) * 100}%` }}
                    />
                </div>

                {/* 단계별 질문 본문 */}
                <div className="p-5 space-y-4 max-h-[65vh] overflow-y-auto custom-scrollbar">
                    {step === 1 && (
                        <>
                            <div className="space-y-2">
                                <div className="text-xs font-black text-slate-800 dark:text-slate-100">
                                    1. 현재 주거 형태가 어떻게 되시나요?
                                </div>
                                <div className="grid grid-cols-2 gap-2">
                                    {[
                                        { id: 'jeonse', title: '무주택 · 전세', desc: '전세대출 원리금 상환 공제' },
                                        { id: 'rent', title: '무주택 · 월세', desc: '월세액 세액공제 대상' },
                                        { id: 'mortgage', title: '자가 · 주담대', desc: '주택담보대출 이자 공제' },
                                        { id: 'none', title: '해당 없음', desc: '무대출 자가 / 부모님 거주' }
                                    ].map(opt => (
                                        <CheckTile
                                            key={opt.id}
                                            checked={draft.housingType === opt.id}
                                            onClick={() => setDraft(prev => ({
                                                ...prev,
                                                housingType: opt.id,
                                                showHousingSavings: (opt.id === 'jeonse' || opt.id === 'rent') ? true : prev.showHousingSavings
                                            }))}
                                            title={opt.title}
                                            desc={opt.desc}
                                        />
                                    ))}
                                </div>
                                {(draft.housingType === 'jeonse' || draft.housingType === 'rent') && (
                                    <CheckTile
                                        checked={Boolean(draft.showHousingSavings)}
                                        onClick={() => toggle('showHousingSavings')}
                                        title="주택청약종합저축 납입 중"
                                        desc="무주택 세대주 연 300만 한도 40% 공제"
                                    />
                                )}
                            </div>

                            <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                                <div className="text-xs font-black text-slate-800 dark:text-slate-100">
                                    2. 가구 · 부양가족 형태는 어떻게 되시나요?
                                </div>
                                <div className="grid grid-cols-3 gap-2">
                                    {[
                                        { id: 'single', title: '1인 가구', desc: '본인 단독' },
                                        { id: 'couple', title: '부부', desc: '배우자·혼인' },
                                        { id: 'family', title: '자녀·부양가족', desc: '자녀·부모님' }
                                    ].map(opt => (
                                        <CheckTile
                                            key={opt.id}
                                            checked={draft.householdType === opt.id}
                                            onClick={() => setDraft(prev => ({ ...prev, householdType: opt.id }))}
                                            title={opt.title}
                                            desc={opt.desc}
                                        />
                                    ))}
                                </div>
                            </div>
                        </>
                    )}

                    {step === 2 && (
                        <>
                            <div className="space-y-2">
                                <div className="text-xs font-black text-slate-800 dark:text-slate-100">
                                    3. 연금 · 소비 · 감면 중 해당되는 항목을 선택하세요
                                </div>
                                <div className="space-y-2">
                                    <CheckTile
                                        checked={Boolean(draft.showPension)}
                                        onClick={() => toggle('showPension')}
                                        title="연금저축 / IRP 납입 중"
                                        desc="연 최대 900만원 한도 세액공제"
                                    />
                                    <CheckTile
                                        checked={Boolean(draft.showIsaTransfer)}
                                        onClick={() => toggle('showIsaTransfer')}
                                        title="올해 ISA 만기 후 연금계좌 전환"
                                        desc="전환액의 10%(최대 300만) 추가 공제"
                                    />
                                    <CheckTile
                                        checked={Boolean(draft.showMarketTransit)}
                                        onClick={() => toggle('showMarketTransit')}
                                        title="전통시장 · 대중교통 사용액 입력"
                                        desc="40% 공제율 · 추가 한도 적용"
                                    />
                                    <CheckTile
                                        checked={Boolean(draft.showCultureGym)}
                                        onClick={() => toggle('showCultureGym')}
                                        title="도서·공연·헬스장·수영장 이용 (총급여 7천만 이하)"
                                        desc="문화·체육시설 30% 소득공제"
                                    />
                                    <CheckTile
                                        checked={Boolean(draft.showSmeReduction)}
                                        onClick={() => toggle('showSmeReduction')}
                                        title="중소기업 취업자 소득세 감면 대상"
                                        desc="청년 90%(5년) / 60세·장애인·경단녀 70%"
                                    />
                                </div>
                            </div>
                        </>
                    )}

                    {step === 3 && (
                        <>
                            <div className="space-y-2">
                                <div className="text-xs font-black text-slate-800 dark:text-slate-100">
                                    4. 올해 기부한 내역이 있나요? (해당하는 기부만 선택)
                                </div>
                                <div className="grid grid-cols-2 gap-2">
                                    <CheckTile
                                        checked={Boolean(draft.showHometownDonation)}
                                        onClick={() => toggle('showHometownDonation')}
                                        title="고향사랑 기부금"
                                        desc="10만원 이하 전액 세액공제"
                                    />
                                    <CheckTile
                                        checked={Boolean(draft.showPoliticalDonation)}
                                        onClick={() => toggle('showPoliticalDonation')}
                                        title="정치자금 기부금"
                                        desc="10만원 이하 전액 공제"
                                    />
                                    <CheckTile
                                        checked={Boolean(draft.showNonReligiousDonation)}
                                        onClick={() => toggle('showNonReligiousDonation')}
                                        title="일반·공익 기부금"
                                        desc="종교단체 외 법정·지정기부"
                                    />
                                    <CheckTile
                                        checked={Boolean(draft.showReligiousDonation)}
                                        onClick={() => toggle('showReligiousDonation')}
                                        title="종교단체 기부금"
                                        desc="소득금액 10% 한도"
                                    />
                                </div>
                            </div>

                            <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                                <div className="text-xs font-black text-slate-800 dark:text-slate-100">
                                    5. 그 외 해당되는 특별세액 · 기타 공제를 선택하세요
                                </div>
                                <div className="grid grid-cols-2 gap-2">
                                    <CheckTile
                                        checked={Boolean(draft.showInsurance)}
                                        onClick={() => toggle('showInsurance')}
                                        title="일반 보장성보험"
                                        desc="실손·자동차·종신보험 등"
                                    />
                                    <CheckTile
                                        checked={Boolean(draft.showMedical)}
                                        onClick={() => toggle('showMedical')}
                                        title="의료비 지출"
                                        desc="총급여 3% 초과 시 공제"
                                    />
                                    <CheckTile
                                        checked={Boolean(draft.showEducation)}
                                        onClick={() => toggle('showEducation')}
                                        title="교육비 지출"
                                        desc="본인 대학원·자녀 학비 등"
                                    />
                                    <CheckTile
                                        checked={Boolean(draft.showSpecialCare)}
                                        onClick={() => toggle('showSpecialCare')}
                                        title="장애인·중증·경로우대"
                                        desc="장애인보험·추가공제"
                                    />
                                </div>
                                <CheckTile
                                    checked={Boolean(draft.showOtherDeductions)}
                                    onClick={() => toggle('showOtherDeductions')}
                                    title="기타 소득공제 (노란우산·벤처·청년펀드·우리사주)"
                                    desc="해당 상품에 가입·납입한 경우에만 체크"
                                />
                            </div>
                        </>
                    )}
                </div>

                {/* 하단 네비게이션 */}
                <div className="px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 flex items-center justify-between gap-2">
                    {step > 1 ? (
                        <button
                            type="button"
                            onClick={() => setStep(s => s - 1)}
                            className="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 cursor-pointer"
                        >
                            이전
                        </button>
                    ) : (
                        <button
                            type="button"
                            onClick={onClose}
                            className="px-3 py-2 text-xs font-bold text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                        >
                            닫기
                        </button>
                    )}

                    {step < 3 ? (
                        <button
                            type="button"
                            onClick={() => setStep(s => s + 1)}
                            className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black transition-colors cursor-pointer"
                        >
                            다음 →
                        </button>
                    ) : (
                        <button
                            type="button"
                            onClick={handleFinish}
                            className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black shadow-xs transition-colors cursor-pointer"
                        >
                            내 맞춤 화면 적용하기
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
}
