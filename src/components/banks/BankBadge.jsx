import { useState } from 'react'

const TONES = 6

function initials(name) {
  const words = name.replace(/\(.*\)/, '').replace(/[^A-Za-z0-9& ]/g, '').split(/[\s&]+/).filter(Boolean)
  const main  = words.filter(w => !['of', 'the', 'and', 'by'].includes(w.toLowerCase()))
  if (/^[A-Z0-9]{2,}$/.test(main[0] ?? '')) return main[0].slice(0, 2)
  return main.length > 1 ? (main[0][0] + main[1][0]).toUpperCase() : (main[0] ?? '?').slice(0, 2)
}

/** The bank's own icon, or coloured initials when there isn't one or it isn't on the list. */
export default function BankBadge({ bank = null, name, size = 'md' }) {
  const [broken, setBroken] = useState(null) // the icon that failed to load, if one did
  const label = bank?.name ?? name

  if (bank?.icon && bank.icon !== broken) {
    return (
      <span className={`bank-badge bank-badge-${size} bank-badge-icon`} aria-hidden="true">
        <img src={bank.icon} alt="" loading="lazy" decoding="async" onError={() => setBroken(bank.icon)} />
      </span>
    )
  }
  const tone = [...label].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7) % TONES
  return <span className={`bank-badge bank-badge-${size} bank-tone-${tone}`} aria-hidden="true">{initials(label)}</span>
}
