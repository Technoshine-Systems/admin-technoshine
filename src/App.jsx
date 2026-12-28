import { useEffect, useState } from 'react'
import AdminDashboard from './components/AdminDashboard.jsx'
import LoginPage from './components/LoginPage.jsx'
import { getCurrentUser, login, logout, restoreSession, setUnauthorizedHandler } from './services/api.js'
import { workspacePath } from './services/roles.js'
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
  const [session, setSession] = useState(null)
  const [restoring, setRestoring] = useState(Boolean(initialSession.session))
  const [notice, setNotice] = useState(initialSession.notice)

  useEffect(() => {
    setUnauthorizedHandler((message) => {
      setSession(null)
      setNotice(message)
      window.history.replaceState(null, '', '/administrator/login')
    })
    return () => {
      setUnauthorizedHandler(null)
    }
  }, [])

  useEffect(() => {
    if (!initialSession.session) return

    // Verify the current role before displaying a workspace from a saved session.
    let active = true
    getCurrentUser()
      .then((user) => {
        if (active) setSession(user)
      })
      .catch((error) => {
        if (active) setNotice(error.message)
      })
      .finally(() => {
        if (active) setRestoring(false)
      })
    return () => {
      active = false
    }
  }, [initialSession])

  useEffect(() => {
    if (restoring) return
    function syncSessionRoute() {
      const route = window.location.pathname
      const target = session ? workspacePath(session.role) : '/administrator/login'
      if (route !== target && (session || route.startsWith('/administrator/'))) {
        window.history.replaceState(null, '', target)
      }
    }

    syncSessionRoute()
    window.addEventListener('popstate', syncSessionRoute)
    return () => window.removeEventListener('popstate', syncSessionRoute)
  }, [session, restoring])

  async function handleLogin(credentials) {
    const user = await login(credentials)
    setNotice('')
    setSession(user)
    window.history.pushState(null, '', workspacePath(user.role))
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
      window.history.replaceState(null, '', '/administrator/login')
    }
  }

  if (restoring) {
    return <p className="table-empty-state" role="status">Checking account access…</p>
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
