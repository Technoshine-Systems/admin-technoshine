import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import {
  createContentSection,
  createGalleryImage,
  createService,
  createServiceImage,
  createUser,
  deleteContentSection,
  deleteGalleryImage,
  deleteService,
  deleteServiceImage,
  getContentSections,
  getGalleryImages,
  getServiceImages,
  getServices,
  getUsers,
  updateContentSection,
  updateGalleryImage,
  updateService,
  updateServiceImage,
} from '../services/api.js'
import { withNotification } from '../services/notifications.js'
import { getRole, userRoleOptions } from '../services/roles.js'
import { productTables } from '../services/productTables.js'
import ProductFields from './ProductFields.jsx'

const tableViews = {
  users: {
    title: 'Users',
    description: 'Choose a role for each new account and share the initial password privately.',
    load: getUsers,
    create: createUser,
    createFields: [
      { key: 'name', label: 'Name (optional)', maxLength: 120 },
      { key: 'email', label: 'Email', required: true, type: 'email' },
      { key: 'password', label: 'Initial password', required: true, type: 'password' },
      {
        key: 'role',
        label: 'Role',
        required: true,
        type: 'select',
        options: userRoleOptions,
      },
    ],
    columns: [
      { label: 'ID', value: (row) => row.id },
      { label: 'Name', value: (row) => row.name },
      { label: 'Email', value: (row) => row.email },
      { label: 'Role', value: (row) => getRole(row.role)?.label ?? row.role },
      { label: 'Created', value: (row) => row.created_at ?? row.createdAt },
    ],
  },
  galleryImages: {
    title: 'Gallery Images',
    description: 'Records stored in the gallery_images table.',
    load: getGalleryImages,
    id: (row) => row.id,
    primaryField: 'id',
    fields: [
      { key: 'id', label: 'ID', required: true },
      { key: 'title', label: 'Title', required: true },
      {
        key: 'image_file',
        label: 'Image file',
        required: true,
        type: 'file',
        accept: 'image/jpeg,image/png,image/gif,image/webp',
      },
      { key: 'location', label: 'Location' },
      { key: 'image_url', label: 'Image URL', required: true },
      { key: 'alt_text', label: 'Alt text' },
      { key: 'sort_order', label: 'Order', type: 'number' },
      { key: 'is_featured', label: 'Featured', type: 'checkbox' },
      { key: 'is_hero', label: 'Hero', type: 'checkbox' },
      { key: 'is_published', label: 'Published', type: 'checkbox' },
    ],
    columns: [
      { label: 'ID', value: (row) => row.id },
      { label: 'Title', value: (row) => row.title },
      { label: 'Location', value: (row) => row.location },
      { label: 'Image URL', value: (row) => row.image_url ?? row.imageUrl },
      { label: 'Alt text', value: (row) => row.alt_text ?? row.altText },
      { label: 'Order', value: (row) => row.sort_order ?? row.sortOrder },
      { label: 'Featured', value: (row) => row.is_featured ?? row.isFeatured },
      { label: 'Hero', value: (row) => row.is_hero ?? row.isHero },
      { label: 'Published', value: (row) => row.is_published ?? row.isPublished },
    ],
  },
  servicePages: {
    title: 'Service Pages',
    description: 'Records stored in the service_pages table.',
    load: getServices,
    id: (row) => row.id,
    primaryField: 'slug',
    fields: [
      { key: 'slug', label: 'Slug', required: true },
      { key: 'title', label: 'Title', required: true },
      { key: 'summary', label: 'Summary' },
      { key: 'hero_image_url', label: 'Hero image URL' },
    ],
    columns: [
      { label: 'Slug', value: (row) => row.slug },
      { label: 'Title', value: (row) => row.title },
      { label: 'Summary', value: (row) => row.summary },
      { label: 'Hero image URL', value: (row) => row.hero_image_url ?? row.heroImageUrl },
    ],
  },
  serviceImages: {
    title: 'Service Images',
    description: 'Records stored in the service_images table.',
    load: getServiceImages,
    id: (row) => row.id,
    fields: [
      { key: 'service_slug', label: 'Service', required: true, type: 'select' },
      {
        key: 'image_file',
        label: 'Image file',
        required: true,
        type: 'file',
        accept: 'image/jpeg,image/png,image/gif,image/webp',
      },
      { key: 'image_url', label: 'Image URL', required: true, type: 'url' },
      { key: 'alt_text', label: 'Alt text' },
      { key: 'caption', label: 'Caption' },
      { key: 'sort_order', label: 'Order', type: 'number' },
    ],
    columns: [
      { label: 'ID', value: (row) => row.id },
      { label: 'Service', value: (row) => row.service_slug ?? row.serviceSlug },
      { label: 'Image URL', value: (row) => row.image_url ?? row.imageUrl },
      { label: 'Alt text', value: (row) => row.alt_text ?? row.altText },
      { label: 'Caption', value: (row) => row.caption },
      { label: 'Order', value: (row) => row.sort_order ?? row.sortOrder },
    ],
  },
  contentSections: {
    title: 'Content Sections',
    description: 'Records stored in the content_sections table.',
    load: getContentSections,
    id: (row) => row.id,
    primaryField: 'section_key',
    fields: [
      { key: 'section_key', label: 'Key', required: true },
      { key: 'title', label: 'Title', required: true },
      { key: 'body_text', label: 'Body text', type: 'textarea' },
      { key: 'body_json', label: 'Body JSON', type: 'textarea' },
    ],
    columns: [
      { label: 'Key', value: (row) => row.section_key ?? row.key },
      { label: 'Title', value: (row) => row.title },
      { label: 'Body', value: (row) => row.body_text ?? row.body_json ?? row.body },
      { label: 'Updated', value: (row) => row.updated_at ?? row.updatedAt },
    ],
  },
}

