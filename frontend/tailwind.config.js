/** @type {import('tailwindcss').Config} */
const rgb = (v) => `rgb(var(${v}) / <alpha-value>)`

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--font-sans)', 'system-ui', 'sans-serif'],
        urdu: ['"Noto Nastaliq Urdu"', 'serif'],
      },
      colors: {
        ink: rgb('--ink'),
        ground: rgb('--ground'),
        surface: rgb('--surface'),
        line: rgb('--line'),
        muted: rgb('--muted'),
        emerald: { DEFAULT: rgb('--emerald'), deep: rgb('--emerald-deep'), tint: rgb('--emerald-tint') },
        gold: { DEFAULT: rgb('--gold'), text: rgb('--gold-text') },
        receivable: { DEFAULT: rgb('--receivable'), tint: rgb('--receivable-tint') },
        payable: { DEFAULT: rgb('--payable'), tint: rgb('--payable-tint') },
        // ADR-187: one colour per action and meaning (set by lib/theme.ts from lib/actions.ts)
        in: { DEFAULT: rgb('--a-in'), fill: rgb('--a-in-fill'), tint: rgb('--a-in-tint') },
        out: { DEFAULT: rgb('--a-out'), fill: rgb('--a-out-fill'), tint: rgb('--a-out-tint') },
        get: { DEFAULT: rgb('--a-get'), fill: rgb('--a-get-fill'), tint: rgb('--a-get-tint') },
        add: { DEFAULT: rgb('--a-add'), fill: rgb('--a-add-fill'), tint: rgb('--a-add-tint') },
        edit: { DEFAULT: rgb('--a-edit'), fill: rgb('--a-edit-fill'), tint: rgb('--a-edit-tint') },
        del: { DEFAULT: rgb('--a-del'), fill: rgb('--a-del-fill'), tint: rgb('--a-del-tint') },
        paper: { DEFAULT: rgb('--a-paper'), fill: rgb('--a-paper-fill'), tint: rgb('--a-paper-tint') },
        undo: { DEFAULT: rgb('--a-undo'), fill: rgb('--a-undo-fill'), tint: rgb('--a-undo-tint') },
        wa: { DEFAULT: rgb('--a-wa'), fill: rgb('--a-wa-fill'), tint: rgb('--a-wa-tint') },
        ok: { DEFAULT: rgb('--a-ok'), fill: rgb('--a-ok-fill'), tint: rgb('--a-ok-tint') },
        warn: { DEFAULT: rgb('--a-warn'), fill: rgb('--a-warn-fill'), tint: rgb('--a-warn-tint') },
        see: { DEFAULT: rgb('--a-see'), fill: rgb('--a-see-fill'), tint: rgb('--a-see-tint') },
        hero: { DEFAULT: rgb('--hero'), text: rgb('--hero-text') },
        nav: rgb('--nav'),
        sell: { DEFAULT: rgb('--t-sell'), fg: rgb('--t-sell-fg'), icon: rgb('--t-sell-icon'), soft: rgb('--t-sell-soft') },
        buy: { DEFAULT: rgb('--t-buy'), fg: rgb('--t-buy-fg'), icon: rgb('--t-buy-icon'), soft: rgb('--t-buy-soft') },
        khata: { DEFAULT: rgb('--t-khata'), fg: rgb('--t-khata-fg'), icon: rgb('--t-khata-icon'), soft: rgb('--t-khata-soft') },
        stockt: { DEFAULT: rgb('--t-stock'), fg: rgb('--t-stock-fg'), icon: rgb('--t-stock-icon'), soft: rgb('--t-stock-soft') },
        repair: { DEFAULT: rgb('--t-repair'), fg: rgb('--t-repair-fg'), icon: rgb('--t-repair-icon'), soft: rgb('--t-repair-soft') },
        expense: { DEFAULT: rgb('--t-expense'), fg: rgb('--t-expense-fg'), icon: rgb('--t-expense-icon'), soft: rgb('--t-expense-soft') },
        ret: { DEFAULT: rgb('--t-return'), fg: rgb('--t-return-fg'), icon: rgb('--t-return-icon'), soft: rgb('--t-return-soft') },
      },
      // buttons / cards follow the look (Modern uses tighter, Stripe-like corners)
      borderRadius: { '2xl': 'var(--r-btn)', '3xl': 'var(--r-card)' },
      boxShadow: {
        hero: '0 18px 40px -24px rgba(27,31,36,.45)',
        cta: '0 12px 24px -14px rgba(30,107,69,.7)',
        fab: '0 10px 24px -10px rgba(14,22,19,.7)',
      },
    },
  },
  plugins: [],
}
