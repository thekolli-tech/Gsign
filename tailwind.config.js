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
          50: '#FFF9FB',   // Washi blush cream
          100: '#FFEFF5',  // Soft Sakura mist
          200: '#FADADD',  // Classic Sakura petal pink
          300: '#F7B9C4',  // Soft cherry blossom
          400: '#F291A3',  // Warm sakura rose
          500: '#E86F87',  // Cute sakura coral-pink
          600: '#E25B76',  // Primary sakura accent
          700: '#C9425F',  // Deep cherry blossom
          800: '#9E2F49',  // Plum-rose
          900: '#6E2034',  // Dark sakura bark
          950: '#3D101C',
        },
        violet: {
          50: '#FFF9FB',
          100: '#FFEFF5',
          200: '#FADADD',
          300: '#F7B9C4',
          400: '#F291A3',
          500: '#E86F87',
          600: '#E25B76',
          700: '#C9425F',
          800: '#9E2F49',
          900: '#6E2034',
          950: '#3D101C',
        },
        purple: {
          50: '#FFF9FB',
          100: '#FFEFF5',
          200: '#FADADD',
          300: '#F7B9C4',
          400: '#F291A3',
          500: '#E86F87',
          600: '#E25B76',
          700: '#C9425F',
          800: '#9E2F49',
          900: '#6E2034',
          950: '#3D101C',
        },
        fuchsia: {
          50: '#FFF9FB',
          100: '#FFEFF5',
          200: '#FADADD',
          300: '#F7B9C4',
          400: '#F291A3',
          500: '#E86F87',
          600: '#E25B76',
          700: '#C9425F',
          800: '#9E2F49',
          900: '#6E2034',
          950: '#3D101C',
        },
        indigo: {
          50: '#FFF9FB',
          100: '#FFEFF5',
          200: '#FADADD',
          300: '#F7B9C4',
          400: '#F291A3',
          500: '#E86F87',
          600: '#E25B76',
          700: '#C9425F',
          800: '#9E2F49',
          900: '#6E2034',
          950: '#3D101C',
        },
        navy: {
          800: '#2B2126',
          900: '#1F1720',
          950: '#140E13',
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
