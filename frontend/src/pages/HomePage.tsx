import { Navigate } from 'react-router'

function getDashboardPath(): string {
  try {
    const token =
      window.localStorage.getItem('talktime.accessToken') ??
      window.sessionStorage.getItem('talktime.accessToken')
    const rawUser =
      window.localStorage.getItem('talktime.user') ?? window.sessionStorage.getItem('talktime.user')
    if (!token || !rawUser) return '/login'

    const user: unknown = JSON.parse(rawUser)
    if (typeof user !== 'object' || user === null || !('role' in user)) return '/login'

    switch ((user as { role?: unknown }).role) {
      case 'ADMIN':
        return '/dashboard/owner'
      case 'STORE_MANAGER':
        return '/dashboard/manager'
      case 'EMPLOYEE':
        return '/dashboard/staff'
      default:
        return '/login'
    }
  } catch {
    return '/login'
  }
}

export function HomePage() {
  return <Navigate to={getDashboardPath()} replace />
}
