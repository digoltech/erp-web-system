import { NavLink, Outlet } from 'react-router'

const links = [
  { to: '/', label: 'Home' },
  { to: '/login', label: 'Log in' },
]

export function AppLayout() {
  return (
    <div className="min-h-screen">
      <header className="flex items-center gap-6 border-b border-line bg-white px-6 py-3">
        <span className="flex items-center gap-2 font-semibold text-ink">
          <img src="/logo-mark.png" alt="" className="h-7 w-auto" />
          TalkTime
        </span>
        <nav className="flex gap-4 text-sm">
          {links.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              className={({ isActive }) => (isActive ? 'font-medium text-primary' : 'text-muted')}
            >
              {link.label}
            </NavLink>
          ))}
        </nav>
      </header>
      <main className="mx-auto max-w-6xl p-6">
        <Outlet />
      </main>
    </div>
  )
}
