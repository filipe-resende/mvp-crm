export interface MockUser {
  id: number | string
  name: string
  email: string
  password: string
  role: string
}

function isMockUser(value: unknown): value is MockUser {
  if (typeof value !== 'object' || value === null) {
    return false
  }

  return (
    'id' in value &&
    (typeof value.id === 'number' || typeof value.id === 'string') &&
    'name' in value &&
    typeof value.name === 'string' &&
    'email' in value &&
    typeof value.email === 'string' &&
    'password' in value &&
    typeof value.password === 'string' &&
    'role' in value &&
    typeof value.role === 'string'
  )
}

export async function authenticateMockUser(
  email: string,
  password: string,
): Promise<MockUser | null> {
  const normalizedEmail = email.trim().toLowerCase()
  const query = new URLSearchParams({ email: normalizedEmail, password })
  const response = await fetch(`/api/users?${query.toString()}`)

  if (!response.ok) {
    throw new Error(`Mock API request failed with status ${response.status}`)
  }

  const users: unknown = await response.json()

  if (!Array.isArray(users)) {
    throw new Error('Mock API returned an invalid user list')
  }

  const mockUsers = users.filter(isMockUser)

  if (mockUsers.length !== users.length) {
    throw new Error('Mock API returned an invalid user list')
  }

  return (
    mockUsers.find(
      (user) =>
        user.email.toLowerCase() === normalizedEmail &&
        user.password === password,
    ) ?? null
  )
}
