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
          50: '#EFFBFC',   // Airy Peacock Turquoise tint
          100: '#D9F3F5',  // Soft Teal mist
          200: '#AEE4E8',
          300: '#40B5BC',  // Peacock Turquoise
          400: '#5E68F7',
          500: '#473DF6',  // Peacock Royal Blue
          600: '#473DF6',
          700: '#352CD4',
          800: '#231D96',
          900: '#102938',
          950: '#061E28',  // Deep Peacock Midnight
        },
        violet: {
          50: '#EFFBFC',
          100: '#D9F3F5',
          200: '#AEE4E8',
          300: '#40B5BC',
          400: '#5E68F7',
          500: '#473DF6',
          600: '#473DF6',
          700: '#352CD4',
          800: '#231D96',
          900: '#102938',
          950: '#061E28',
        },
        purple: {
          50: '#F4F2F7',
          100: '#E6E1EE',
          200: '#C8BED8',
          300: '#86759F',  // Peacock Plum-Slate
          400: '#6D5C8A',
          500: '#473DF6',
          600: '#40B5BC',  // Peacock Turquoise gradient pair
          700: '#3B8842',  // Peacock Emerald
          800: '#1B4938',
          900: '#0D2C3A',
          950: '#061E28',
        },
        fuchsia: {
          50: '#EFFBFC',
          100: '#D9F3F5',
          200: '#AEE4E8',
          300: '#40B5BC',
          400: '#86759F',
          500: '#473DF6',
          600: '#3B8842',
          700: '#2D6A33',
          800: '#102938',
          900: '#0A222D',
          950: '#061E28',
        },
        indigo: {
          50: '#EFFBFC',
          100: '#D9F3F5',
          200: '#AEE4E8',
          300: '#40B5BC',
          400: '#5E68F7',
          500: '#473DF6',
          600: '#473DF6',
          700: '#352CD4',
          800: '#231D96',
          900: '#102938',
          950: '#061E28',
        },
        navy: {
          800: '#0D2C3A',
          900: '#061E28',
          950: '#04131A',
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
