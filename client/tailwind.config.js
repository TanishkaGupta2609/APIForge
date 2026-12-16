/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        neutral: {
          50: '#fafafa', 100: '#f5f5f5', 200: '#e5e5e5', 300: '#d4d4d4',
          400: '#a3a3a3', 500: '#737373', 600: '#525252', 700: '#3f3f3f',
          800: '#292929', 900: '#1c1c1c', 950: '#141414',
        },
        dark: {
          bg: '#111111',
          surface: '#1c1c1c',
          border: '#303030',
          text: '#F5F5F5',
          muted: '#A3A3A3',
        },
        forge: {
          50: '#FAFAFA',
          100: '#E5E5E5',
          500: '#22C55E',
          600: '#16A34A',
          700: '#525252',
          accent: '#4ADE80',
        }
      }
    },
  },
  plugins: [],
}
