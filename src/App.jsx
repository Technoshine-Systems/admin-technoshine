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
  const [route, setRoute] = useState(() => window.location.pathname)

  useEffect(() => {
    setUnauthorizedHandler((message) => {
      setSession(null)
      setNotice(message)
      window.history.replaceState(null, '', '/administrator/login')
      setRoute('/administrator/login')
    })
    return () => {
      setUnauthorizedHandler(null)
    }
  }, [])

  useEffect(() => {
    const handlePopState = () => setRoute(window.location.pathname)
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  useEffect(() => {
    if (session && (route === '/' || route === '/administrator/login')) {
      window.history.replaceState(null, '', '/administrator/dashboard')
      setRoute('/administrator/dashboard')
    }
    if (!session && route === '/administrator/dashboard') {
      window.history.replaceState(null, '', '/administrator/login')
      setRoute('/administrator/login')
    }
  }, [route, session])

  async function handleLogin(credentials) {
    const user = await login(credentials)
    setNotice('')
    setSession(user)
    window.history.pushState(null, '', '/administrator/dashboard')
    setRoute('/administrator/dashboard')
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
      setRoute('/administrator/login')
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
