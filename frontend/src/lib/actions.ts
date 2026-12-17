/** One colour and one icon per action, in the whole app (shopkeepers 2026-12-17, ADR-187).
 *
 *  Meaning, not decoration: money that came in is green, money that goes out or is owed is red, money
 *  still to come is blue; buttons carry the colour of what they do, and the icon says the same. This
 *  file is the only place where a colour is tied to an action: the CSS variables are set from here
 *  (lib/theme.ts), a button reads its action from its icon, and the Appearance page offers `HUES`
 *  for the actions in `ACTS`. The fixed ones (done, take care, WhatsApp) are never changed: a status
 *  must look the same in every shop. `actions.test.ts` checks that every colour can be read. */

export type Hue = 'green' | 'red' | 'blue' | 'violet' | 'teal' | 'orange' | 'pink' | 'indigo' | 'brown' | 'slate'
/** [filled button (white words on it), words and icons, soft background] — light, then dark */
export const HUES: Record<Hue, { light: [string, string, string]; dark: [string, string, string] }> = {
  green: { light: ['21 125 60', '18 108 52', '224 244 231'], dark: ['22 120 62', '134 226 165', '20 50 33'] },
  red: { light: ['200 38 38', '180 32 32', '253 232 231'], dark: ['186 40 40', '252 165 165', '64 26 27'] },
  blue: { light: ['29 94 200', '26 82 176', '227 238 253'], dark: ['36 99 205', '158 197 255', '22 40 72'] },
  violet: { light: ['109 62 200', '96 52 180', '239 233 252'], dark: ['112 72 200', '205 186 255', '45 34 76'] },
  teal: { light: ['13 110 112', '10 95 98', '220 241 240'], dark: ['15 112 114', '126 220 217', '16 48 49'] },
  orange: { light: ['180 83 9', '154 68 6', '254 239 217'], dark: ['172 80 12', '252 198 128', '62 40 16'] },
  pink: { light: ['190 24 93', '166 20 82', '252 231 240'], dark: ['184 34 96', '251 176 208', '66 24 44'] },
  indigo: { light: ['67 56 202', '58 48 178', '232 232 253'], dark: ['84 78 210', '190 190 255', '36 36 80'] },
  brown: { light: ['124 74 40', '106 62 32', '245 235 226'], dark: ['128 80 46', '230 196 168', '54 39 28'] },
  slate: { light: ['51 65 85', '51 65 85', '232 237 243'], dark: ['71 85 105', '203 213 225', '38 46 58'] },
}

/** what the user may change, in the order the Appearance page shows them */
export const ACTS = ['in', 'out', 'get', 'add', 'edit', 'del', 'paper', 'undo'] as const
export type Act = (typeof ACTS)[number]
export type Acts = Partial<Record<Act, Hue>>
export const DEFAULT_ACTS: Record<Act, Hue> = { in: 'green', out: 'red', get: 'blue', add: 'blue', edit: 'violet', del: 'red', paper: 'teal', undo: 'orange' }
/** the same in every shop: done / in stock / valid, take care, WhatsApp, only to look at */
const FIXED = { ok: 'green', warn: 'orange', wa: 'green', see: 'slate' } as const
export type AnyAct = Act | 'wa'

/** the icon is the action: a button with this icon gets this action's colour by itself. The CSS for
 *  plain white buttons lists the same icons (index.css, ADR-187); the test keeps the two alike. */
export const ICON_ACT: Record<string, AnyAct | 'see'> = {
  Tag: 'in', ArrowDown: 'in', ArrowDownLeft: 'in',
  ArrowUp: 'out', ArrowUpRight: 'out',
  Plus: 'add', PackagePlus: 'add',
  Pencil: 'edit',
  Trash2: 'del', Eraser: 'del',
  Printer: 'paper', Download: 'paper', FileText: 'paper', FileSpreadsheet: 'paper', Share2: 'paper', Barcode: 'paper',
  Undo2: 'undo',
  MessageCircle: 'wa',
  Eye: 'see',
}
/** the money arrows only speak on a filled button: in a list they also mean "went up" */
export const ARROWS = ['ArrowDown', 'ArrowDownLeft', 'ArrowUp', 'ArrowUpRight', 'Tag', 'FileText']

