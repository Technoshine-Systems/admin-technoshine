const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '')
const rememberedSessionKey = 'technoshine_admin_session'

let sessionToken = null
let unauthorizedHandler = null

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler
}

function clearStoredSession() {
  try {
    window.localStorage.removeItem(rememberedSessionKey)
    return ''
  } catch {
    return ' The saved browser session could not be cleared; remove this site data manually if needed.'
  }
}

export function restoreSession() {
  let savedSession
  try {
    const storedValue = window.localStorage.getItem(rememberedSessionKey)
    if (!storedValue) {
      return null
    }
    savedSession = JSON.parse(storedValue)
  } catch {
    const storageError = clearStoredSession()
    throw new Error(`Could not restore the saved session. Please sign in again.${storageError}`)
  }

  if (!savedSession?.token || !savedSession?.user || typeof savedSession.user !== 'object') {
    const storageError = clearStoredSession()
    throw new Error(`The saved session is invalid. Please sign in again.${storageError}`)
  }

  if (savedSession.expires_at !== null && savedSession.expires_at !== undefined) {
    const expiresAt = Date.parse(savedSession.expires_at)
    if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
      const storageError = clearStoredSession()
      throw new Error(`Your saved session has expired. Please sign in again.${storageError}`)
    }
  }

  sessionToken = savedSession.token
  return savedSession.user
}

function getErrorMessage(payload, status, authenticated = true) {
  const apiMessage = payload?.message || payload?.error || payload?.description
  if (status === 401) {
    return authenticated
      ? 'Your session has expired. Please sign in again.'
      : (apiMessage || 'Invalid email or password.')
  }
  if (status === 403) {
    return apiMessage || 'Access denied. Your account does not have permission for this action.'
  }

  return apiMessage || `The API request failed (${status}).`
}

async function request(path, { method = 'GET', body, authenticated = true } = {}) {
  const headers = { Accept: 'application/json' }
  const options = { method, headers }

  if (authenticated && !sessionToken) {
    throw new Error('Please sign in before requesting protected API data.')
  }
  if (authenticated) {
    headers.Authorization = `Bearer ${sessionToken}`
  }

  if (body !== undefined) {
    if (body instanceof FormData) {
      options.body = body
    } else {
      headers['Content-Type'] = 'application/json'
      options.body = JSON.stringify(body)
    }
  }

  let response
  try {
    response = await fetch(`${API_BASE_URL}/api/${path}`, options)
  } catch {
    throw new Error(
      `Cannot reach the API at ${API_BASE_URL || 'the configured API URL'}. Check that it is running and allows this frontend origin through CORS.`,
    )
  }

  if (response.status === 204) {
    return { data: null }
  }

  let payload
  try {
    payload = await response.json()
  } catch {
    throw new Error('The API returned an invalid response. Check the API URL and server configuration.')
  }

  if (!response.ok) {
    if (response.status === 401) {
      sessionToken = null
      if (authenticated) {
        const message = `${getErrorMessage(payload, response.status, true)}${clearStoredSession()}`
        unauthorizedHandler?.(message)
        throw new Error(message)
      }
    }
    throw new Error(getErrorMessage(payload, response.status, authenticated))
  }

  return payload
}

function dataFrom(payload, resource) {
  if (!payload || typeof payload !== 'object' || !Object.prototype.hasOwnProperty.call(payload, 'data')) {
    throw new Error(`The API response for ${resource} did not include data.`)
  }
  return payload.data
}

async function list(resource) {
  const data = dataFrom(await request(resource), resource)
  if (!Array.isArray(data)) {
    throw new Error(`The API response for ${resource} was not a list.`)
  }
  return data
}

async function create(resource, record) {
  return dataFrom(await request(resource, { method: 'POST', body: record }), resource)
}

