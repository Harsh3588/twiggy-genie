/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        display: ['Plus Jakarta Sans', 'Inter', 'system-ui', 'sans-serif'],
      },
      colors: {
        brand: {
          50: '#FFF4ED',
          100: '#FFE6D4',
          200: '#FFC8A8',
          300: '#FFA270',
          400: '#FF7037',
          500: '#F94D14',
          600: '#EA3509',
          700: '#C22409',
          800: '#9A1E10',
          900: '#7C1D11',
        },
      },
      boxShadow: {
        soft: '0 2px 12px -2px rgba(28, 25, 23, 0.06), 0 1px 4px -1px rgba(28, 25, 23, 0.04)',
        card: '0 8px 30px -8px rgba(28, 25, 23, 0.09)',
      },
    },
  },
  plugins: [],
};