function createRecord(view, fields = view.fields ?? view.createFields) {
  return Object.fromEntries(fields.map(({ key, type, options, defaultValue }) => [
    key,
    defaultValue ?? (type === 'checkbox' ? false : type === 'number' ? 0 : options?.[0]?.value ?? ''),
  ]))
}

function getEditableRecord(section, record) {
  if (section !== 'serviceImages') {
    return { ...record }
  }

  return {
    ...record,
    service_slug: record.service_slug ?? record.serviceSlug ?? '',
    image_url: record.image_url ?? record.imageUrl ?? '',
    alt_text: record.alt_text ?? record.altText ?? '',
    sort_order: record.sort_order ?? record.sortOrder ?? 0,
  }
}

function getFormFields(section, fields, isEditing) {
  if (section === 'serviceImages') {
    return fields.filter(({ key }) =>
      key !== 'image_url' && (isEditing || key !== 'sort_order'),
    )
  }

  if (section === 'galleryImages') {
    return fields.filter(({ key }) => (isEditing
      ? !['image_url', 'sort_order', 'is_hero'].includes(key)
      : !['id', 'location', 'image_url', 'sort_order', 'is_hero'].includes(key)))
  }

  return fields
}

function getOperations(section) {
  return {
    galleryImages: [createGalleryImage, updateGalleryImage, deleteGalleryImage],
    servicePages: [createService, updateService, deleteService],
    serviceImages: [createServiceImage, updateServiceImage, deleteServiceImage],
    contentSections: [createContentSection, updateContentSection, deleteContentSection],
  }[section]
}

