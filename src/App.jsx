import { useEffect, useState } from 'react'
import AdminDashboard from './components/AdminDashboard.jsx'
import LoginPage from './components/LoginPage.jsx'
import { login, logout, restoreSession, setUnauthorizedHandler } from './services/api.js'
import { withNotification } from './services/notifications.js'
import './App.css'

function App() {
  const [initialSession] = useState(() => {
    try {
      return { session: restoreSession(), notice: '' }
    } catch (error) {
      return { session: null, notice: error.message }
    }
  })
  const [session, setSession] = useState(initialSession.session)
  const [notice, setNotice] = useState(initialSession.notice)

  useEffect(() => {
    setUnauthorizedHandler((message) => {
      setSession(null)
      setNotice(message)
    })
    return () => {
      setUnauthorizedHandler(null)
    }
  }, [])

  async function handleLogin(credentials) {
    const user = await login(credentials)
    setNotice('')
    setSession(user)
  }

  async function handleLogout() {
    try {
      await withNotification(() => logout(), {
        loading: 'Signing out...',
        success: 'Signed out successfully.',
      })
      setNotice('')
    } catch {
      setNotice('')
    } finally {
      setSession(null)
    }
  }

  if (!session) {
    return <LoginPage onLogin={handleLogin} connectionNotice={notice} />
  }

  return (
    <AdminDashboard
      session={session}
      notice={notice}
      onLogout={handleLogout}
    />
  )
}

export default App
