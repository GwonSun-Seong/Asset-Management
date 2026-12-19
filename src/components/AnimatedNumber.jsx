import React, { useEffect, useRef, useState } from 'react';

/**
 * 핵심 KPI 숫자 롤링 카운트업 컴포넌트
 * - 초기 마운트 시에는 즉시 표시 (불필요한 로딩 출렁임 방지)
 * - 값 변경 시에만 360ms ease-out cubic으로 부드럽게 롤링
 * - 프라이빗/비율 마스킹 모드(displayMode !== 'amount')에서는 즉시 포맷값 출력
 */
export default function AnimatedNumber({
    value,
    displayMode = 'amount',
    formatFn,
    duration = 360,
    prefix = '',
    suffix = ''
}) {
    const numericTarget = Number(value) || 0;
    const [displayVal, setDisplayVal] = useState(numericTarget);
    const prevValRef = useRef(numericTarget);
    const rafRef = useRef(null);

    useEffect(() => {
        if (displayMode !== 'amount') {
            prevValRef.current = numericTarget;
            setDisplayVal(numericTarget);
            return;
        }

        const startVal = prevValRef.current;
        const diff = numericTarget - startVal;
        if (Math.abs(diff) < 0.01) {
            prevValRef.current = numericTarget;
            setDisplayVal(numericTarget);
            return;
        }

        const startTime = performance.now();
        const step = (now) => {
            const elapsed = now - startTime;
            const progress = Math.min(1, elapsed / duration);
            const eased = 1 - Math.pow(1 - progress, 3); // easeOutCubic
            const current = startVal + diff * eased;
            setDisplayVal(progress < 1 ? current : numericTarget);
            if (progress < 1) {
                rafRef.current = requestAnimationFrame(step);
            } else {
                prevValRef.current = numericTarget;
            }
        };

        rafRef.current = requestAnimationFrame(step);
        return () => {
            if (rafRef.current) cancelAnimationFrame(rafRef.current);
            prevValRef.current = numericTarget;
        };
    }, [numericTarget, displayMode, duration]);

    const formatter = formatFn || window.formatNumber || ((n) => Math.round(Number(n) || 0).toLocaleString());
    const formatted = formatter(displayMode === 'amount' ? displayVal : numericTarget, displayMode);

    return (
        <>
            {prefix}{formatted}{suffix}
        </>
    );
}
