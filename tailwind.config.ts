import type { Config } from 'tailwindcss'

const config: Config = {
  content: [
    './src/app/**/*.{ts,tsx}',
    './src/components/**/*.{ts,tsx}'
  ],
  theme: {
    extend: {
      colors: {
        beige: '#E8DFD2',
        terracotta: '#F07A22',
        charcoal: '#2E2E2E',
        navy: '#1E3777',
        ink: '#22304F',
        cream: '#FBF7F0',
        offwhite: '#FBF7F0',
        sage: '#E9F5DB'
      },
      fontFamily: {
        display: ['Georgia', '"Iowan Old Style"', '"Times New Roman"', 'serif'],
        sans: ['Poppins', 'system-ui', 'sans-serif']
      },
      boxShadow: {
        soft: '0 8px 24px rgba(30,55,119,0.08)',
        lift: '0 18px 40px rgba(30,55,119,0.14)'
      },
      borderRadius: {
        '2xl': '1rem'
      }
    }
  },
  plugins: []
}

export default config
