const API_URL = '/api/admin.php'

async function request(action, { method = 'GET', body } = {}) {
  const options = {
    method,
    credentials: 'include',
    headers: {},
  }

  if (body !== undefined) {
    options.headers['Content-Type'] = 'application/json'
    options.body = JSON.stringify(body)
  }

  let response
  try {
    response = await fetch(`${API_URL}?action=${encodeURIComponent(action)}`, options)
  } catch {
    throw new Error('Hindi maabot ang API. Suriin ang API URL at kung tumatakbo ang Apache sa XAMPP.')
  }

  let payload
  const contentType = response.headers.get('content-type') || ''
  if (!contentType.toLowerCase().includes('application/json')) {
    if (contentType.toLowerCase().includes('text/html')) {
      throw new Error(
        'HTML page ang ibinalik ng server, hindi API JSON. Suriin kung naka-deploy at pinapatakbo ang PHP API sa endpoint na ito.',
      )
    }
    throw new Error('Hindi JSON ang tugon ng API. Suriin ang API URL at server configuration.')
  }

  try {
    payload = await response.json()
  } catch {
    throw new Error('Hindi wastong JSON ang tugon ng API. Tiyaking tama ang API endpoint.')
  }

  if (!response.ok || payload.ok !== true) {
    throw new Error(payload.message || `Nagkaroon ng error sa API (${response.status}).`)
  }

  return payload
}

export async function getSession() {
  const payload = await request('me')
  return payload.session
}

export async function login({ email, password, remember }) {
  const payload = await request('login', {
    method: 'POST',
    body: { email, password, remember },
  })
  return payload.session
}

export async function logout() {
  await request('logout', { method: 'POST', body: {} })
}

export async function getCounts() {
  const payload = await request('counts')
  return payload.counts
}

export async function getReels() {
  const payload = await request('reels')
  return payload.reels
}

export async function saveReels(reels) {
  return request('reels.save', {
    method: 'POST',
    body: { reels },
  })
}

export async function getEmployees() {
  const payload = await request('employees')
  return payload.employees
}

export async function saveEmployee(employee) {
  return request('employees.save', {
    method: 'POST',
    body: employee,
  })
}

export async function deleteEmployee({ id, employeeId }) {
  return request('employees.delete', {
    method: 'POST',
    body: { id, employeeId },
  })
}

export async function getUsers() {
  const payload = await request('users')
  return payload.users
}

export async function getGalleryImages() {
  const payload = await request('gallery')
  return payload.images
}

export async function getServices() {
  const payload = await request('services')
  return payload.services
}

export async function getContentSections() {
  const payload = await request('content')
  return payload.sections
}
