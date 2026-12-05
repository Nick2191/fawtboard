import type { Sound } from '../../../shared/types'

/**
 * Pad colours in the Kinetic Arcade Pop palette: punchy enough to read as a subtle tint when idle
 * and as a solid electric fill under dark ink when playing.
 */
export const PAD_COLORS = {
  red: '#ff4769',
  orange: '#ff9e2c',
  yellow: '#ffe135',
  green: '#3dff9a',
  teal: '#38f2ff',
  blue: '#5596ff',
  violet: '#a87dff',
  pink: '#ff5cc8'
}

export type PadColor = keyof typeof PAD_COLORS

const KEYS = Object.keys(PAD_COLORS) as PadColor[]

/** The sound's chosen colour, or a stable one derived from its id so a new board isn't monochrome. */
export function padColor(sound: Pick<Sound, 'id' | 'color'>): PadColor {
  if (sound.color && Object.hasOwn(PAD_COLORS, sound.color)) return sound.color as PadColor
  let hash = 0
  for (const char of sound.id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0
  return KEYS[hash % KEYS.length]
}
