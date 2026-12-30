/**
 * Format a number as USD. A negative amount always shows its minus sign —
 * a shortfall must never read as a surplus. `sign: true` adds '+' as well.
 */
export function fmt(n, opts = {}) {
  const { sign = false, decimals = 2 } = opts
  const str = Math.abs(n ?? 0).toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })
  const isZero = !/[1-9]/.test(str) // rounds to nothing, so no sign either
  const prefix = isZero ? '' : n < 0 ? '-' : sign ? '+' : ''
  return `${prefix}$${str}`
}

/** Parse a currency string to a number */
export function parseCurrency(s) {
  return parseFloat((s ?? '').replace(/[$,]/g, '')) || 0
}
