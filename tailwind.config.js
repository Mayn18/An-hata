/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      spacing: {
        'space-1': 'var(--space-1)',
        'space-2': 'var(--space-2)',
        'space-3': 'var(--space-3)',
        'space-4': 'var(--space-4)',
        'space-5': 'var(--space-5)',
        'space-6': 'var(--space-6)',
        'space-7': 'var(--space-7)',
      },
      width: {
        control: 'var(--size-control)',
      },
      height: {
        control: 'var(--size-control)',
        row: 'var(--size-row)',
      },
      minHeight: {
        control: 'var(--size-control)',
      },
      borderRadius: {
        'scale-s': 'var(--radius-s)',
        'scale-m': 'var(--radius-m)',
        'scale-l': 'var(--radius-l)',
        button: '20px',
        search: '22px',
        nav: '22px',
        menu: '12px',
        panel: '28px',
        player: '36px',
      },
      fontFamily: {
        sans: ['Nunito', 'Segoe UI', 'sans-serif'],
        display: ['Fredoka', 'Trebuchet MS', 'sans-serif'],
        mono: ['IBM Plex Mono', 'SFMono-Regular', 'Consolas', 'monospace'],
      },
      colors: {
        background: 'rgb(var(--color-background) / <alpha-value>)',
        surface: 'rgb(var(--color-surface) / <alpha-value>)',
        raised: 'rgb(var(--color-raised) / <alpha-value>)',
        hover: 'rgb(var(--color-hover) / <alpha-value>)',
        selected: 'rgb(var(--color-selected) / <alpha-value>)',
        line: 'rgb(var(--color-line) / <alpha-value>)',
        strong: 'rgb(var(--color-strong) / <alpha-value>)',
        ink: 'rgb(var(--color-ink) / <alpha-value>)',
        ink2: 'rgb(var(--color-ink2) / <alpha-value>)',
        ink3: 'rgb(var(--color-ink3) / <alpha-value>)',
        accent: 'rgb(var(--color-accent) / <alpha-value>)',
        onAccent: 'rgb(var(--color-on-accent) / <alpha-value>)',
        danger: 'rgb(var(--color-danger) / <alpha-value>)',
        warning: 'rgb(var(--color-warning) / <alpha-value>)',
        success: 'rgb(var(--color-success) / <alpha-value>)',
        surfaceHover: 'rgb(var(--color-hover) / <alpha-value>)',
        primary: 'rgb(var(--color-accent) / <alpha-value>)',
        secondary: 'rgb(var(--color-ink2) / <alpha-value>)',
        border: 'rgb(var(--color-line) / <alpha-value>)',
      }
    },
  },
  plugins: [],
}
