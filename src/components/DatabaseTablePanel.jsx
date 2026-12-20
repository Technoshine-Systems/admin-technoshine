import { useEffect, useState } from 'react'
import {
  getContentSections,
  getGalleryImages,
  getServices,
  getUsers,
} from '../services/api.js'

const tableViews = {
  users: {
    title: 'Users',
    description: 'Accounts registered in the users table.',
    load: getUsers,
    columns: [
      { label: 'ID', value: (row) => row.id },
      { label: 'Email', value: (row) => row.email },
      { label: 'Role', value: (row) => row.role },
      { label: 'Created', value: (row) => row.createdAt },
    ],
  },
  galleryImages: {
    title: 'Gallery Images',
    description: 'Records stored in the gallery_images table.',
    load: getGalleryImages,
    columns: [
      { label: 'ID', value: (row) => row.id },
      { label: 'Title', value: (row) => row.title },
      { label: 'Location', value: (row) => row.location },
      { label: 'Image URL', value: (row) => row.imageUrl },
      { label: 'Alt text', value: (row) => row.altText },
      { label: 'Order', value: (row) => row.sortOrder },
      { label: 'Featured', value: (row) => row.isFeatured },
      { label: 'Hero', value: (row) => row.isHero },
      { label: 'Published', value: (row) => row.isPublished },
    ],
  },
  servicePages: {
    title: 'Service Pages',
    description: 'Records stored in the service_pages table.',
    load: async () => (await getServices()).map((service) => ({
      ...service,
      imageCount: service.images.length,
    })),
    columns: [
      { label: 'Slug', value: (row) => row.slug },
      { label: 'Title', value: (row) => row.title },
      { label: 'Summary', value: (row) => row.summary },
      { label: 'Hero image URL', value: (row) => row.heroImageUrl },
      { label: 'Images', value: (row) => row.imageCount },
    ],
  },
  serviceImages: {
    title: 'Service Images',
    description: 'Records stored in the service_images table.',
    load: async () => (await getServices()).flatMap((service) =>
      service.images.map((image) => ({
        ...image,
        serviceSlug: service.slug,
      })),
    ),
    columns: [
      { label: 'ID', value: (row) => row.id },
      { label: 'Service', value: (row) => row.serviceSlug },
      { label: 'Image URL', value: (row) => row.imageUrl },
      { label: 'Alt text', value: (row) => row.altText },
      { label: 'Caption', value: (row) => row.caption },
      { label: 'Order', value: (row) => row.sortOrder },
    ],
  },
  contentSections: {
    title: 'Content Sections',
    description: 'Records stored in the content_sections table.',
    load: getContentSections,
    columns: [
      { label: 'Key', value: (row) => row.key },
      { label: 'Title', value: (row) => row.title },
      { label: 'Body', value: (row) => row.body },
      { label: 'Updated', value: (row) => row.updatedAt },
    ],
  },
}

function DatabaseTablePanel({ section }) {
  const view = tableViews[section]
  const [records, setRecords] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let active = true

    view.load()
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
  }, [view, reloadKey])

  return (
    <>
      <section className="page-heading">
        <div>
          <p className="eyebrow">DATABASE TABLE</p>
          <h1>{view.title}</h1>
          <p>{view.description}</p>
        </div>
        <button
          className="secondary-button"
          disabled={isLoading}
          onClick={() => {
            setIsLoading(true)
            setError('')
            setReloadKey((key) => key + 1)
          }}
          type="button"
        >
          <span aria-hidden="true">↻</span>
          {isLoading ? 'Loading...' : 'Refresh'}
        </button>
      </section>

      {error && (
        <div className="alert dashboard-alert" role="alert">
          {error}
          <button
            className="alert-action"
            disabled={isLoading}
            onClick={() => {
              setIsLoading(true)
              setError('')
              setReloadKey((key) => key + 1)
            }}
            type="button"
          >
            Try again
          </button>
        </div>
      )}

      {isLoading ? (
        <p className="table-empty-state" aria-live="polite">Loading {view.title.toLowerCase()}...</p>
      ) : !error ? (
        <div className="table-scroll">
          <table className="admin-table">
            <thead>
              <tr>
                {view.columns.map((column) => <th key={column.label} scope="col">{column.label}</th>)}
              </tr>
            </thead>
            <tbody>
              {records.map((record, index) => (
                <tr key={record.id || record.key || record.slug || record.email || index}>
                  {view.columns.map((column) => {
                    const value = column.value(record)
                    return (
                      <td key={column.label} title={String(value ?? '')}>
                        {typeof value === 'boolean'
                          ? (value ? 'Yes' : 'No')
                          : value === null || value === undefined || value === ''
                            ? '—'
                            : value}
                      </td>
                    )
                  })}
                </tr>
              ))}
              {records.length === 0 && (
                <tr>
                  <td className="table-empty-state" colSpan={view.columns.length}>No records found.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      ) : null}
    </>
  )
}

export default DatabaseTablePanel
