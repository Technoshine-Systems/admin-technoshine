import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import technoshineLogo from '../assets/technoshine-white.png'
import PasswordResetFlow from './PasswordResetFlow.jsx'

const rememberedEmailKey = 'technoshine_admin_email'
const adminEmail = 'technoshineadmin@technoshineph.com'

function readRememberedEmail() {
  try {
    return {
      email: window.localStorage.getItem(rememberedEmailKey) || '',
      failed: false,
    }
  } catch {
    return { email: '', failed: true }
  }
}

function LoginPage({ onLogin, connectionNotice }) {
  const [rememberedEmail] = useState(readRememberedEmail)
  const storageErrorNotified = useRef(false)
  const [email, setEmail] = useState(rememberedEmail.email)
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(Boolean(rememberedEmail.email))
  const [showPassword, setShowPassword] = useState(false)
  const [isResetOpen, setIsResetOpen] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEffect(() => {
    if (connectionNotice) {
      toast.error(connectionNotice)
    }

    if (rememberedEmail.failed) {
      toast.error('Hindi ma-access ang email storage sa browser na ito.')
    }
  }, [connectionNotice, rememberedEmail.failed])

  function handleEmailChange(event) {
    const nextEmail = event.currentTarget.value
    setEmail(nextEmail)

    if (remember) {
      saveEmailPreference(nextEmail, true)
    }

    if (nextEmail !== adminEmail) {
      setPassword('')
      setShowPassword(false)
    }
  }

  function handleRememberChange(event) {
    const shouldRemember = event.target.checked
    setRemember(shouldRemember)
    saveEmailPreference(email, shouldRemember)
  }

  function saveEmailPreference(emailToSave, shouldRemember) {
    try {
      if (shouldRemember && emailToSave.trim()) {
        window.localStorage.setItem(rememberedEmailKey, emailToSave.trim())
      } else {
        window.localStorage.removeItem(rememberedEmailKey)
      }
      storageErrorNotified.current = false
    } catch {
      if (!storageErrorNotified.current) {
        toast.error('Hindi ma-update ang na-save na email sa browser na ito.')
        storageErrorNotified.current = true
      }
    }
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setIsSubmitting(true)

    try {
      await onLogin({ email, password, remember })
      saveEmailPreference(email, remember)
    } catch (loginError) {
      toast.error(loginError.message)
    } finally {
      setIsSubmitting(false)
    }
  }

  function backToLogin() {
    setPassword('')
    setShowPassword(false)
    setIsResetOpen(false)
    window.history.replaceState({}, '', '/login')
  }

  if (isResetOpen) {
    return <PasswordResetFlow initialEmail={email} onBackToLogin={backToLogin} />
  }

  return (
    <main className="login-layout">
      <section className="login-card" aria-labelledby="login-title">
        <div className="login-brand-panel">
          <img className="login-logo" src={technoshineLogo} alt="TechnoShine" />
        </div>

        <div className="login-content">
          <div className="login-heading">
            <h1 id="login-title">Admin Portal</h1>
            <p>Sign in to access your dashboard.</p>
          </div>

          <form className="login-form" onSubmit={handleSubmit}>
            <label htmlFor="email">Email address</label>
            <div className="login-input-wrap">
              <svg className="login-field-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <rect x="3.5" y="5" width="17" height="14" rx="2.5" />
                <path d="m4.5 7 7.5 5.5L19.5 7" />
              </svg>
              <input
                autoComplete="username"
                className="login-input"
                id="email"
                name="email"
                onChange={handleEmailChange}
                placeholder="name@technoshineph.com"
                required
                type="email"
                value={email}
              />
            </div>

            {email === adminEmail && (
              <div className="password-field-reveal">
                <label htmlFor="password">Password</label>
                <div className="login-input-wrap">
                  <svg className="login-field-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <rect x="4" y="10" width="16" height="11" rx="2.5" />
                    <path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3" />
                  </svg>
                  <input
                    autoComplete="current-password"
                    className="login-input login-password-input"
                    id="password"
                    name="password"
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="Enter your password"
                    required
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                  />
                  <button
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    aria-pressed={showPassword}
                    className="password-toggle"
                    onClick={() => setShowPassword((visible) => !visible)}
                    type="button"
                  >
                    {showPassword ? (
                      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
                        <path d="m3 3 18 18M10.6 10.6a2 2 0 0 0 2.8 2.8" />
                        <path d="M9.9 5.2A10.8 10.8 0 0 1 12 5c5.2 0 8.7 4.7 9.5 7-.3.8-1 1.9-2.1 3M6.2 6.2C3.9 7.7 2.8 10 2.5 12c.5 1.4 2.1 3.8 5.5 5.4A10 10 0 0 0 12 18c.7 0 1.3-.1 1.9-.2" />
                      </svg>
                    ) : (
                      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
                        <path d="M2.5 12s3.5-7 9.5-7 9.5 7 9.5 7-3.5 7-9.5 7-9.5-7-9.5-7Z" />
                        <circle cx="12" cy="12" r="3" />
                      </svg>
                    )}
                  </button>
                </div>
              </div>
            )}

            <div className="login-options">
              <label className="remember-option">
                <input
                  checked={remember}
                  onChange={handleRememberChange}
                  type="checkbox"
                />
                <span>Remember me</span>
              </label>
              <button
                className="forgot-link"
                onClick={() => setIsResetOpen(true)}
                type="button"
              >
                Forgot password?
              </button>
            </div>

            <button className="primary-button login-button" disabled={isSubmitting} type="submit">
              {isSubmitting ? 'Signing In...' : 'Sign In'}
            </button>
          </form>

          <div className="login-authorized">
            <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="M12 3 5 6v5c0 4.5 2.9 8.1 7 10 4.1-1.9 7-5.5 7-10V6l-7-3Z" />
              <path d="m9 12 2 2 4-4" />
            </svg>
            <span>Authorized Personnel Only</span>
          </div>
        </div>
      </section>

    </main>
  )
}

export default LoginPage
