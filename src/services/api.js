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
    throw new Error('Hindi maabot ang API. Suriin ang API URL at koneksyon sa internet.')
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

export async function requestPasswordReset(email) {
  return request('password-reset.request', {
    method: 'POST',
    body: { email },
  })
}

export async function verifyPasswordReset({ email, otp }) {
  const payload = await request('password-reset.verify', {
    method: 'POST',
    body: { email, otp },
  })

  if (
    typeof payload.resetAuthorization !== 'string' ||
    !/^[a-f0-9]{64}$/.test(payload.resetAuthorization)
  ) {
    throw new Error('Hindi wastong reset authorization ang ibinalik ng API.')
  }

  return payload.resetAuthorization
}

export async function updatePassword({ resetAuthorization, newPassword, confirmPassword }) {
  return request('password-reset.update', {
    method: 'POST',
    body: { resetAuthorization, newPassword, confirmPassword },
  })
}

export async function logout() {
  await request('logout', { method: 'POST', body: {} })
}

export async function getCounts() {
  const payload = await request('counts')
  return payload.counts
}
