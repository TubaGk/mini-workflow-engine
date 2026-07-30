async function request(path, options = {}) {
  const res = await fetch(path, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  })
  const raw = await res.text()
  const data = raw ? JSON.parse(raw) : null

  if (!res.ok) {
    const message = data?.message || `İstek başarısız oldu (HTTP ${res.status})`
    const error = new Error(message)
    error.errorCode = data?.errorCode
    error.status = res.status
    throw error
  }

  return data
}

// ---- /api/auth ----

export function loginUser(username, password) {
  return request('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  })
}

// ---- /definitions ----

export function getDefinitions() {
  return request('/definitions')
}

export function deployDefinition({ processKey, processName, startNode, nodes, formSchema }, deployedBy) {
  return request('/definitions', {
    method: 'POST',
    headers: deployedBy ? { 'X-User-Id': deployedBy } : {},
    body: JSON.stringify({ processKey, processName, startNode, nodes, formSchema }),
  })
}

// ---- /instances ----

export function getInstances() {
  return request('/instances')
}

export function startInstance(processKey, { variables, startedBy }) {
  return request(`/instances/${processKey}/start`, {
    method: 'POST',
    body: JSON.stringify({ variables, startedBy }),
  })
}

export function getInstance(id) {
  return request(`/instances/${id}`)
}

export function getInstanceVariables(id) {
  return request(`/instances/${id}/variables`)
}

export function getInstanceHistory(id) {
  return request(`/instances/${id}/history`)
}

export function suspendInstance(id) {
  return request(`/instances/${id}/suspend`, { method: 'PUT' })
}

export function resumeInstance(id) {
  return request(`/instances/${id}/resume`, { method: 'PUT' })
}

export function terminateInstance(id, reason) {
  const query = reason ? `?reason=${encodeURIComponent(reason)}` : ''
  return request(`/instances/${id}${query}`, { method: 'DELETE' })
}


export function getTasks(assigneeRole, userId) {
  const params = new URLSearchParams({ assignee: assigneeRole })
  if (userId) params.set('X-User-Id', userId)
  return request(`/tasks?${params.toString()}`)
}

export function completeTask(id, { completedBy, variables }) {
  return request(`/tasks/${id}/complete`, {
    method: 'POST',
    body: JSON.stringify({ completedBy, variables }),
  })
}

export function claimTask(id, userId) {
  return request(`/tasks/${id}/claim`, {
    method: 'POST',
    headers: { 'X-User-Id': userId },
  })
}

export function unclaimTask(id, userId) {
  return request(`/tasks/${id}/unclaim`, {
    method: 'POST',
    headers: { 'X-User-Id': userId },
  })
}
