const c = (v) => `rgb(var(--${v}) / <alpha-value>)`;

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: { bg: c('bg'), card: c('card'), ink: c('ink'), muted: c('muted'), line: c('line'), accent: c('accent') },
      fontFamily: { sans: ['Figtree', 'ui-sans-serif', 'system-ui', 'sans-serif'] },
      boxShadow: {
        soft: '0 1px 2px rgb(var(--ink) / 0.05), 0 12px 28px -14px rgb(var(--ink) / 0.18)',
      },
    },
  },
  plugins: [],
};
