import { useState } from 'react'
import { toast } from 'sonner'
import technoshineLogo from '../assets/technoshine-white.png'
import {
  requestPasswordReset,
  updatePassword,
  verifyPasswordReset,
} from '../services/api.js'

const passwordRules = [
  { label: 'At least 12 characters', test: (value) => value.length >= 12 },
  { label: 'One lowercase letter', test: (value) => /[a-z]/.test(value) },
  { label: 'One uppercase letter', test: (value) => /[A-Z]/.test(value) },
  { label: 'One number', test: (value) => /\d/.test(value) },
  { label: 'One special character', test: (value) => /[^A-Za-z0-9]/.test(value) },
]

function PasswordResetFlow({ initialEmail, onBackToLogin }) {
  const [step, setStep] = useState('request')
  const [email, setEmail] = useState(initialEmail)
  const [otp, setOtp] = useState('')
  const [resetAuthorization, setResetAuthorization] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const passwordRuleResults = passwordRules.map((rule) => ({
    ...rule,
    passed: rule.test(newPassword),
  }))
  const passwordStrength = passwordRuleResults.filter((rule) => rule.passed).length
  const passwordsMatch = confirmPassword !== '' && newPassword === confirmPassword
  const passwordIsStrong = passwordStrength === passwordRules.length

  async function handleRequestCode(event) {
    event.preventDefault()
    setIsSubmitting(true)

    try {
      await requestPasswordReset(email.trim())
      setOtp('')
      setStep('verify')
      toast.success('Kung rehistrado ang email, may ipapadalang verification code.')
    } catch (error) {
      toast.error(error.message)
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleVerifyCode(event) {
    event.preventDefault()
    setIsSubmitting(true)

    try {
      const authorization = await verifyPasswordReset({ email: email.trim(), otp })
      setResetAuthorization(authorization)
      setOtp('')
      setStep('password')
    } catch (error) {
      toast.error(error.message)
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleUpdatePassword(event) {
    event.preventDefault()
    if (!resetAuthorization || !passwordIsStrong || !passwordsMatch) {
      return
    }

    setIsSubmitting(true)
    try {
      await updatePassword({
        resetAuthorization,
        newPassword,
        confirmPassword,
      })
      setResetAuthorization('')
      setNewPassword('')
      setConfirmPassword('')
      setStep('success')
    } catch (error) {
      toast.error(error.message)
    } finally {
      setIsSubmitting(false)
    }
  }

  const stepContent = {
    request: {
      title: 'Reset your password',
      description: 'Enter your registered company email to request a verification code.',
    },
    verify: {
      title: 'Verify your email',
      description: 'Enter the 6-digit code sent to your company email address.',
    },
    password: {
      title: 'Create New Password',
      description: 'Choose a strong password to secure your admin account.',
    },
    success: {
      title: 'Password updated',
      description: 'Your password has been changed. You can now sign in with it.',
    },
  }[step]

  return (
    <main className="login-layout">
      <section className="login-card reset-flow-card" aria-labelledby="reset-flow-title">
        <div className="login-brand-panel">
          <img className="login-logo" src={technoshineLogo} alt="TechnoShine" />
        </div>

        <div className="login-content">
          <div className="login-heading">
            <p className="eyebrow">ACCOUNT RECOVERY</p>
            <h1 id="reset-flow-title">{stepContent.title}</h1>
            <p>{stepContent.description}</p>
          </div>

          {step === 'request' && (
            <form className="reset-form" onSubmit={handleRequestCode}>
              <label htmlFor="reset-email">Company email address</label>
              <input
                autoComplete="email"
                autoFocus
                className="login-input reset-input"
                id="reset-email"
                maxLength={254}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="name@technoshineph.com"
                required
                type="email"
                value={email}
              />
              <button className="primary-button reset-submit-button" disabled={isSubmitting} type="submit">
                {isSubmitting ? 'Sending Code...' : 'Send Verification Code'}
              </button>
              <p className="reset-note">
                Kung may account na rehistrado sa email, matatanggap mo ang code. Huwag itong ibahagi.
              </p>
            </form>
          )}

          {step === 'verify' && (
            <form className="reset-form" onSubmit={handleVerifyCode}>
              <label htmlFor="reset-otp">6-digit verification code</label>
              <input
                autoComplete="one-time-code"
                autoFocus
                className="login-input reset-input reset-otp-input"
                id="reset-otp"
                inputMode="numeric"
                maxLength={6}
                onChange={(event) => setOtp(event.target.value.replace(/\D/g, '').slice(0, 6))}
                pattern="[0-9]{6}"
                placeholder="000000"
                required
                type="text"
                value={otp}
              />
              <button className="primary-button reset-submit-button" disabled={isSubmitting || otp.length !== 6} type="submit">
                {isSubmitting ? 'Verifying...' : 'Verify Code'}
              </button>
              <button
                className="reset-secondary-action"
                disabled={isSubmitting}
                onClick={handleRequestCode}
                type="button"
              >
                Resend verification code
              </button>
              <p className="reset-note">The code expires after 10 minutes. You can request up to 3 codes every 15 minutes.</p>
            </form>
          )}

          {step === 'password' && resetAuthorization && (
            <form className="reset-form" onSubmit={handleUpdatePassword}>
              <label htmlFor="new-password">New Password</label>
              <div className="login-input-wrap">
                <input
                  autoComplete="new-password"
                  autoFocus
                  className="login-input reset-input login-password-input"
                  id="new-password"
                  maxLength={72}
                  onChange={(event) => setNewPassword(event.target.value)}
                  required
                  type={showPassword ? 'text' : 'password'}
                  value={newPassword}
                />
                <button
                  aria-label={showPassword ? 'Hide passwords' : 'Show passwords'}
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

              <div className="reset-strength" aria-live="polite">
                <div className="reset-strength-heading">
                  <span>Password strength</span>
                  <span className={`reset-strength-label strength-${passwordStrength}`}>
                    {newPassword === '' ? 'Not set' : passwordStrength === 5 ? 'Strong' : passwordStrength >= 3 ? 'Fair' : 'Weak'}
                  </span>
                </div>
                <div className="reset-strength-meter" aria-hidden="true">
                  {passwordRules.map((rule, index) => (
                    <span
                      className={index < passwordStrength ? `strength-fill strength-${passwordStrength}` : ''}
                      key={rule.label}
                    />
                  ))}
                </div>
                <ul className="password-requirements">
                  {passwordRuleResults.map((rule) => (
                    <li className={rule.passed ? 'requirement-met' : ''} key={rule.label}>
                      {rule.label}
                    </li>
                  ))}
                </ul>
              </div>

              <label htmlFor="confirm-password">Confirm New Password</label>
              <input
                autoComplete="new-password"
                className="login-input reset-input"
                id="confirm-password"
                maxLength={72}
                onChange={(event) => setConfirmPassword(event.target.value)}
                required
                type={showPassword ? 'text' : 'password'}
                value={confirmPassword}
              />
              {confirmPassword !== '' && !passwordsMatch && (
                <p className="reset-validation-error" role="alert">Passwords do not match.</p>
              )}
              <button
                className="primary-button reset-submit-button"
                disabled={isSubmitting || !passwordIsStrong || !passwordsMatch}
                type="submit"
              >
                {isSubmitting ? 'Updating Password...' : 'Update Password'}
              </button>
            </form>
          )}

          {step === 'success' && (
            <div className="reset-success">
              <p className="reset-success-message" role="status">Password successfully updated!</p>
              <button className="primary-button login-button" onClick={onBackToLogin} type="button">
                Back to Login
              </button>
            </div>
          )}

          {step !== 'success' && (
            <button className="reset-back-link" onClick={onBackToLogin} type="button">
              Back to Login
            </button>
          )}
        </div>
      </section>
    </main>
  )
}

export default PasswordResetFlow
