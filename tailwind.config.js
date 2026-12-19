/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    './index.html',
    './src/**/*.{js,jsx,ts,tsx}',
  ],
  theme: {
    extend: {
      spacing: {
        13: '3.25rem',
        18: '4.5rem',
      },
      boxShadow: {
        '2xs': '0 1px 1px 0 rgb(0 0 0 / 0.03)',
        xs: '0 1px 2px 0 rgb(0 0 0 / 0.05)',
      },
      scale: {
        98: '.98',
      },
      opacity: {
        62: '0.62',
        68: '0.68',
      },
      colors: {
        slate: {
          55: '#f5f7fa',
        },
        deposit: { 50: '#eff6ff', 500: '#3b82f6', 600: '#2563eb', start: '#60a5fa', end: '#3b82f6', darkStart: '#2563eb', darkEnd: '#1e40af' },
        savings: { 50: '#ecfdf5', 500: '#10b981', 600: '#059669', start: '#34d399', end: '#10b981', darkStart: '#10b981', darkEnd: '#047857' },
        investment: { 50: '#fff7ed', 500: '#f97316', 600: '#ea580c', start: '#fb923c', end: '#f97316', darkStart: '#ea580c', darkEnd: '#9a3412' },
        pension: { 50: '#faf5ff', 500: '#a855f7', 600: '#9333ea', start: '#c084fc', end: '#a855f7', darkStart: '#9333ea', darkEnd: '#6b21a8' },
        realestate: { 50: '#fef7f0', 500: '#f59e0b', 600: '#d97706', start: '#fbbf24', end: '#f59e0b', darkStart: '#d97706', darkEnd: '#92400e' },
        car: { 50: '#ecfeff', 500: '#06b6d4', 600: '#0891b2', start: '#22d3ee', end: '#0891b2', darkStart: '#0891b2', darkEnd: '#155e75' },
        loan: { 50: '#fff1f2', 500: '#f43f5e', 600: '#e11d48', start: '#fb7185', end: '#f43f5e', darkStart: '#e11d48', darkEnd: '#9f1239' },
        misc: { 50: '#eef2ff', 500: '#6366f1', 600: '#4f46e5', start: '#818cf8', end: '#6366f1', darkStart: '#4f46e5', darkEnd: '#3730a3' },
      },
      fontFamily: {
        sans: ['Pretendard', '-apple-system', 'BlinkMacSystemFont', 'system-ui', 'Roboto', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
