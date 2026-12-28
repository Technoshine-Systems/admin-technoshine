import { useEffect, useState } from 'react'
import { getDashboard } from '../services/api.js'
import { getRole } from '../services/roles.js'
import { productNavigation } from '../services/productTables.js'
import ActivityLogPanel from './ActivityLogPanel.jsx'
import DatabaseTablePanel from './DatabaseTablePanel.jsx'
import EmployeesPanel from './EmployeesPanel.jsx'
import SocialReelsPanel from './SocialReelsPanel.jsx'
import { withNotification } from '../services/notifications.js'

const navigationItems = [
  { key: 'overview', label: 'Overview', icon: '▦' },
  { key: 'reels', label: 'Social Reels', icon: '▶' },
  { key: 'employees', label: 'Employees', icon: '♙' },
  { key: 'users', label: 'Users', icon: '♧', adminOnly: true },
  { key: 'galleryImages', label: 'Gallery Images', icon: '▧' },
  { key: 'serviceImages', label: 'Service Images', icon: '▧' },
  { key: 'servicePages', label: 'Service Pages', icon: '▤' },
  { key: 'contentSections', label: 'Content Sections', icon: '≡' },
  { key: 'activityLog', label: 'Activity Log', icon: '◷', adminOnly: true },
]

const productGroup = { label: 'Products', items: productNavigation }
const superAdminGroups = [
  { label: 'Admin', items: navigationItems.filter((item) => item.key === 'overview' || item.adminOnly) },
  { label: 'Main Page', items: navigationItems.filter((item) => item.key !== 'overview' && !item.adminOnly) },
  productGroup,
]

function getNavigationGroups(role) {
  if (role?.productsOnly) return [productGroup]
  if (role?.value === 'superadmin') return superAdminGroups
  return [{
    label: 'Workspace',
    items: navigationItems.filter((item) => item.key === 'overview' || (role && (!item.adminOnly || role.isAdmin))),
  }]
}

const metrics = [
  { key: 'liveVisitors', label: 'Visitor sessions', detail: 'Rows in visitor_sessions', adminOnly: true },
  { key: 'totalVisits', label: 'Visitor events', detail: 'Rows in visitor_events', adminOnly: true },
  { key: 'pageViews', label: 'Page views', detail: 'visitor_events page_view rows', adminOnly: true },
  { key: 'employees', label: 'Active employees', detail: 'Active rows in employees' },
  { key: 'services', label: 'Service pages', detail: 'Rows in service_pages' },
  { key: 'serviceImages', label: 'Service images', detail: 'Rows in service_images' },
  { key: 'galleryImages', label: 'Gallery images', detail: 'Rows in gallery_images' },
  { key: 'contentSections', label: 'Content sections', detail: 'Rows in content_sections' },
  { key: 'reels', label: 'Social reels', detail: 'Rows in social_reels' },
  { key: 'users', label: 'Users', detail: 'Accounts visible to you', adminOnly: true },
]

function AdminDashboard({ session, notice, onLogout }) {
  const [dashboard, setDashboard] = useState(null)
  const [selectedSection, setSelectedSection] = useState('overview')
  const [error, setError] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const role = getRole(dashboard?.role ?? session.role)
  const productsOnly = Boolean(role?.productsOnly)
  const groups = getNavigationGroups(role)
  const activeGroup = groups.find((group) => group.items.some((item) => item.key === selectedSection)) ?? groups[0]
  const activeItem = activeGroup.items.find((item) => item.key === selectedSection) ?? activeGroup.items[0]
  const activeSection = activeItem.key
  const visibleMetrics = metrics.filter((metric) => !metric.adminOnly || role?.isAdmin)

  async function refreshDashboard() {
    setError('')
    setIsLoading(true)
    try {
      const data = await withNotification(getDashboard, {
        loading: 'Refreshing dashboard...',
        success: 'Dashboard refreshed.',
      })
      setDashboard(data)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    if (productsOnly) return
    let active = true

    getDashboard()
      .then((data) => {
        if (active) {
          setDashboard(data)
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
  }, [productsOnly])

  return (
    <div className="admin-layout">
      <aside className="sidebar">
        <a
          className="sidebar-brand"
          href={productsOnly ? '/administrator/products' : '/'}
          aria-label={productsOnly ? 'Product catalog' : 'TechnoShine admin home'}
        >
          <span className="brand-mark" aria-hidden="true">T</span>
          <span>TECHNOSHINE<span className="brand-light">PH</span></span>
        </a>

        <nav aria-label="Workspace" className={`workspace-nav${groups.length > 1 ? ' grouped-nav' : ''}`}>
          {groups.map((group) => (
            <section className="nav-group" aria-label={group.label} key={group.label}>
              <h2 className="nav-caption">{productsOnly ? 'Product Tables' : group.label}</h2>
              {group.items.map((item) => (
                <button
                  aria-current={activeSection === item.key ? 'page' : undefined}
                  className={`nav-item${activeSection === item.key ? ' nav-item-active' : ''}`}
                  key={item.key}
                  onClick={() => setSelectedSection(item.key)}
                  type="button"
                >
                  <span className="nav-icon" aria-hidden="true">{item.icon}</span>
                  {item.label}
                </button>
              ))}
            </section>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="user-avatar" aria-hidden="true">
            {(session.email || 'A').charAt(0).toUpperCase()}
          </div>
          <div className="user-info">
            <strong>{role?.label ?? 'Unknown role'}</strong>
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
            <span>{activeGroup.label}</span>
            <span aria-hidden="true">/</span>
            {activeItem.label}
          </div>
          {productsOnly ? (
            <span>{role.label}</span>
          ) : (
            <span className={`connection-status${error ? ' connection-status-offline' : ''}`}>
              <span aria-hidden="true" />
              {isLoading ? 'Connecting to API' : error ? 'API unavailable' : 'Connected to API'}
            </span>
          )}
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
                  onClick={refreshDashboard}
                  type="button"
                >
                  <span aria-hidden="true">↻</span>
                  {isLoading ? 'Refreshing...' : 'Refresh'}
                </button>
              </section>

              {error && (
                <div className="alert dashboard-alert" role="alert">
                  {error}
                  <button className="alert-action" onClick={refreshDashboard} type="button">Try again</button>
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
                      {isLoading ? <span className="skeleton" /> : (dashboard?.counts[metric.key] ?? '—').toLocaleString()}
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
            <SocialReelsPanel role={role} />
          ) : activeSection === 'employees' ? (
            <EmployeesPanel role={role} />
          ) : activeSection === 'activityLog' ? (
            <ActivityLogPanel />
          ) : (
            <DatabaseTablePanel key={activeSection} section={activeSection} role={role} />
          )}
        </div>
      </main>
    </div>
  )
}

export default AdminDashboard
