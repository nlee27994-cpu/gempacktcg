/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        ink: { 950: '#0b0d12', 900: '#12151d', 800: '#1a1f2b', 700: '#252b3a', 600: '#343c50', 500: '#4a546d' },
        brand: { 300: '#a5c8ff', 400: '#7aa9ff', 500: '#4f86f7', 600: '#3567d6' },
        mint: { 400: '#4ade9b', 500: '#22c57f' },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        display: ['"Space Grotesk"', 'Inter', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
