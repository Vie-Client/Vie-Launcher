/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        base: '#09090C',
        chrome: '#0E0E13',
        surface: '#15151C',
        'surface-hover': '#1D1D26',
        well: '#0B0B10',
        line: {
          subtle: '#1E1E27',
          DEFAULT: '#282834',
          strong: '#3A3A4A',
        },
        ink: {
          primary: '#F5F5F7',
          secondary: '#A1A1AA',
          muted: '#6E6E77',
        },
        crimson: {
          DEFAULT: '#DC2626',
          hover: '#EA3333',
          soft: 'rgba(220, 38, 38, 0.14)',
        },
        bronze: {
          DEFAULT: '#D4A94E',
          bright: '#E8C574',
          soft: 'rgba(212, 169, 78, 0.12)',
        },
        jade: {
          DEFAULT: '#30D158',
          soft: 'rgba(48, 209, 88, 0.14)',
        },
      },
      fontFamily: {
        sans: ['"Be Vietnam Pro"', '-apple-system', 'Inter', '"Segoe UI"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'Consolas', 'ui-monospace', 'monospace'],
      },
    },
  },
  plugins: [],
};