function DatabaseTablePanel({ section, role }) {
  const isProduct = Object.hasOwn(productTables, section)
  const view = isProduct ? productTables[section] : tableViews[section]
  const singular = view.singular ?? view.title.slice(0, -1)
  const isUsers = section === 'users'
  const readOnly = view.readOnly || (isProduct && role.productAccess !== 'manage')
  const canAdd = isUsers ? role.isAdmin : !readOnly && role.canAdd
  const canEdit = !isUsers && !readOnly && role.canEdit
  const canDelete = !isUsers && !isProduct && role.canDelete
  const showActions = Boolean(canEdit || canDelete)
  const [records, setRecords] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [editing, setEditing] = useState(null)
  const [hasLoaded, setHasLoaded] = useState(false)
  const [services, setServices] = useState([])
  const needsServices = section === 'serviceImages' && Boolean(canAdd || canEdit)
  const [isLoadingServices, setIsLoadingServices] = useState(needsServices)

  useEffect(() => {
    let active = true

    view.load()
      .then((loadedRecords) => {
        if (active) {
          setRecords(loadedRecords)
          setHasLoaded(true)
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

  useEffect(() => {
    if (!needsServices) {
      return undefined
    }

    let active = true
    getServices()
      .then((loadedServices) => {
        if (active) {
          setServices(loadedServices)
        }
      })
      .catch((requestError) => {
        if (active) {
          setError(requestError.message)
        }
      })
      .finally(() => {
        if (active) {
          setIsLoadingServices(false)
        }
      })

    return () => {
      active = false
    }
  }, [needsServices])

  function reload() {
    setIsLoading(true)
    setError('')
    setReloadKey((key) => key + 1)
  }

  async function refreshRecords() {
    setIsLoading(true)
    setError('')
    try {
      const loadedRecords = await withNotification(
        () => view.load(),
        {
          loading: `Refreshing ${view.title.toLowerCase()}...`,
          success: `${view.title} refreshed.`,
        },
      )
      setRecords(loadedRecords)
      setHasLoaded(true)
    } catch {
      return
    } finally {
      setIsLoading(false)
    }
  }

  function updateField(key, value) {
    setEditing((current) => ({ ...current, record: { ...current.record, [key]: value } }))
  }

  async function saveRecord(event) {
    event.preventDefault()
    if (editing.original ? !canEdit : !canAdd) {
      return
    }
    const createOnly = Boolean(editing.createOnly)
    const operations = getOperations(section)
    const createRecordRequest = view.create ?? operations?.[0]
    const updateRecordRequest = view.update ?? operations?.[1]
    const fields = getFormFields(
      section,
      createOnly ? view.createFields : view.fields,
      Boolean(editing.original),
    )
    const id = editing.original ? view.id(editing.original) : null
    const record = Object.fromEntries(fields.filter(({ type }) => type !== 'file').filter(({ key }) =>
      !(editing.original && key === view.primaryField),
    ).map(({ key }) => [
      key,
      editing.record[key],
    ]))
    setIsSaving(true)
    setError('')
    setStatus('')

    try {
      const recordLabel = singular.toLowerCase()
      await withNotification(async () => {
        if (isProduct) {
          for (const field of fields) {
            const value = record[field.key]
            if (value === '' && !field.required) {
              record[field.key] = null
            } else if (field.json && value) {
              try {
                JSON.parse(value)
              } catch {
                throw new Error(`${field.label} must contain valid JSON.`)
              }
            }
          }
        }
        if (section === 'contentSections' && typeof record.body_json === 'string' && record.body_json.trim()) {
          try {
            record.body_json = JSON.parse(record.body_json)
          } catch {
            throw new Error('Body JSON must contain valid JSON.')
          }
        }

        if (section === 'galleryImages' && !editing.original) {
          const imageFile = editing.record.image_file
          if (!(imageFile instanceof File)) {
            throw new Error('Choose an image file to upload.')
          }
          if (imageFile.size > 10 * 1024 * 1024) {
            throw new Error('The image file must not exceed 10 MB.')
          }
          const formData = new FormData()
          formData.append('title', record.title)
          formData.append('image', imageFile)
          formData.append('alt_text', String(record.alt_text ?? ''))
          formData.append('is_featured', record.is_featured ? '1' : '0')
          formData.append('is_published', record.is_published ? '1' : '0')
          await createRecordRequest(formData)
          return
        }

        if (section === 'galleryImages' && editing.original && editing.record.image_file instanceof File) {
          const imageFile = editing.record.image_file
          if (imageFile.size > 10 * 1024 * 1024) {
            throw new Error('The image file must not exceed 10 MB.')
          }
          const formData = new FormData()
          formData.append('image', imageFile)
          for (const [field, value] of Object.entries(record)) {
            formData.append(field, typeof value === 'boolean' ? (value ? '1' : '0') : String(value ?? ''))
          }
          await updateRecordRequest(id, formData)
          return
        }

        if (section === 'serviceImages' && !editing.original) {
          const imageFile = editing.record.image_file
          if (!(imageFile instanceof File)) {
            throw new Error('Choose an image file to upload.')
          }
          if (!services.some((service) => service.slug === record.service_slug)) {
            throw new Error('Choose a service that already exists before uploading its image.')
          }
          if (imageFile.size > 10 * 1024 * 1024) {
            throw new Error('The image file must not exceed 10 MB.')
          }
          const formData = new FormData()
          formData.append('service_slug', record.service_slug)
          formData.append('image', imageFile)
          for (const field of ['alt_text', 'caption']) {
            formData.append(field, String(record[field] ?? ''))
          }
          await createRecordRequest(formData)
          return
        }

        if (section === 'serviceImages' && editing.original && editing.record.image_file instanceof File) {
          const imageFile = editing.record.image_file
          if (!services.some((service) => service.slug === record.service_slug)) {
            throw new Error('Choose a service that already exists before uploading its image.')
          }
          if (imageFile.size > 10 * 1024 * 1024) {
            throw new Error('The image file must not exceed 10 MB.')
          }
          const formData = new FormData()
          formData.append('service_slug', record.service_slug)
          formData.append('image', imageFile)
          for (const field of ['alt_text', 'caption', 'sort_order']) {
            formData.append(field, String(record[field] ?? ''))
          }
          await updateRecordRequest(id, formData)
          return
        }

        if (createOnly) {
          await createRecordRequest(record)
        } else if (editing.original) {
          if (id === null || id === undefined || id === '') {
            throw new Error('This record does not include an ID required by the API to update it.')
          }
          await updateRecordRequest(id, record)
        } else {
          await createRecordRequest(record)
        }
      }, {
        loading: `${editing.original ? 'Saving' : 'Adding'} ${recordLabel}...`,
        success: `${recordLabel.charAt(0).toUpperCase()}${recordLabel.slice(1)} ${editing.original ? 'updated' : 'added'} successfully.`,
      })
      setEditing(null)
      setStatus(createOnly ? 'User created successfully.' : `${singular} saved successfully.`)
      reload()
    } catch {
      return
    } finally {
      setIsSaving(false)
    }
  }

  async function deleteRecord(record) {
    if (!canDelete) {
      return
    }
    const id = view.id(record)
    if (id === null || id === undefined || id === '') {
      toast.error('This record does not include an ID required by the API to delete it.')
      return
    }
    const confirmation = section === 'servicePages'
      ? `Permanently delete "${record.title}" (/services/${record.slug}) and any linked service image records?`
      : `Permanently delete this ${view.title.toLowerCase()} record?`
    if (!window.confirm(confirmation)) {
      return
    }

    setError('')
    setStatus('')
    setIsSaving(true)
    try {
      const recordLabel = view.title.slice(0, -1).toLowerCase()
      await withNotification(
        () => getOperations(section)[2](id),
        { loading: `Deleting ${recordLabel}...`, success: `${recordLabel} deleted successfully.` },
      )
      setStatus('Record deleted successfully.')
      reload()
    } catch {
      return
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <>
      <section className="page-heading">
        <div>
          <p className="eyebrow">{isUsers ? 'ADMINISTRATION' : isProduct ? 'PRODUCTS' : 'WEBSITE CONTENT'}</p>
          <h1>{view.title}</h1>
          <p>{isProduct && role.productAccess === 'view' ? 'Read-only access to product records.' : view.description}</p>
        </div>
        <div className="table-actions-cell">
          {canAdd && (
            <button
              className="secondary-button"
              disabled={
                isLoading
                || Boolean(editing)
                || (section === 'serviceImages' && (isLoadingServices || services.length === 0))
              }
              onClick={() => setEditing({
                record: {
                  ...createRecord(view),
                  ...(section === 'serviceImages' ? { service_slug: services[0]?.slug ?? '' } : {}),
                },
                original: null,
                createOnly: isUsers,
              })}
              type="button"
            >
              <span aria-hidden="true">＋</span>
              {section === 'serviceImages' && isLoadingServices
                ? 'Loading services...'
                : `Add ${singular}`}
            </button>
          )}
          <button className="secondary-button" disabled={isLoading} onClick={refreshRecords} type="button">
            <span aria-hidden="true">↻</span>
            {isLoading ? 'Loading...' : 'Refresh'}
          </button>
        </div>
      </section>

      {error && <div className="alert dashboard-alert" role="alert">{error}</div>}
      {status && <p className="table-status" role="status">{status}</p>}
      {needsServices && !isLoadingServices && !error && services.length === 0 && (
        <div className="alert dashboard-alert" role="alert">
          Add a service page before uploading an image for it.
        </div>
      )}

      {editing && (editing.original ? canEdit : canAdd) && (
        <form className={isProduct ? 'table-scroll product-form' : 'table-scroll'} onSubmit={saveRecord}>
          {isProduct ? (
            <ProductFields view={view} editing={editing} updateField={updateField} />
          ) : (
            <table className="admin-table">
              <thead>
                <tr>
                  {getFormFields(
                    section,
                    editing.createOnly ? view.createFields : view.fields,
                    Boolean(editing.original),
                  ).map((field) => (
                    <th key={field.key} scope="col">{field.label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  {getFormFields(
                    section,
                    editing.createOnly ? view.createFields : view.fields,
                    Boolean(editing.original),
                  ).map((field) => (
                    <td key={field.key}>
                      {field.type === 'file' ? (
                        <input
                          accept={field.accept}
                          aria-label={field.label}
                          onChange={(event) => updateField(field.key, event.target.files?.[0] ?? null)}
                          required={field.required && !editing.original}
                          type="file"
                        />
                      ) : field.type === 'checkbox' ? (
                        <input
                          aria-label={field.label}
                          checked={Boolean(editing.record[field.key])}
                          onChange={(event) => updateField(field.key, event.target.checked)}
                          type="checkbox"
                        />
                      ) : field.type === 'select' ? (
                        <select
                          aria-label={field.label}
                          aria-describedby={field.key === 'role' ? 'role-description' : undefined}
                          onChange={(event) => updateField(field.key, event.target.value)}
                          required={field.required}
                          value={editing.record[field.key] ?? ''}
                        >
                          {(field.key === 'service_slug'
                            ? services.map((service) => ({
                              value: service.slug,
                              label: service.title || service.slug,
                            }))
                            : field.options).map((option) => (
                            <option key={option.value} value={option.value}>{option.label}</option>
                          ))}
                        </select>
                      ) : field.type === 'textarea' ? (
                        <textarea
                          aria-label={field.label}
                          disabled={Boolean(editing.original && field.key === view.primaryField)}
                          onChange={(event) => updateField(field.key, event.target.value)}
                          required={field.required}
                          value={field.key === 'body_json' && editing.record[field.key]
                            && typeof editing.record[field.key] !== 'string'
                            ? JSON.stringify(editing.record[field.key], null, 2)
                            : editing.record[field.key] ?? ''}
                        />
                      ) : (
                        <input
                          aria-label={field.label}
                          disabled={Boolean(editing.original && field.key === view.primaryField)}
                          autoComplete={field.type === 'password' ? 'new-password' : undefined}
                          maxLength={field.maxLength}
                          onChange={(event) => updateField(
                            field.key,
                            field.type === 'number' ? Number(event.target.value) : event.target.value,
                          )}
                          required={field.required}
                          type={field.type || 'text'}
                          value={editing.record[field.key] ?? ''}
                        />
                      )}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          )}
          <div className="reels-save-row">
            {isUsers && (
              <p id="role-description" aria-live="polite">
                {getRole(editing.record.role)?.description}
              </p>
            )}
            <button className="primary-button reels-save-button" disabled={isSaving} type="submit">
              {isSaving ? 'Saving...' : 'Save'}
            </button>
            <button
              className="secondary-button"
              disabled={isSaving}
              onClick={() => setEditing(null)}
              type="button"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {isLoading ? (
        <p className="table-empty-state" aria-live="polite">Loading {view.title.toLowerCase()}...</p>
      ) : !error ? (
        <div className="table-scroll">
          <table className={isProduct ? 'admin-table product-table' : 'admin-table'}>
            <thead>
              <tr>
                {view.columns.map((column) => <th key={column.label} scope="col">{column.label}</th>)}
                {showActions && <th className={isProduct ? 'product-actions-label' : undefined} scope="col">Actions</th>}
              </tr>
            </thead>
            <tbody>
              {records.map((record, index) => (
                <tr key={view.id?.(record) || record.email || index}>
                  {view.columns.map((column) => {
                    const value = column.value(record)
                    return (
                      <td key={column.label} title={String(value ?? '')}>
                        {isProduct ? <div>{value ?? '—'}</div> : typeof value === 'boolean'
                          ? (value ? 'Yes' : 'No')
                          : value === null || value === undefined || value === ''
                            ? '—'
                            : typeof value === 'object'
                              ? JSON.stringify(value)
                              : value}
                      </td>
                    )
                  })}
                  {showActions && (
                    <td className="table-actions-cell">
                      {canEdit && (
                        <button
                          className="table-save-button"
                          disabled={!hasLoaded || Boolean(editing) || isSaving}
                          onClick={() => setEditing({ record: getEditableRecord(section, record), original: record })}
                          type="button"
                        >
                          Edit
                        </button>
                      )}
                      {canDelete && (
                        <button
                          className="table-remove-button"
                          disabled={!hasLoaded || Boolean(editing) || isSaving}
                          onClick={() => deleteRecord(record)}
                          type="button"
                        >
                          Delete
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
              {records.length === 0 && (
                <tr>
                  <td className="table-empty-state" colSpan={view.columns.length + Number(showActions)}>
                    No records found.
                  </td>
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
