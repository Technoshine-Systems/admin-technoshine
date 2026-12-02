import { useEffect, useState } from 'react'
import AdminDashboard from './components/AdminDashboard.jsx'
import LoginPage from './components/LoginPage.jsx'
import { getSession, login, logout } from './services/api.js'
import './App.css'

function App() {
  const [session, setSession] = useState(null)
  const [status, setStatus] = useState('checking')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    let active = true

    getSession()
      .then((currentSession) => {
        if (active) {
          setSession(currentSession)
          setStatus('ready')
        }
      })
      .catch((error) => {
        if (active) {
          setNotice(error.message)
          setStatus('ready')
        }
      })

    return () => {
      active = false
    }
  }, [])

  async function handleLogin(credentials) {
    const newSession = await login(credentials)
    setNotice('')
    setSession(newSession)
  }

  async function handleLogout() {
    try {
      await logout()
      setSession(null)
      setNotice('')
    } catch (error) {
      setNotice(error.message)
    }
  }

  if (status === 'checking') {
    return (
      <main className="loading-screen" aria-live="polite">
        <span className="brand-mark" aria-hidden="true">T</span>
        <p>Connecting to TechnoShine...</p>
      </main>
    )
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
