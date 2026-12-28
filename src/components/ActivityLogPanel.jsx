import { useEffect, useState } from 'react'
import { getAuditLogs } from '../services/api.js'

function formatValue(value) {
  if (value === null || value === undefined || value === '') {
    return '—'
  }
  return typeof value === 'object' ? JSON.stringify(value) : String(value)
}

function ActivityLogPanel() {
  const [records, setRecords] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')

  async function loadRecords() {
    setIsLoading(true)
    setError('')
    try {
      setRecords(await getAuditLogs())
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    let active = true

    getAuditLogs()
      .then((loadedRecords) => {
        if (active) {
          setRecords(loadedRecords)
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

  const columns = [...new Set(records.flatMap((record) => Object.keys(record)))]

  return (
    <>
      <section className="page-heading">
        <div>
          <p className="eyebrow">ADMINISTRATION</p>
          <h1>Activity Log</h1>
          <p>Review recorded activity from the audit_logs table.</p>
        </div>
        <button
          className="secondary-button"
          disabled={isLoading}
          onClick={loadRecords}
          type="button"
        >
          <span aria-hidden="true">↻</span>
          {isLoading ? 'Loading...' : 'Refresh'}
        </button>
      </section>

      {error && (
        <div className="alert dashboard-alert" role="alert">
          {error}
          <button className="alert-action" disabled={isLoading} onClick={loadRecords} type="button">
            Try again
          </button>
        </div>
      )}

      {isLoading ? (
        <p className="table-empty-state" aria-live="polite">Loading activity log...</p>
      ) : !error && records.length === 0 ? (
        <p className="table-empty-state">No activity has been recorded yet.</p>
      ) : !error ? (
        <div className="table-scroll">
          <table className="admin-table">
            <thead>
              <tr>
                {columns.map((column) => (
                  <th key={column} scope="col">{column.replaceAll('_', ' ')}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {records.map((record, index) => (
                <tr key={record.id ?? index}>
                  {columns.map((column) => {
                    const value = formatValue(record[column])
                    return <td key={column} title={value}>{value}</td>
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </>
  )
}

export default ActivityLogPanel
