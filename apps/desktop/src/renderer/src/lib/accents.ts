/** Accent choices as OKLCH hues. The stylesheet derives every accent shade from `--accent-h`. */
export const ACCENTS = {
  volt: 122,
  violet: 283,
  blue: 255,
  teal: 195,
  green: 152,
  orange: 55,
  pink: 350
}

export type Accent = keyof typeof ACCENTS

/** Per-accent lightness & chroma tuned for vibrant Kinetic Arcade Pop buttons and swatches. */
const ACCENT_TONE: Record<Accent, { l: number; c: number; darkInk: boolean }> = {
  volt: { l: 0.91, c: 0.23, darkInk: true },
  violet: { l: 0.72, c: 0.2, darkInk: false },
  blue: { l: 0.7, c: 0.19, darkInk: false },
  teal: { l: 0.85, c: 0.15, darkInk: true },
  green: { l: 0.85, c: 0.2, darkInk: true },
  orange: { l: 0.78, c: 0.19, darkInk: true },
  pink: { l: 0.67, c: 0.22, darkInk: false }
}

function resolveAccent(key: string): Accent {
  return Object.hasOwn(ACCENTS, key) ? (key as Accent) : 'volt'
}

/** The hue for a saved accent key, falling back to volt for keys this version doesn't know. */
export function accentHue(key: string): number {
  return ACCENTS[resolveAccent(key)]
}

/** Swatch / vibrant display colour for an accent key. */
export function accentSwatch(key: string): string {
  const accent = resolveAccent(key)
  const { l, c } = ACCENT_TONE[accent]
  return `oklch(${l} ${c} ${ACCENTS[accent]})`
}

/** CSS variables applied to `:root` so every accent has vivid fills and crisp button text contrast. */
export function accentTokens(key: string): Record<string, string> {
  const accent = resolveAccent(key)
  const hue = ACCENTS[accent]
  const { l, c, darkInk } = ACCENT_TONE[accent]
  return {
    '--accent-h': String(hue),
    '--accent-bg': `oklch(${l} ${c} ${hue})`,
    '--accent-bg-hover': `oklch(${Math.min(0.95, l + 0.04)} ${c} ${hue})`,
    '--accent-lip': `oklch(${Math.max(0.32, l - 0.34)} ${c} ${hue})`,
    '--accent-ink': darkInk ? '#121024' : '#ffffff'
  }
}
