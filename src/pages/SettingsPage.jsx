import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../hooks/useAuth'
import { useReset } from '../hooks/useReset'
import { useUserPreferences } from '../hooks/useUserPreferences'
import { toCSV, downloadZip } from '../lib/exportUtils'
import { fetchAll } from '../lib/fetchAll'
import { localDate } from '../lib/periods'
import './SettingsPage.css'

export default function SettingsPage() {
  const { user, signOut, resetPasswordForEmail } = useAuth()
  const navigate = useNavigate()
  const { sharePatterns, loading: prefsLoading, setSharePayeePatterns } = useUserPreferences()

  const [pwResetSending, setPwResetSending] = useState(false)
  const [pwResetSent,    setPwResetSent]    = useState(false)
  const [pwResetErr,     setPwResetErr]     = useState('')

  async function handlePasswordReset() {
    setPwResetSending(true)
    setPwResetErr('')
    const { error } = await resetPasswordForEmail(user.email)
    setPwResetSending(false)
    if (error) { setPwResetErr(error.message); return }
    setPwResetSent(true)
  }

  const [exporting,  setExporting]  = useState(false)
  const [exportDone, setExportDone] = useState(false)
  const [exportErr,  setExportErr]  = useState('')

  // Reset state
  const [resetStep,   setResetStep]   = useState('idle') // idle | confirm | done
  const [resetPhrase, setResetPhrase] = useState('')
  const [resetPhraseErr, setResetPhraseErr] = useState('')

  // Delete state
  const [deleteStep,   setDeleteStep]   = useState('idle')
  const [deletePhrase, setDeletePhrase] = useState('')
  const [deleteErr,    setDeleteErr]    = useState('')

  const RESET_PHRASE  = 'start over'
  const DELETE_PHRASE = 'delete my account'

  const { softReset, resetting, resetError } = useReset({
    onSoftReset: () => {
      navigate('/onboarding', { replace: true })
    },
  })

  async function handleExport() {
    setExporting(true); setExportErr(''); setExportDone(false)
    try {
      const [txRes, budgetRes, goalsRes, catsRes] = await Promise.all([
        // Rows that tie on all of these are identical, so paging is safe.
        fetchAll(() => supabase.from('export_transactions').select('*')
          .order('date', { ascending: false }).order('bank_account').order('description')
          .order('amount').order('matched_budget_item').order('category')
          .order('applied').order('ignored').order('created_at')),
        fetchAll(() => supabase.from('export_budget').select('*')
          .order('period_start').order('period_type').order('type').order('label')
          .order('category').order('budgeted').order('actual').order('note').order('enabled')),
        supabase.from('export_goals').select('*'),
        supabase.from('export_categories').select('*'),
      ])
      const err = txRes.error || budgetRes.error || goalsRes.error || catsRes.error
      if (err) { setExportErr(err.message); setExporting(false); return }
      const date = localDate()
      await downloadZip([
        { name: 'transactions.csv', content: toCSV(txRes.data) },
        { name: 'budget.csv',       content: toCSV(budgetRes.data) },
        { name: 'goals.csv',        content: toCSV(goalsRes.data) },
        { name: 'categories.csv',   content: toCSV(catsRes.data) },
      ], `budget-export-${date}.zip`)
      setExportDone(true)
    } catch (e) {
      setExportErr(e.message ?? 'Export failed. Please try again.')
    }
    setExporting(false)
  }

  async function handleReset() {
    if (resetPhrase.toLowerCase().trim() !== RESET_PHRASE) {
      setResetPhraseErr(`Please type "${RESET_PHRASE}" exactly to confirm.`); return
    }
    await softReset()
    // navigation handled by onSoftReset callback
  }

  async function handleDelete() {
    if (deletePhrase.toLowerCase().trim() !== DELETE_PHRASE) {
      setDeleteErr(`Please type "${DELETE_PHRASE}" exactly to confirm.`); return
    }
    setDeleteStep('deleting'); setDeleteErr('')
    const { error } = await supabase.rpc('delete_user_account', { p_user_id: user.id })
    if (error) { setDeleteErr(error.message); setDeleteStep('confirm'); return }
    await signOut()
    navigate('/login', { replace: true })
  }

  return (
    <div className="fadein settings-page">
      <div className="sec-hdr">
        <span className="sec-title">Settings</span>
      </div>

      {/* Account info */}
      <div className="settings-section card">
        <div className="settings-section-title">Account</div>
        <div className="settings-row">
          <span className="settings-label">Email</span>
          <span className="settings-value">{user?.email}</span>
        </div>
        <div className="settings-row">
          <span className="settings-label">User ID</span>
          <span className="settings-value mono" style={{ fontSize: '.75rem', color: 'var(--ink3)', wordBreak: 'break-all' }}>
            {user?.id}
          </span>
        </div>
      </div>

      {/* Password reset */}
      <div className="settings-section card">
        <div className="settings-section-title">Password</div>
        {pwResetErr && <div className="alert alert-error" style={{ marginBottom: '.75rem' }}>{pwResetErr}</div>}
        <div className="settings-row">
          <div>
            <div className="settings-label">Change your password</div>
            <div className="settings-sublabel">
              {pwResetSent
                ? <>We sent a link to <strong>{user?.email}</strong> — click it to set a new password.</>
                : "We'll email you a secure link to set a new password."}
            </div>
          </div>
          <button
            className="btn btn-g"
            style={{ fontSize: '.8rem' }}
            onClick={handlePasswordReset}
            disabled={pwResetSending || pwResetSent}
          >
            {pwResetSending
              ? <><span className="spinner" style={{ width: 14, height: 14 }} /> Sending…</>
              : pwResetSent ? 'Email sent ✓' : 'Send reset link'}
          </button>
        </div>
      </div>

      {/* Help */}
      <div className="settings-section card">
        <div className="settings-section-title">Help</div>
        <div className="settings-row">
          <div>
            <div className="settings-label">Welcome guide</div>
            <div className="settings-sublabel">
              Revisit the tour of the setup wizard, budget, categories, yearly
              subscriptions, savings goals, and transactions.
            </div>
          </div>
          <button className="btn btn-g" style={{ fontSize: '.8rem' }} onClick={() => navigate('/welcome')}>
            Take the tour
          </button>
        </div>
      </div>

      {/* Privacy */}
      <div className="settings-section card">
        <div className="settings-section-title">Privacy</div>
        <div className="settings-row">
          <div>
            <div className="settings-label">Merchant matching contributions</div>
            <div className="settings-sublabel">
              When you file a transaction, up to three words of the merchant's name and the
              category you chose help suggest categories to other users. They never see who
              chose what. Amounts, dates and full descriptions are never shared.
              See our <a href="/privacy" target="_blank" rel="noopener noreferrer">Privacy Policy</a>.
            </div>
          </div>
          <label className="settings-toggle">
            <input
              type="checkbox"
              checked={sharePatterns}
              disabled={prefsLoading}
              onChange={e => setSharePayeePatterns(e.target.checked)}
            />
            <span>{sharePatterns ? 'Enabled' : 'Disabled'}</span>
          </label>
        </div>
      </div>

      {/* Data export */}
      <div className="settings-section card">
        <div className="settings-section-title">Export Your Data</div>
        <p className="settings-desc">
          Download a ZIP containing all your transactions, budget items, savings goals,
          and categories as CSV files.
        </p>
        {exportErr  && <div className="alert alert-error"   style={{ marginBottom: '.75rem' }}>{exportErr}</div>}
        {exportDone && <div className="alert alert-success" style={{ marginBottom: '.75rem' }}>✅ Export downloaded successfully.</div>}
        <div className="settings-export-files">
          <div className="export-file-chip">📄 transactions.csv</div>
          <div className="export-file-chip">📄 budget.csv</div>
          <div className="export-file-chip">📄 goals.csv</div>
          <div className="export-file-chip">📄 categories.csv</div>
        </div>
        <button className="btn btn-p" onClick={handleExport} disabled={exporting} style={{ marginTop: '1rem' }}>
          {exporting ? <><span className="spinner" style={{ width: 14, height: 14 }} /> Preparing export…</> : '⬇ Download my data'}
        </button>
      </div>

      {/* Danger zone */}
      <div className="settings-section card settings-danger-card">
        <div className="settings-section-title settings-danger-title">Danger Zone</div>

        {/* ── Soft reset — above account deletion ── */}
        <div className="settings-reset-section">
          <div className="settings-label" style={{ marginBottom: '.4rem' }}>Reset My Budget</div>
          <p className="settings-desc">
            Start fresh — wipe all transactions, budget items, savings goals, categories, and
            payee rules. Your bank account names and column mappings are preserved so
            re-importing is quick. You'll be returned to the setup wizard.
            <br />
            <strong>This cannot be undone.</strong>
          </p>

          {resetStep === 'idle' && (
            <button className="btn btn-danger" style={{ background: 'none', color: 'var(--red)', border: '1px solid #f5c0c0' }}
              onClick={() => setResetStep('confirm')}>
              Reset my budget
            </button>
          )}

          {resetStep === 'confirm' && (
            <div className="fadein">
              {/* Download prompt */}
              <div className="settings-reset-download">
                <div className="settings-reset-download-text">
                  <strong>Recommended first:</strong> download your data before resetting.
                  Once you reset, your budget history is gone.
                </div>
                <button className="btn btn-p" onClick={handleExport} disabled={exporting} style={{ flexShrink: 0 }}>
                  {exporting ? <><span className="spinner" style={{ width: 13, height: 13 }} /> Preparing…</> : '⬇ Download first'}
                </button>
              </div>

              <div className="fg" style={{ marginBottom: '1rem' }}>
                <label style={{ fontSize: '.84rem', color: 'var(--ink2)', marginBottom: '.35rem', display: 'block', fontWeight: 500 }}>
                  Type <strong>{RESET_PHRASE}</strong> to confirm:
                </label>
                <input
                  type="text"
                  value={resetPhrase}
                  onChange={e => { setResetPhrase(e.target.value); setResetPhraseErr('') }}
                  placeholder={RESET_PHRASE}
                  autoFocus
                  onKeyDown={e => e.key === 'Enter' && handleReset()}
                  style={{ border: '1.5px solid var(--red)', borderRadius: 'var(--radius-sm)', padding: '.5rem .7rem', fontFamily: 'inherit', fontSize: '.875rem', width: '100%', outline: 'none', background: '#fff8f8' }}
                />
              </div>

              {(resetPhraseErr || resetError) && (
                <div className="alert alert-error" style={{ marginBottom: '.75rem' }}>
                  {resetPhraseErr || resetError}
                </div>
              )}

              <div style={{ display: 'flex', gap: '.75rem' }}>
                <button
                  className="btn btn-danger"
                  onClick={handleReset}
                  disabled={resetting || resetPhrase.toLowerCase().trim() !== RESET_PHRASE}
                >
                  {resetting ? <><span className="spinner" style={{ width: 14, height: 14 }} /> Resetting…</> : 'Reset my budget'}
                </button>
                <button className="btn btn-g"
                  onClick={() => { setResetStep('idle'); setResetPhrase(''); setResetPhraseErr('') }}>
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>

        {/* ── Full account deletion ── */}
        {deleteStep === 'idle' && (
          <>
            <p className="settings-desc">
              Permanently delete your account and all associated data. Unlike "Reset my budget"
              above, this also removes your login — you won't be able to sign back in.
              This action cannot be undone.
            </p>
            <button className="btn btn-danger" onClick={() => setDeleteStep('confirm')}>
              Delete my account
            </button>
          </>
        )}

        {deleteStep === 'confirm' && (
          <div className="fadein">
            <div className="alert alert-error" style={{ marginBottom: '1.25rem' }}>
              ⚠️ <strong>This cannot be undone.</strong> All your data and your login will be
              permanently deleted.
            </div>

            <div className="settings-delete-download">
              <div className="settings-delete-download-text">
                <strong>Recommended first:</strong> download a copy of your data before deleting.
              </div>
              <button className="btn btn-p" onClick={handleExport} disabled={exporting} style={{ flexShrink: 0 }}>
                {exporting ? <><span className="spinner" style={{ width: 13, height: 13 }} /> Preparing…</> : '⬇ Download my data first'}
              </button>
            </div>

            <div className="fg" style={{ marginBottom: '1rem', marginTop: '1.25rem' }}>
              <label style={{ fontSize: '.84rem', color: 'var(--ink2)', marginBottom: '.35rem', display: 'block', fontWeight: 500 }}>
                Type <strong>{DELETE_PHRASE}</strong> to confirm:
              </label>
              <input
                type="text"
                value={deletePhrase}
                onChange={e => { setDeletePhrase(e.target.value); setDeleteErr('') }}
                placeholder={DELETE_PHRASE}
                onKeyDown={e => e.key === 'Enter' && handleDelete()}
                style={{ border: '1.5px solid var(--red)', borderRadius: 'var(--radius-sm)', padding: '.5rem .7rem', fontFamily: 'inherit', fontSize: '.875rem', width: '100%', outline: 'none', background: '#fff8f8' }}
              />
            </div>

            {deleteErr && <div className="alert alert-error" style={{ marginBottom: '.75rem' }}>{deleteErr}</div>}

            <div style={{ display: 'flex', gap: '.75rem' }}>
              <button className="btn btn-danger" onClick={handleDelete}
                disabled={deletePhrase.toLowerCase().trim() !== DELETE_PHRASE}>
                Permanently delete my account
              </button>
              <button className="btn btn-g"
                onClick={() => { setDeleteStep('idle'); setDeletePhrase(''); setDeleteErr('') }}>
                Cancel
              </button>
            </div>
          </div>
        )}

        {deleteStep === 'deleting' && (
          <div className="loading-center"><span className="spinner" /> Deleting your account…</div>
        )}
      </div>

      <div className="settings-legal">
        <a href="/privacy" target="_blank" rel="noopener noreferrer">Privacy Policy</a>
        <span>·</span>
        <a href="/terms" target="_blank" rel="noopener noreferrer">Terms of Service</a>
      </div>
    </div>
  )
}
