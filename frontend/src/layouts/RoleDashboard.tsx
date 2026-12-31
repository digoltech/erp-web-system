import { Navigate } from 'react-router'
import type { ReactNode } from 'react'

type DashboardRole = 'ADMIN' | 'STORE_MANAGER' | 'EMPLOYEE'

function readStoredSession(): { role: string | null; hasToken: boolean } {
  try {
    const raw =
      window.localStorage.getItem('talktime.user') ?? window.sessionStorage.getItem('talktime.user')
    const token =
      window.localStorage.getItem('talktime.accessToken') ??
      window.sessionStorage.getItem('talktime.accessToken')
    const parsed: unknown = raw ? JSON.parse(raw) : null
    const role =
      typeof parsed === 'object' && parsed !== null && 'role' in parsed
        ? (parsed as { role?: unknown }).role
        : null

    return { role: typeof role === 'string' ? role : null, hasToken: Boolean(token) }
  } catch {
    return { role: null, hasToken: false }
  }
}

function dashboardPathForRole(role: string | null): string | null {
  if (role === 'ADMIN') return '/dashboard/owner'
  if (role === 'STORE_MANAGER') return '/dashboard/manager'
  if (role === 'EMPLOYEE') return '/dashboard/staff'
  return null
}

export function RoleDashboard({
  role,
  roles,
  children,
}: {
  role?: DashboardRole
  roles?: DashboardRole[]
  children: ReactNode
}) {
  const session = readStoredSession()
  const assignedHome = dashboardPathForRole(session.role)

  if (!session.hasToken || !assignedHome) return <Navigate to="/login" replace />
  const allowed = roles ?? (role ? [role] : [])
  if (!allowed.includes(session.role as DashboardRole)) {
    return <Navigate to={assignedHome} replace />
  }
  return children
}
