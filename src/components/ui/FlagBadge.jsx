/**
 * Small warning chip shown next to a row's label when it ran well over
 * budget last period. `variance` is the percent over, or null for no chip.
 */
export default function FlagBadge({ variance }) {
  if (variance == null) return null
  return (
    <span
      className="flag-badge"
      title={`Ran ${variance}% over budget last period`}
    >
      ⚠️ {variance}% over last time
    </span>
  )
}
