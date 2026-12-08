/** Colour helpers for browse categories (admin-chosen hex colours, "" when none). */

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i

/** "#e50914" / "#e09" -> [r, g, b], or null for anything else. */
export function hexToRgb(color: string | null | undefined): [number, number, number] | null {
  if (!color || !HEX.test(color.trim())) return null
  let h = color.trim().slice(1)
  if (h.length === 3) h = h.split('').map((c) => c + c).join('')
  const n = Number.parseInt(h, 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/** rgba() of the category colour, or `fallback` when it has none. */
export function tint(color: string | null | undefined, alpha: number, fallback = `rgba(255,255,255,${alpha})`): string {
  const rgb = hexToRgb(color)
  return rgb ? `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${alpha})` : fallback
}

export function categoryHref(slug: string): string {
  return `/category/${encodeURIComponent(slug)}`
}
