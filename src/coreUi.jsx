import React from 'react';
const { useEffect } = React;

window.TooltipGuide = ({ tip, preferredPosition = 'auto' }) => {
    const [isHovered, setIsHovered] = React.useState(false);
    const [placement, setPlacement] = React.useState('top');
    const triggerRef = React.useRef(null);

    const handleMouseEnter = () => {
        if (triggerRef.current) {
            const rect = triggerRef.current.getBoundingClientRect();
            if (preferredPosition === 'bottom' || rect.top < 110) {
                setPlacement('bottom');
            } else if (preferredPosition === 'top') {
                setPlacement('top');
            } else {
                setPlacement(rect.top < 130 ? 'bottom' : 'top');
            }
        }
        setIsHovered(true);
    };

    return (
        <span
            ref={triggerRef}
            className="group relative inline-block ml-1 align-middle"
            onMouseEnter={handleMouseEnter}
            onMouseLeave={() => setIsHovered(false)}
        >
            <svg className="w-4 h-4 text-gray-400 cursor-help hover:text-blue-500 transition-colors" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <span
                className={`absolute left-1/2 transform -translate-x-1/2 w-56 p-2.5 bg-gray-800/95 backdrop-blur text-white text-xs rounded-lg shadow-xl transition-all duration-150 pointer-events-none z-[200] text-center leading-relaxed border border-gray-700 font-normal ${
                    isHovered ? 'opacity-100 scale-100' : 'opacity-0 scale-95'
                } ${
                    placement === 'bottom' ? 'top-full mt-2' : 'bottom-full mb-2'
                }`}
            >
                {tip}
                <span
                    className={`absolute left-1/2 transform -translate-x-1/2 border-4 border-transparent ${
                        placement === 'bottom' ? 'bottom-full border-b-gray-800/95' : 'top-full border-t-gray-800/95'
                    }`}
                ></span>
            </span>
        </span>
    );
};

window.Toast = ({ message, type, onClose }) => {
    useEffect(() => {
        const timer = setTimeout(onClose, 3000);
        return () => clearTimeout(timer);
    }, [onClose]);

    const colors = {
        success: 'bg-green-500',
        error: 'bg-red-500',
        info: 'bg-gray-800'
    };

    return (
        <div className={`${colors[type] || colors.info} text-white px-4 py-3 rounded-lg shadow-lg flex items-center gap-3 min-w-[300px] animate-toast pointer-events-auto mb-2`}>
            <span className="flex-1 text-sm font-medium">{message}</span>
            <button onClick={onClose} className="opacity-70 hover:opacity-100 cursor-pointer">✕</button>
        </div>
    );
};

window.ErrorBoundary = class ErrorBoundary extends React.Component {
    constructor(props) {
        super(props);
        this.state = { hasError: false, error: null };
    }

    static getDerivedStateFromError(error) {
        return { hasError: true, error };
    }

    componentDidCatch(error, errorInfo) {
        console.error('Error caught by boundary:', error, errorInfo);
    }

    render() {
        if (this.state.hasError) {
            return (
                <div className="min-h-screen bg-red-50 flex flex-col items-center justify-center gap-4 p-4 text-red-800">
                    <div className="text-center max-w-md bg-white p-8 rounded-lg shadow-lg border border-red-200">
                        <h2 className="text-2xl font-bold mb-2">앗, 문제가 발생했습니다!</h2>
                        <p className="text-sm mb-4 text-gray-600">컴포넌트를 렌더링하는 중 오류가 발생했습니다. 잠시 후 다시 시도해주세요.</p>
                        <button
                            onClick={() => this.setState({ hasError: false, error: null })}
                            className="px-4 py-2 bg-red-500 text-white rounded hover:bg-red-600 transition-colors"
                        >
                            다시 시도
                        </button>
                    </div>
                    {this.state.error && (
                        <details className="text-gray-600 text-xs max-w-md">
                            <summary className="cursor-pointer">Error details</summary>
                            <pre className="mt-2 p-2 bg-red-900/20 rounded overflow-auto">
                                {this.state.error.message}
                            </pre>
                        </details>
                    )}
                </div>
            );
        }

        return this.props.children;
    }
};