/** a filled button of an action */
export const FILL: Record<AnyAct, string> = {
  in: 'bg-in-fill text-white', out: 'bg-out-fill text-white', get: 'bg-get-fill text-white', add: 'bg-add-fill text-white', edit: 'bg-edit-fill text-white',
  del: 'bg-del-fill text-white', paper: 'bg-paper-fill text-white', undo: 'bg-undo-fill text-white', wa: 'bg-wa-fill text-white',
}
/** a soft background with the icon in the action's colour: every icon well */
export const SOFT: Record<AnyAct, string> = {
  in: 'bg-in-tint text-in', out: 'bg-out-tint text-out', get: 'bg-get-tint text-get', add: 'bg-add-tint text-add', edit: 'bg-edit-tint text-edit',
  del: 'bg-del-tint text-del', paper: 'bg-paper-tint text-paper', undo: 'bg-undo-tint text-undo', wa: 'bg-wa-tint text-wa',
}

/** the action of a button from the icon it was given (a React element) */
export function actOf(icon: unknown): AnyAct | null {
  const type = (icon as { type?: { displayName?: string } } | null | undefined)?.type
  const a = type?.displayName ? ICON_ACT[type.displayName] : undefined
  return a && a !== 'see' ? a : null
}

/** where a phone or a laptop stands now → the colour of its chip, the same on every screen */
export type ChipTone = 'ok' | 'warn' | 'bad' | 'muted' | 'ink' | 'info'
export function stockTone(status: string | null | undefined): ChipTone {
  switch (status) {
    case 'in_stock': return 'ok'
    case 'sold': return 'info'
    case 'faulty': case 'lost': case 'stolen': case 'locked': return 'bad'
    case 'returned_to_supplier': case 'returned': case 'transferred': case 'removed': case 'void': case 'cancelled': return 'muted'
    default: return status ? 'warn' : 'muted'
  }
}

/** the jobs' own icon colours (home tiles, side panel): the same family as the buttons */
const JOB_ICON: Record<string, Act | Hue> = { sell: 'in', buy: 'add', khata: 'indigo', stock: 'violet', repair: 'teal', expense: 'out', return: 'undo' }
/** looks whose Sell and Add stock tiles are a plain filled colour; the others keep their own design */
const PLAIN = ['modern', 'pro', 'material', 'mac']

/** every variable of the scheme for this look */
export function actVars(acts: Acts, dark: boolean, palette: string): Record<string, string | null> {
  const side = dark ? 'dark' : 'light'
  const hueOf = (a: Act): Hue => { const h = acts?.[a]; return h && h in HUES ? h : DEFAULT_ACTS[a] }
  const out: Record<string, string | null> = {}
  const put = (name: string, hue: Hue) => {
    const [fill, text, tint] = HUES[hue][side]
    out[`--a-${name}-fill`] = fill
    out[`--a-${name}`] = text
    out[`--a-${name}-tint`] = tint
  }
  for (const a of ACTS) put(a, hueOf(a))
  for (const [k, h] of Object.entries(FIXED)) put(k, h)
  for (const [job, key] of Object.entries(JOB_ICON)) {
    const act = (ACTS as readonly string[]).includes(key) ? (key as Act) : null
    const hue = act ? hueOf(act) : (key as Hue)
    const own = !!act && !!acts?.[act]
    out[`--t-${job}-icon`] = palette === 'colorful' && !own ? null : HUES[hue][side][1]
    out[`--t-${job}-soft`] = HUES[hue][side][2]
    if (job !== 'sell' && job !== 'buy') continue
    const solid = PLAIN.includes(palette) || own
    out[`--t-${job}`] = solid ? HUES[hue][side][0] : null
    out[`--t-${job}-fg`] = solid ? '255 255 255' : null
  }
  return out
}
