import { useState, useEffect } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { userHasBudget } from '../../lib/seed'
import { hasSeenWelcomeGuide } from '../../lib/welcomeGuide'

/**
 * Wraps the main app (AppShell). Checks whether the signed-in user has
 * completed onboarding (see userHasBudget). If not,
 * redirects to /welcome (first visit) or /onboarding instead of dropping
 * them into an empty dashboard.
 *
 * This is intentionally separate from ProtectedRoute (auth-only) so that
 * /welcome and /onboarding themselves never get caught in a redirect loop.
 */
export default function RequireBudget({ children }) {
  const { user } = useAuth()
  const [checking,  setChecking]  = useState(true)
  const [hasBudget, setHasBudget] = useState(true)
  const [failed,    setFailed]    = useState(false)

  useEffect(() => {
    let alive = true
    if (!user || failed) return
    userHasBudget(user.id)
      .then(result => { if (alive) { setHasBudget(result); setChecking(false) } })
      .catch(() => { if (alive) setFailed(true) })
    return () => { alive = false }
  }, [user, failed])

  if (failed) {
    return (
      <div className="loading-center" style={{ flexDirection: 'column', gap: '1rem' }}>
        We couldn't reach your budget. Your data is safe.
        <button className="btn btn-p" onClick={() => setFailed(false)}>Try again</button>
      </div>
    )
  }

  if (checking) {
    return (
      <div className="loading-center">
        <span className="spinner" />
        Loading…
      </div>
    )
  }

  if (!hasBudget) {
    return <Navigate to={hasSeenWelcomeGuide() ? '/onboarding' : '/welcome'} replace />
  }

  return children
}
