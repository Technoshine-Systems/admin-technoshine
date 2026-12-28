import { useCallback, useEffect, useState } from 'react'
import { getCounts } from '../services/api.js'
import ActivityLogPanel from './ActivityLogPanel.jsx'
import DatabaseTablePanel from './DatabaseTablePanel.jsx'
import EmployeesPanel from './EmployeesPanel.jsx'
import SocialReelsPanel from './SocialReelsPanel.jsx'
import { withNotification } from '../services/notifications.js'

const navigationItems = [
  { key: 'overview', label: 'Overview', icon: '▦' },
  { key: 'reels', label: 'Social Reels', icon: '▶' },
  { key: 'employees', label: 'Employees', icon: '♙' },
  { key: 'users', label: 'Users', icon: '♧', usersAccess: true },
  { key: 'galleryImages', label: 'Gallery Images', icon: '▧' },
  { key: 'serviceImages', label: 'Service Images', icon: '▧' },
  { key: 'servicePages', label: 'Service Pages', icon: '▤' },
  { key: 'contentSections', label: 'Content Sections', icon: '≡' },
  { key: 'activityLog', label: 'Activity Log', icon: '◷', adminOnly: true },
]

const metrics = [
  { key: 'liveVisitors', label: 'Visitor sessions', detail: 'Rows in visitor_sessions' },
  { key: 'totalVisits', label: 'Visitor events', detail: 'Rows in visitor_events' },
  { key: 'pageViews', label: 'Page views', detail: 'visitor_events page_view rows' },
  { key: 'employees', label: 'Active employees', detail: 'Active rows in employees' },
  { key: 'services', label: 'Service pages', detail: 'Rows in service_pages' },
  { key: 'serviceImages', label: 'Service images', detail: 'Rows in service_images' },
  { key: 'galleryImages', label: 'Gallery images', detail: 'Rows in gallery_images' },
  { key: 'contentSections', label: 'Content sections', detail: 'Rows in content_sections' },
  { key: 'reels', label: 'Social reels', detail: 'Rows in social_reels' },
  { key: 'users', label: 'Users', detail: 'Accounts in users (admin and superadmin)' },
]

function AdminDashboard({ session, notice, onLogout }) {
  const [counts, setCounts] = useState(null)
  const [activeSection, setActiveSection] = useState('overview')
  const [error, setError] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const isAdmin = (session.role || '').toLowerCase() === 'admin'
  const isSuperadmin = (session.role || '').toLowerCase() === 'superadmin'
  const canAccessUsers = isAdmin || isSuperadmin
  const visibleNavigationItems = navigationItems.filter(
    (item) => item.usersAccess ? canAccessUsers : !item.adminOnly || isAdmin,
  )
  const activeSectionLabel = visibleNavigationItems.find((item) => item.key === activeSection)?.label || 'Overview'
  const visibleMetrics = metrics.filter(
    (metric) => metric.key === 'users'
      ? canAccessUsers
      : !['liveVisitors', 'totalVisits', 'pageViews'].includes(metric.key) || isAdmin,
  )

  const refreshCounts = useCallback(async ({ notify = false } = {}) => {
    setError('')
    setIsLoading(true)
    try {
      const currentCounts = notify
        ? await withNotification(() => getCounts(isAdmin, canAccessUsers), {
          loading: 'Refreshing dashboard...',
          success: 'Dashboard refreshed.',
        })
        : await getCounts(isAdmin, canAccessUsers)
      setCounts(currentCounts)
    } catch (requestError) {
      if (!notify) {
        setError(requestError.message)
      }
    } finally {
      setIsLoading(false)
    }
  }, [isAdmin, canAccessUsers])

  useEffect(() => {
    let active = true

    getCounts(isAdmin, canAccessUsers)
      .then((currentCounts) => {
        if (active) {
          setCounts(currentCounts)
          setError('')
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
  }, [isAdmin, canAccessUsers])

  return (
    <div className="admin-layout">
      <aside className="sidebar">
        <a className="sidebar-brand" href="/" aria-label="TechnoShine admin home">
          <span className="brand-mark" aria-hidden="true">T</span>
          <span>TECHNOSHINE<span className="brand-light">PH</span></span>
        </a>

        <p className="nav-caption">WORKSPACE</p>
        <nav aria-label="Workspace" className="workspace-nav">
          {visibleNavigationItems.map((item) => (
            <button
              aria-current={activeSection === item.key ? 'page' : undefined}
              className={`nav-item${activeSection === item.key ? ' nav-item-active' : ''}`}
              key={item.key}
              onClick={() => setActiveSection(item.key)}
              type="button"
            >
              <span className="nav-icon" aria-hidden="true">{item.icon}</span>
              {item.label}
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="user-avatar" aria-hidden="true">
            {(session.email || 'A').charAt(0).toUpperCase()}
          </div>
          <div className="user-info">
            <strong>{isAdmin ? 'Administrator' : isSuperadmin ? 'Superadmin' : 'Editor'}</strong>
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
          <div className="breadcrumbs">
            <span>Workspace</span>
            <span aria-hidden="true">/</span>
            {activeSectionLabel}
          </div>
          <span className={`connection-status${error ? ' connection-status-offline' : ''}`}>
            <span aria-hidden="true" />
            {isLoading ? 'Connecting to API' : error ? 'API unavailable' : 'Connected to API'}
          </span>
        </header>

        <div className="dashboard-content">
          {notice && <div className="alert dashboard-alert" role="alert">{notice}</div>}
          {activeSection === 'overview' ? (
            <>
              <section className="page-heading">
                <div>
                  <p className="eyebrow">YOUR WEBSITE AT A GLANCE</p>
                  <h1>Overview</h1>
                  <p>Here’s what’s happening with your TechnoShine website.</p>
                </div>
                <button
                  className="secondary-button"
                  disabled={isLoading}
                  onClick={() => refreshCounts({ notify: true })}
                  type="button"
                >
                  <span aria-hidden="true">↻</span>
                  {isLoading ? 'Refreshing...' : 'Refresh'}
                </button>
              </section>

              {error && (
                <div className="alert dashboard-alert" role="alert">
                  {error}
                  <button className="alert-action" onClick={() => refreshCounts({ notify: true })} type="button">Try again</button>
                </div>
              )}

              <section aria-label="Website statistics" className="metrics-grid">
                {visibleMetrics.map((metric, index) => (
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
            </>
          ) : activeSection === 'reels' ? (
            <SocialReelsPanel />
          ) : activeSection === 'employees' ? (
            <EmployeesPanel />
          ) : activeSection === 'activityLog' ? (
            isAdmin ? <ActivityLogPanel /> : null
          ) : (
            <DatabaseTablePanel key={activeSection} section={activeSection} />
          )}
        </div>
      </main>
    </div>
  )
}

export default AdminDashboard
