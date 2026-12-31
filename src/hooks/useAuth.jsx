import { createContext, useContext, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [session, setSession] = useState(undefined) // undefined = loading
  const [user, setUser]       = useState(null)

  useEffect(() => {
    // Supabase announces the session again every time the tab regains focus,
    // with a new user object. Keep the old one if it's the same person:
    // everything that loads data depends on it, and reloading the whole app
    // would also jump back to the current month.
    const update = session => {
      const next = session?.user ?? null
      setSession(session ?? null)
      setUser(prev => (prev?.id === next?.id && prev?.updated_at === next?.updated_at ? prev : next))
    }

    // Grab current session on mount
    supabase.auth.getSession().then(({ data }) => update(data.session))

    // Listen for auth state changes (login, logout, token refresh)
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => update(session))

    return () => subscription.unsubscribe()
  }, [])

  const signUp = (email, password) =>
    supabase.auth.signUp({ email, password })

  const signIn = (email, password) =>
    supabase.auth.signInWithPassword({ email, password })

  const signOut = () => supabase.auth.signOut()

  // Sends an email with a link back to /reset-password containing a
  // recovery token. Supabase auto-exchanges that token into a session
  // when the link is opened, which is what lets updatePassword work.
  const resetPasswordForEmail = (email) =>
    supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    })

  const updatePassword = (password) =>
    supabase.auth.updateUser({ password })

  const value = {
    session, user, signUp, signIn, signOut,
    resetPasswordForEmail, updatePassword,
    loading: session === undefined,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}