async function update(resource, id, record) {
  return dataFrom(await request(`${resource}/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: record,
  }), resource)
}

async function remove(resource, id) {
  await request(`${resource}/${encodeURIComponent(id)}`, { method: 'DELETE' })
}

export async function login({ email, password }) {
  const payload = await request('login', {
    method: 'POST',
    body: { email, password, remember_me: true },
    authenticated: false,
  })
  const data = dataFrom(payload, 'login')

  if (!data?.token || !data?.user) {
    throw new Error('The login response did not include a session token and user.')
  }

  sessionToken = data.token
  try {
    window.localStorage.setItem(rememberedSessionKey, JSON.stringify({
      token: data.token,
      expires_at: data.expires_at ?? null,
      user: data.user,
    }))
  } catch {
    sessionToken = null
    const storageError = clearStoredSession()
    throw new Error(`Could not save your session in browser storage. Enable site storage and sign in again.${storageError}`)
  }
  return data.user
}

export async function logout() {
  let logoutError
  try {
    await request('logout', { method: 'POST', body: {} })
  } catch (error) {
    logoutError = error
  }
  sessionToken = null
  const storageError = clearStoredSession()
  if (logoutError) {
    if (storageError) {
      throw new Error(`${logoutError.message}${storageError}`)
    }
    throw logoutError
  }
  if (storageError) {
    throw new Error(`Signed out locally.${storageError}`)
  }
}

export function getServices() {
  return list('services')
}

export function createService(service) {
  return create('services', service)
}

export function updateService(id, service) {
  return update('services', id, service)
}

export function deleteService(id) {
  return remove('services', id)
}

export function getEmployees() {
  return list('employees').then((employees) => employees.map((employee) => ({
    ...employee,
    id: employee.id ?? employee.employee_id,
    employeeId: employee.employee_id ?? employee.employeeId ?? '',
    orgGroup: employee.org_group ?? employee.orgGroup ?? 'staff',
    reportsTo: employee.reports_to_employee_id ?? employee.reportsTo ?? '',
    emergencyContactName: employee.emergency_contact_name ?? employee.emergencyContactName ?? '',
    emergencyContactNumber: employee.emergency_contact_number ?? employee.emergencyContactNumber ?? '',
    photoUrl: employee.photo_url ?? employee.photoUrl ?? '',
    isPublished: String(employee.status ?? '').toLowerCase() === 'active',
    isNew: false,
  })))
}

export async function saveEmployee(employee) {
  const record = {
    employee_id: employee.employeeId,
    name: employee.name,
    position: employee.position,
    department: employee.department,
    org_group: employee.orgGroup,
    reports_to_employee_id: String(employee.reportsTo ?? '').trim() || null,
    address: employee.address || '',
    emergency_contact_name: employee.emergencyContactName || '',
    emergency_contact_number: employee.emergencyContactNumber || '',
    photo_url: employee.photoUrl || '',
    status: employee.isPublished ? 'active' : 'inactive',
  }

  if (employee.photoFile instanceof File) {
    const formData = new FormData()
    for (const [key, value] of Object.entries(record)) {
      if (key !== 'photo_url') {
        formData.append(key, value === null || value === undefined ? '' : String(value))
      }
    }
    formData.append('image', employee.photoFile)

    if (employee.isNew || !employee.id) {
      return create('employees', formData)
    }
    return dataFrom(await request(`employees/${encodeURIComponent(employee.id)}`, {
      method: 'POST',
      body: formData,
    }), 'employees')
  }

  if (employee.isNew || !employee.id) {
    return create('employees', record)
  }
  return update('employees', employee.id, record)
}

export function deleteEmployee(id) {
  return remove('employees', id)
}

export function getUsers() {
  return list('users')
}

export function getAuditLogs() {
  return list('audit-logs')
}

export function createUser(user) {
  return create('users', {
    email: user.email,
    password: user.password,
    role: user.role,
  })
}

export function getGalleryImages() {
  return list('gallery-images')
}

export function createGalleryImage(image) {
  return create('gallery-images', image)
}

export async function updateGalleryImage(id, image) {
  if (image instanceof FormData) {
    return dataFrom(await request(`gallery-images/${encodeURIComponent(id)}`, {
      method: 'POST',
      body: image,
    }), 'gallery-images')
  }
  return update('gallery-images', id, image)
}

export function deleteGalleryImage(id) {
  return remove('gallery-images', id)
}

export function getServiceImages() {
  return list('service-images')
}

export function createServiceImage(image) {
  return create('service-images', image)
}

export async function updateServiceImage(id, image) {
  if (image instanceof FormData) {
    return dataFrom(await request(`service-images/${encodeURIComponent(id)}`, {
      method: 'POST',
      body: image,
    }), 'service-images')
  }
  return update('service-images', id, image)
}

export function deleteServiceImage(id) {
  return remove('service-images', id)
}

export function getContentSections() {
  return list('content-sections')
}

export function createContentSection(section) {
  return create('content-sections', section)
}

export function updateContentSection(id, section) {
  return update('content-sections', id, section)
}

export function deleteContentSection(id) {
  return remove('content-sections', id)
}

export function getReels() {
  return list('social-reels').then((reels) => reels.map((reel) => ({
    ...reel,
    sortOrder: reel.sort_order ?? reel.sortOrder ?? 0,
    isPublished: reel.is_published ?? reel.isPublished ?? false,
    isNew: false,
  })))
}

export function saveReel(reel) {
  const fields = {
    title: reel.title,
    href: reel.href,
    sort_order: reel.sortOrder,
    is_published: reel.isPublished,
  }

  if (reel.isNew) {
    return create('social-reels', { id: reel.id, ...fields })
  }
  return update('social-reels', reel.id, fields)
}

export function deleteReel(id) {
  return remove('social-reels', id)
}

export async function getCounts(isAdmin, canAccessUsers = isAdmin) {
  try {
    const payload = await request('dashboard')
    const data = dataFrom(payload, 'dashboard')
    return {
      services: data.counts?.services ?? 0,
      employees: data.counts?.active_employees ?? 0,
      contentSections: data.counts?.content_sections ?? 0,
      galleryImages: data.counts?.gallery_images ?? 0,
      serviceImages: data.counts?.service_images ?? 0,
      reels: data.counts?.social_reels ?? 0,
      users: data.counts?.users,
      totalVisits: data.counts?.visitor_events,
      liveVisitors: data.counts?.visitor_sessions,
      pageViews: data.analytics?.last_30_days?.page_views,
    }
  } catch (error) {
    if (error.message !== 'Please sign in before requesting protected API data.') {
      throw error
    }
  }

  const [services, employees, sections, gallery, serviceImages, reels] = await Promise.all([
    getServices(),
    getEmployees(),
    getContentSections(),
    getGalleryImages(),
    getServiceImages(),
    getReels(),
  ])
  const counts = {
    services: services.length,
    employees: employees.filter((employee) => String(employee.status ?? '').toLowerCase() === 'active').length,
    contentSections: sections.length,
    galleryImages: gallery.length,
    serviceImages: serviceImages.length,
    reels: reels.length,
  }

  if (canAccessUsers) {
    const users = await getUsers()
    counts.users = users.length
  }

  if (isAdmin) {
    const [visitorEvents, visitorSessions] = await Promise.all([
      list('visitor-events'),
      list('visitor-sessions'),
    ])
    counts.totalVisits = visitorEvents.length
    counts.liveVisitors = visitorSessions.length
    counts.pageViews = visitorEvents.filter((event) =>
      [event.event_type, event.type, event.name].includes('page_view'),
    ).length
  }

  return counts
}
