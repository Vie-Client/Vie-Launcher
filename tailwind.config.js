/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        base: '#0A0A0D',
        chrome: '#0F0F13',
        surface: '#141419',
        'surface-hover': '#1B1B22',
        well: '#0B0B0F',
        line: {
          subtle: '#1E1E26',
          DEFAULT: '#282832',
          strong: '#3A3A47',
        },
        ink: {
          primary: '#F4F4F6',
          secondary: '#9A9AA6',
          muted: '#6A6A76',
        },
        crimson: {
          DEFAULT: '#D92626',
          hover: '#EA3535',
          soft: 'rgba(217, 38, 38, 0.14)',
        },
        bronze: {
          DEFAULT: '#D4A94E',
          bright: '#E8C574',
          soft: 'rgba(212, 169, 78, 0.12)',
        },
        jade: {
          DEFAULT: '#10B981',
          soft: 'rgba(16, 185, 129, 0.14)',
        },
      },
      fontFamily: {
        sans: ['"Be Vietnam Pro"', 'Inter', '"Segoe UI"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'Consolas', 'ui-monospace', 'monospace'],
      },
    },
  },
  plugins: [],
};
