/**
 * Initials in a coloured circle. Not the bank's logo: those are trademarks,
 * and loading them would tell another site which bank someone uses.
 */
const TONES = 6

function initials(name) {
  const words = name.replace(/\(.*\)/, '').replace(/[^A-Za-z0-9& ]/g, '').split(/[\s&]+/).filter(Boolean)
  const main  = words.filter(w => !['of', 'the', 'and', 'by'].includes(w.toLowerCase()))
  if (/^[A-Z0-9]{2,}$/.test(main[0] ?? '')) return main[0].slice(0, 2)
  return main.length > 1 ? (main[0][0] + main[1][0]).toUpperCase() : (main[0] ?? '?').slice(0, 2)
}

export default function BankBadge({ name, size = 'md' }) {
  const tone = [...name].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7) % TONES
  return <span className={`bank-badge bank-badge-${size} bank-tone-${tone}`} aria-hidden="true">{initials(name)}</span>
}
