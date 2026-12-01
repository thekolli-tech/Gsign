/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', '"Segoe UI"', 'Roboto', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
      colors: {
        brand: {
          50: '#f5f3ff',   // soft violet tint
          100: '#ede9fe',  // light violet badge bg
          200: '#ddd6fe',
          300: '#c4b5fd',
          400: '#a78bfa',
          500: '#7c3aed',
          600: '#5b13ec',  // GSign primary brand violet from official logo
          700: '#4b05eb',  // Deep logo violet
          800: '#3b04ba',  // Dark logo indigo
          900: '#2b038f',
          950: '#190266',  // Deepest logo indigo (text from BY GENEMAX)
        },
        navy: {
          800: '#1e293b',
          900: '#0f172a',
          950: '#0b0f19',
        }
      },
      boxShadow: {
        'subtle': '0 1px 2px 0 rgba(15, 23, 42, 0.04)',
        'card': '0 4px 20px -4px rgba(15, 23, 42, 0.06), 0 1px 3px 0 rgba(15, 23, 42, 0.04)',
        'glass': '0 10px 32px -8px rgba(15, 23, 42, 0.09), 0 2px 8px -2px rgba(15, 23, 42, 0.04)',
        'glass-lg': '0 24px 48px -12px rgba(15, 23, 42, 0.14), 0 4px 16px -4px rgba(15, 23, 42, 0.06)',
        'dropdown': '0 12px 28px -6px rgba(15, 23, 42, 0.12), 0 4px 10px -4px rgba(15, 23, 42, 0.06)',
        'modal': '0 24px 56px -12px rgba(15, 23, 42, 0.22), 0 8px 20px -6px rgba(15, 23, 42, 0.08)',
      },
      borderRadius: {
        '2xl': '1rem',
        '3xl': '1.375rem',
      },
      backdropBlur: {
        'xs': '4px',
        'glass': '18px',
        'glass-heavy': '26px',
      }
    },
  },
  plugins: [],
}
