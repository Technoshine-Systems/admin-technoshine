import { useCallback, useEffect, useState } from 'react'
import { getCounts } from '../services/api.js'

const metrics = [
  { key: 'liveVisitors', label: 'Live visitors', detail: 'Active in the last 2 minutes' },
  { key: 'totalVisits', label: 'Total visits', detail: 'Unique website visits' },
  { key: 'pageViews', label: 'Page views', detail: 'All recorded page views' },
  { key: 'employees', label: 'Team members', detail: 'Active employees' },
  { key: 'services', label: 'Services', detail: 'Service pages' },
  { key: 'galleryImages', label: 'Gallery images', detail: 'Published gallery items' },
  { key: 'contentSections', label: 'Content sections', detail: 'Website sections' },
  { key: 'testimonials', label: 'Testimonials', detail: 'Customer testimonials' },
]

function AdminDashboard({ session, notice, onLogout }) {
  const [counts, setCounts] = useState(null)
  const [error, setError] = useState('')
  const [isLoading, setIsLoading] = useState(true)

  const refreshCounts = useCallback(async () => {
    setError('')
    setIsLoading(true)
    try {
      setCounts(await getCounts())
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true

    getCounts()
      .then((currentCounts) => {
        if (active) {
          setCounts(currentCounts)
        }
      })
      .catch((requestError) => {
        if (active) {
          setError(requestError.message)
        }
      })
      .finally(() => {
        if (active) {
          setIsLoading(false)
        }
      })

    return () => {
      active = false
    }
  }, [])

  return (
    <div className="admin-layout">
      <aside className="sidebar">
        <a className="sidebar-brand" href="/" aria-label="TechnoShine admin home">
          <span className="brand-mark" aria-hidden="true">T</span>
          <span>TECHNOSHINE<span className="brand-light">PH</span></span>
        </a>

        <p className="nav-caption">WORKSPACE</p>
        <div className="nav-item nav-item-active">
          <span className="nav-icon" aria-hidden="true">▦</span>
          Overview
        </div>

        <div className="sidebar-bottom">
          <div className="user-avatar" aria-hidden="true">
            {(session.email || 'A').charAt(0).toUpperCase()}
          </div>
          <div className="user-info">
            <strong>Administrator</strong>
            <span>{session.email}</span>
          </div>
          <button className="logout-button" onClick={onLogout} title="Sign out" type="button">
            <span aria-hidden="true">↪</span>
            <span className="sr-only">Sign out</span>
          </button>
        </div>
      </aside>

      <main className="dashboard-main">
        <header className="topbar">
          <div className="breadcrumbs"><span>Workspace</span><span aria-hidden="true">/</span>Overview</div>
          <span className="connection-status"><span aria-hidden="true" /> Connected to API</span>
        </header>

        <div className="dashboard-content">
          {notice && <div className="alert dashboard-alert" role="alert">{notice}</div>}
          <section className="page-heading">
            <div>
              <p className="eyebrow">YOUR WEBSITE AT A GLANCE</p>
              <h1>Overview</h1>
              <p>Here’s what’s happening with your TechnoShine website.</p>
            </div>
            <button className="secondary-button" disabled={isLoading} onClick={refreshCounts} type="button">
              <span aria-hidden="true">↻</span>
              {isLoading ? 'Refreshing...' : 'Refresh'}
            </button>
          </section>

          {error && (
            <div className="alert dashboard-alert" role="alert">
              {error}
              <button className="alert-action" onClick={refreshCounts} type="button">Try again</button>
            </div>
          )}

          <section aria-label="Website statistics" className="metrics-grid">
            {metrics.map((metric, index) => (
              <article className="metric-card" key={metric.key}>
                <div className={`metric-icon metric-icon-${index % 4}`} aria-hidden="true">
                  {['◉', '↗', '▤', '◇'][index % 4]}
                </div>
                <p className="metric-label">{metric.label}</p>
                <p aria-live="polite" className="metric-value">
                  {isLoading ? <span className="skeleton" /> : (counts?.[metric.key] ?? '—').toLocaleString()}
                </p>
                <p className="metric-detail">{metric.detail}</p>
              </article>
            ))}
          </section>

          <section className="dashboard-note">
            <span className="note-dot" aria-hidden="true" />
            <div>
              <strong>Admin dashboard is ready</strong>
              <p>Statistics are loaded from your existing TechnoShine API.</p>
            </div>
          </section>
        </div>
      </main>
    </div>
  )
}

export default AdminDashboard
