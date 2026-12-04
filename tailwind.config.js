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
          50: '#FEFBF2',
          100: '#FDF3D7',
          200: '#ECCF8B',  // Golden Sunburst Bliss - Warm Sand
          300: '#FBD558',  // Golden Sunburst Bliss - Sunburst Yellow
          400: '#FEC34C',  // Golden Sunburst Bliss - Marigold Gold
          500: '#FECD1C',  // Golden Sunburst Bliss - Primary Sunburst
          600: '#FECD1C',
          700: '#DFB669',  // Golden Sunburst Bliss - Honey Bronze
          800: '#B88E3D',
          900: '#7A5B1F',
          950: '#3D2B0B',
        },
        violet: {
          50: '#FEFBF2',
          100: '#FDF3D7',
          200: '#ECCF8B',
          300: '#FBD558',
          400: '#FEC34C',
          500: '#FECD1C',
          600: '#FECD1C',
          700: '#DFB669',
          800: '#B88E3D',
          900: '#7A5B1F',
          950: '#3D2B0B',
        },
        purple: {
          50: '#FEFBF2',
          100: '#FDF3D7',
          200: '#ECCF8B',
          300: '#FBD558',
          400: '#FEC34C',
          500: '#FECD1C',
          600: '#FEC34C',
          700: '#DFB669',
          800: '#B88E3D',
          900: '#7A5B1F',
          950: '#3D2B0B',
        },
        fuchsia: {
          50: '#FEFBF2',
          100: '#FDF3D7',
          200: '#ECCF8B',
          300: '#FBD558',
          400: '#FEC34C',
          500: '#FECD1C',
          600: '#DFB669',
          700: '#B88E3D',
          800: '#7A5B1F',
          900: '#543D12',
          950: '#3D2B0B',
        },
        indigo: {
          50: '#FEFBF2',
          100: '#FDF3D7',
          200: '#ECCF8B',
          300: '#FBD558',
          400: '#FEC34C',
          500: '#FECD1C',
          600: '#FECD1C',
          700: '#DFB669',
          800: '#B88E3D',
          900: '#7A5B1F',
          950: '#3D2B0B',
        },
        navy: {
          800: '#2A2111',
          900: '#171209',
          950: '#0D0A05',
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
