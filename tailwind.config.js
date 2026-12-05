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
        sans: ['"Plus Jakarta Sans"', 'Inter', '-apple-system', 'BlinkMacSystemFont', '"Segoe UI"', 'Roboto', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
      colors: {
        brand: {
          50: '#FDF5F7',   // Soft blush tint
          100: '#F6D5DC',  // Palette 1: Soft Rose Blush
          200: '#E8A8B8',  // Palette 2: Dusty Rose
          300: '#D9899C',
          400: '#C86B82',  // Palette 3: Light Burgundy / Muted Rose
          500: '#B04D65',  // Lighter Burgundy
          600: '#9E3F55',  // Primary Lighter Burgundy
          700: '#7A1E33',  // Palette 4: Classic Burgundy
          800: '#5C1827',
          900: '#3D1E23',
          950: '#2B1B1E',  // Palette 5: Deep Espresso Burgundy
        },
        violet: {
          50: '#FDF5F7',
          100: '#F6D5DC',
          200: '#E8A8B8',
          300: '#D9899C',
          400: '#C86B82',
          500: '#B04D65',
          600: '#9E3F55',
          700: '#7A1E33',
          800: '#5C1827',
          900: '#3D1E23',
          950: '#2B1B1E',
        },
        purple: {
          50: '#FDF5F7',
          100: '#F6D5DC',
          200: '#E8A8B8',
          300: '#D9899C',
          400: '#C86B82',
          500: '#B04D65',
          600: '#9E3F55',
          700: '#7A1E33',
          800: '#5C1827',
          900: '#3D1E23',
          950: '#2B1B1E',
        },
        fuchsia: {
          50: '#FDF5F7',
          100: '#F6D5DC',
          200: '#E8A8B8',
          300: '#D9899C',
          400: '#C86B82',
          500: '#B04D65',
          600: '#9E3F55',
          700: '#7A1E33',
          800: '#5C1827',
          900: '#3D1E23',
          950: '#2B1B1E',
        },
        indigo: {
          50: '#FDF5F7',
          100: '#F6D5DC',
          200: '#E8A8B8',
          300: '#D9899C',
          400: '#C86B82',
          500: '#B04D65',
          600: '#9E3F55',
          700: '#7A1E33',
          800: '#5C1827',
          900: '#3D1E23',
          950: '#2B1B1E',
        },
        navy: {
          800: '#3D2429',
          900: '#2B1B1E',
          950: '#1D1114',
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
