import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from 'tailwindcss';
import autoprefixer from 'autoprefixer';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const tailwindConfig = {
  darkMode: 'class',
  content: [
    path.resolve(__dirname, 'index.html'),
    path.resolve(__dirname, 'src/**/*.{js,ts,jsx,tsx}'),
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Inter"', '"Plus Jakarta Sans"', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'sans-serif'],
        display: ['"Plus Jakarta Sans"', '"Inter"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      colors: {
        amazon: {
          nav: '#131921',
          subnav: '#232F3E',
          slate: '#37475A',
          canvas: '#EAEDED',
          card: '#FFFFFF',
          darkCanvas: '#0F141B',
          darkCard: '#18202B',
          gold: '#FFD814',
          goldHover: '#F7CA00',
          amber: '#FF9900',
          amberHover: '#F08804',
          teal: '#007185',
          crimson: '#CC0C39',
        },
        navy: {
          50: '#F3F4F6',
          100: '#EAEDED',
          700: '#37475A',
          800: '#232F3E',
          900: '#131921',
          950: '#0F141B',
        },
        brand: {
          50: '#FFFBEB',
          100: '#FEF3C7',
          200: '#FDE68A',
          300: '#FEBD69',
          400: '#FBBF24',
          500: '#FF9900',
          600: '#E47911',
          700: '#B45309',
          800: '#92400E',
          900: '#78350F',
          950: '#451A03',
        },
      },
      boxShadow: {
        'card': '0 1px 2px rgba(15, 17, 17, 0.06), 0 1px 3px rgba(15, 17, 17, 0.04)',
        'card-hover': '0 4px 12px rgba(15, 17, 17, 0.10), 0 2px 4px rgba(15, 17, 17, 0.06)',
        'popover': '0 10px 25px -3px rgba(15, 17, 17, 0.18), 0 4px 6px -2px rgba(15, 17, 17, 0.08)',
      },
    },
  },
  plugins: [],
};

export default defineConfig({
  plugins: [react()],
  css: {
    postcss: {
      plugins: [tailwindcss(tailwindConfig), autoprefixer()],
    },
  },
  server: {
    port: 5173,
    open: false,
  },
  test: {
    environment: 'jsdom',
    setupFiles: './src/test/setup.js',
    globals: true,
  },
});
