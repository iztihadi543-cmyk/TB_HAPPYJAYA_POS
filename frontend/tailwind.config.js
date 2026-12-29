/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        sidebar: '#0F172A',
        canvas: '#F1F5F9',
        surface: '#FFFFFF',
        ink: {
          DEFAULT: '#0F172A',
          secondary: '#334155',
          muted: '#475569',
        },
        line: {
          DEFAULT: '#CBD5E1',
          strong: '#94A3B8',
        },
        primary: {
          DEFAULT: '#1D4ED8',
          hover: '#1E40AF',
          soft: '#DBEAFE',
        },
        success: {
          DEFAULT: '#15803D',
          hover: '#166534',
          soft: '#DCFCE7',
        },
        warning: {
          DEFAULT: '#B45309',
          hover: '#92400E',
          soft: '#FEF3C7',
        },
        danger: {
          DEFAULT: '#DC2626',
          hover: '#B91C1C',
          soft: '#FEE2E2',
          border: '#FCA5A5',
          ink: '#991B1B',
        },
      },
      fontFamily: {
        sans: [
          'Inter',
          'Segoe UI',
          '-apple-system',
          'BlinkMacSystemFont',
          'Roboto',
          'sans-serif',
        ],
      },
      borderWidth: {
        '1.5': '1.5px',
      },
      borderRadius: {
        DEFAULT: '8px',
        card: '8px',
      },
      fontSize: {
        // Batas minimal senior-friendly: semua teks utama >= 16px
        xs: ['16px', { lineHeight: '22px' }],
        sm: ['16px', { lineHeight: '24px' }],
        base: ['16px', { lineHeight: '24px' }],
        lg: ['18px', { lineHeight: '26px' }],
        xl: ['20px', { lineHeight: '28px' }],
        '2xl': ['24px', { lineHeight: '32px' }],
        '3xl': ['30px', { lineHeight: '38px' }],
        '4xl': ['34px', { lineHeight: '42px' }],
      },
      minHeight: {
        touch: '48px',
        'touch-lg': '54px',
      },
    },
  },
  plugins: [],
};
