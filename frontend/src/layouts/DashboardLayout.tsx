import {
  ArrowLeftRight,
  BarChart3,
  Bell,
  FileText,
  Flame,
  Heart,
  Home,
  ListChecks,
  Lock,
  MessageCircle,
  MoreHorizontal,
  Package,
  Phone,
  Plus,
  ReceiptText,
  Search,
  Send,
  Settings,
  Store,
  Tag,
  User,
  Users,
  Zap,
  type LucideIcon,
} from 'lucide-react'
import { useCallback, useMemo, useState } from 'react'
import { Link, NavLink, Outlet } from 'react-router'

export interface DashboardShellMeta {
  homePath: string
  storeName: string
  userName: string
  userRole: string
  userInitials: string
  badges: {
    oldPhones: number
    discounts: number
    followUps: number
    actionCenter: number
    notifications: number
  }
}

export interface DashboardOutletContext {
  setShellMeta: (meta: Partial<DashboardShellMeta>) => void
}

interface NavItem {
  label: string
  to: string
  icon: LucideIcon
  badgeKey?: keyof DashboardShellMeta['badges']
}

interface NavGroup {
  heading: string
  items: NavItem[]
}

const DEFAULT_META: DashboardShellMeta = {
  homePath: '/dashboard/manager',
  storeName: 'No store assigned',
  userName: 'Manager',
  userRole: 'Manager',
  userInitials: 'MG',
  badges: {
    oldPhones: 0,
    discounts: 0,
    followUps: 0,
    actionCenter: 0,
    notifications: 0,
  },
}

const NAV_GROUPS: NavGroup[] = [
  {
    heading: 'Sell',
    items: [
      { label: 'Bills', to: '/sales', icon: ReceiptText },
      { label: 'Stock', to: '/stock', icon: Package },
      { label: 'Old phones', to: '/old-phones', icon: ArrowLeftRight, badgeKey: 'oldPhones' },
      { label: 'Discounts', to: '/discounts', icon: Tag, badgeKey: 'discounts' },
      { label: 'Quotes', to: '/quotes', icon: FileText },
      { label: 'Holds and waitlist', to: '/holds', icon: Lock },
    ],
  },
  {
    heading: 'Customers',
    items: [
      { label: 'Customers', to: '/customers', icon: Users },
      { label: 'CRM', to: '/crm', icon: Heart },
      { label: 'Leads', to: '/leads', icon: Flame },
      { label: 'Follow-ups', to: '/follow-ups', icon: Phone, badgeKey: 'followUps' },
      { label: 'Campaigns', to: '/campaigns', icon: Send },
      { label: 'Templates', to: '/templates', icon: MessageCircle },
    ],
  },
  {
    heading: 'Manage',
    items: [
      { label: 'Action center', to: '/action-center', icon: Zap, badgeKey: 'actionCenter' },
      { label: 'Tasks', to: '/tasks', icon: ListChecks },
      { label: 'Reports', to: '/reports', icon: BarChart3 },
      { label: 'Stores', to: '/stores', icon: Store },
      { label: 'Staff', to: '/staff', icon: User },
      { label: 'Settings', to: '/settings', icon: Settings },
      { label: 'Search', to: '/search', icon: Search },
    ],
  },
]

const STAFF_NAV_GROUPS = NAV_GROUPS.map((group) => ({
  ...group,
  items: group.items.filter(
    (item) => !['Tasks', 'Reports', 'Stores', 'Staff'].includes(item.label),
  ),
})).filter((group) => group.items.length > 0)

function getRoleLabel(rawRole?: string): string {
  if (rawRole === 'ADMIN') return 'Owner'
  if (rawRole === 'STORE_MANAGER') return 'Manager'
  if (rawRole === 'EMPLOYEE') return 'Staff'
  return 'Manager'
}

function readStoredUser(): {
  name?: string
  role?: string
  storeId?: number | string | null
  storeName?: string | null
} | null {
  try {
    const raw =
      window.localStorage.getItem('talktime.user') ?? window.sessionStorage.getItem('talktime.user')
    return raw
      ? (JSON.parse(raw) as {
          name?: string
          role?: string
          storeId?: number | string | null
          storeName?: string | null
        })
      : null
  } catch {
    return null
  }
}

function getHomePathForRole(role?: string): string {
  if (role === 'ADMIN') return '/dashboard/owner'
  if (role === 'EMPLOYEE') return '/dashboard/staff'
  return '/dashboard/manager'
}

export function DashboardLayout() {
  const storedUser = useMemo(() => readStoredUser(), [])
  const navGroups = storedUser?.role === 'EMPLOYEE' ? STAFF_NAV_GROUPS : NAV_GROUPS
  const [meta, setMetaState] = useState<DashboardShellMeta>(() => {
    const roleLabel = getRoleLabel(storedUser?.role)
    const userName = storedUser?.name?.trim() || roleLabel
    return {
      ...DEFAULT_META,
      homePath: getHomePathForRole(storedUser?.role),
      userName,
      userRole: roleLabel,
      userInitials: userName.slice(0, 2).toUpperCase(),
      storeName:
        storedUser?.role === 'ADMIN'
          ? 'All stores'
          : storedUser?.storeName?.trim() ||
            (storedUser?.storeId ? `Store #${storedUser.storeId}` : 'No store assigned'),
    }
  })

  const setShellMeta = useCallback((patch: Partial<DashboardShellMeta>) => {
    setMetaState((prev) => ({
      ...prev,
      ...patch,
      badges: patch.badges ? { ...prev.badges, ...patch.badges } : prev.badges,
    }))
  }, [])

  return (
    <div className="flex min-h-screen bg-[#F3F2F8] font-sans text-sm leading-[1.45] tracking-[-0.006em] text-ink">
      {/* Sidebar: desktop full (236px), tablet icon rail (72px), hidden on mobile */}
      <nav
        aria-label="Main menu"
        className="hidden w-18 shrink-0 flex-col gap-0.5 bg-white px-3 py-4 shadow-[1px_0_0_#ECEAF4] md:flex lg:w-59 lg:px-3.5 lg:pt-4.5 lg:pb-6"
      >
        <Link
          to={meta.homePath}
          aria-label="ERP SYS home"
          className="flex items-center justify-center pb-3 lg:justify-start lg:px-3 lg:pb-4"
        >
          <span className="hidden text-[22px] font-extrabold tracking-[-0.03em] text-ink lg:inline">
            ERP SYS
          </span>
          <span className="inline text-sm font-extrabold tracking-[-0.02em] text-ink lg:hidden">
            ERP
          </span>
        </Link>

        <Link
          to="/sales/new"
          className="mb-2.5 inline-flex h-11 w-full items-center justify-center gap-2 rounded-[20px] bg-primary px-0 font-bold whitespace-nowrap text-white shadow-[0_6px_16px_color-mix(in_srgb,#5B4BFF_30%,transparent)] transition active:scale-97 lg:h-10 lg:px-4.5"
        >
          <Plus size={18} strokeWidth={2.4} aria-hidden="true" />
          <span className="hidden lg:inline">New bill</span>
        </Link>

        <NavLink
          to={meta.homePath}
          end
          title="Home"
          className={({ isActive }) =>
            `flex h-10.5 items-center justify-center gap-2.75 rounded-xl font-semibold transition-colors lg:h-9 lg:justify-start lg:px-3 ${
              isActive
                ? 'bg-[color-mix(in_srgb,#5B4BFF_10%,white)] text-primary'
                : 'text-body hover:bg-[#F6F5FA]'
            }`
          }
        >
          <Home size={18} aria-hidden="true" />
          <span className="hidden flex-1 whitespace-nowrap lg:inline">Home</span>
        </NavLink>

        {navGroups.map((group) => (
          <div key={group.heading} className="flex flex-col gap-0.5">
            <span className="hidden px-3 pt-3.5 pb-1.25 text-xs font-semibold text-muted lg:block">
              {group.heading}
            </span>
            {group.items.map((item) => {
              const Icon = item.icon
              const count = item.badgeKey ? meta.badges[item.badgeKey] : 0
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  title={item.label}
                  className={({ isActive }) =>
                    `flex h-10.5 items-center justify-center gap-2.75 rounded-xl font-semibold transition-colors lg:h-9 lg:justify-start lg:px-3 ${
                      isActive
                        ? 'bg-[color-mix(in_srgb,#5B4BFF_10%,white)] text-primary'
                        : 'text-body hover:bg-[#F6F5FA]'
                    }`
                  }
                >
                  <Icon size={18} aria-hidden="true" />
                  <span className="hidden flex-1 truncate whitespace-nowrap lg:inline">
                    {item.label}
                  </span>
                  {count > 0 && (
                    <b className="hidden rounded-[10px] bg-[#F1F0F7] px-2 py-px text-xs font-bold text-muted lg:inline">
                      {count}
                    </b>
                  )}
                </NavLink>
              )
            })}
          </div>
        ))}
      </nav>

      {/* Main area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar */}
        <header className="flex items-center justify-between gap-4 px-4 pt-3.5 md:px-6 md:pt-4 lg:px-8">
          <div className="flex h-11 min-w-0 flex-[0_1_460px] items-center gap-2.5 rounded-[22px] bg-white px-4 text-muted shadow-[0_1px_2px_rgba(30,20,90,0.05)]">
            <Search size={18} className="shrink-0" aria-hidden="true" />
            <input
              type="search"
              placeholder="Search phone, IMEI or customer"
              aria-label="Search phone, IMEI or customer"
              className="w-full min-w-0 bg-transparent text-sm text-ink outline-none placeholder:text-[#77748B]"
            />
            <kbd className="hidden rounded-[7px] bg-[#F1F0F7] px-1.75 py-0.5 font-sans text-xs font-semibold whitespace-nowrap text-muted lg:inline">
              Ctrl K
            </kbd>
          </div>

          <div className="flex shrink-0 flex-nowrap items-center gap-2">
            <button
              type="button"
              className="hidden h-10 items-center gap-1.75 rounded-[20px] bg-white px-3.75 font-semibold whitespace-nowrap text-ink shadow-[0_1px_2px_rgba(30,20,90,0.05),0_0_0_1px_#ECEAF4] md:inline-flex"
            >
              <Store size={16} aria-hidden="true" />
              <span>{meta.storeName}</span>
            </button>

            <Link
              to="/quick-actions"
              aria-label="Quick actions"
              className="inline-flex size-11 shrink-0 items-center justify-center rounded-[22px] bg-white text-ink shadow-[0_1px_2px_rgba(30,20,90,0.05)] transition-colors hover:bg-[#F8F8FB]"
            >
              <Plus size={18} aria-hidden="true" />
            </Link>

            <Link
              to="/notifications"
              aria-label={`Notifications, ${meta.badges.notifications} unread`}
              className="relative inline-flex size-11 shrink-0 items-center justify-center rounded-[22px] bg-white text-ink shadow-[0_1px_2px_rgba(30,20,90,0.05)] transition-colors hover:bg-[#F8F8FB]"
            >
              <Bell size={18} aria-hidden="true" />
              {meta.badges.notifications > 0 && (
                <b className="absolute top-0.75 right-0.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-[9px] bg-[#C62828] px-1 text-[11px] font-bold text-white">
                  {meta.badges.notifications}
                </b>
              )}
            </Link>

            <Link to="/profile" className="ml-1.5 hidden items-center gap-2.5 md:flex">
              <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-[color-mix(in_srgb,#5B4BFF_10%,white)] text-[13px] font-bold text-primary">
                {meta.userInitials}
              </span>
              <span className="hidden min-w-0 flex-col lg:flex">
                <span className="truncate font-semibold text-ink">{meta.userName}</span>
                <span className="truncate text-[13px] font-medium text-muted">{meta.userRole}</span>
              </span>
            </Link>
          </div>
        </header>

        {/* Page body */}
        <main className="flex flex-1 flex-col gap-4.5 px-4 pt-4 pb-29 md:px-6 md:pt-6 md:pb-12 lg:px-8">
          <Outlet context={{ setShellMeta } satisfies DashboardOutletContext} />
        </main>
      </div>

      {/* Mobile bottom tab bar + floating action button */}
      <nav
        aria-label="Quick menu"
        className="fixed right-3 bottom-3.5 left-3 z-20 flex h-15.5 items-center justify-around rounded-[31px] bg-white pr-18.5 pl-2.5 shadow-[0_12px_36px_rgba(30,20,90,0.18)] md:hidden"
      >
        <NavLink
          to={meta.homePath}
          end
          className={({ isActive }) =>
            `flex min-w-13 flex-col items-center py-1.5 text-[11px] font-semibold ${
              isActive ? 'text-primary' : 'text-[#5F5C74]'
            }`
          }
        >
          <Home size={21} aria-hidden="true" />
          <span>Home</span>
        </NavLink>
        <NavLink
          to="/stock"
          className={({ isActive }) =>
            `flex min-w-13 flex-col items-center py-1.5 text-[11px] font-semibold ${
              isActive ? 'text-primary' : 'text-[#5F5C74]'
            }`
          }
        >
          <Package size={21} aria-hidden="true" />
          <span>Stock</span>
        </NavLink>
        <NavLink
          to="/customers"
          className={({ isActive }) =>
            `flex min-w-13 flex-col items-center py-1.5 text-[11px] font-semibold ${
              isActive ? 'text-primary' : 'text-[#5F5C74]'
            }`
          }
        >
          <Users size={21} aria-hidden="true" />
          <span>Customers</span>
        </NavLink>
        <NavLink
          to="/settings"
          className={({ isActive }) =>
            `flex min-w-13 flex-col items-center py-1.5 text-[11px] font-semibold ${
              isActive ? 'text-primary' : 'text-[#5F5C74]'
            }`
          }
        >
          <MoreHorizontal size={21} aria-hidden="true" />
          <span>More</span>
        </NavLink>
        <Link
          to="/sales/new"
          aria-label="New bill"
          className="absolute top-1.25 right-1.25 flex size-13 items-center justify-center rounded-[26px] bg-primary text-white shadow-[0_6px_16px_color-mix(in_srgb,#5B4BFF_30%,transparent)]"
        >
          <Plus size={24} strokeWidth={2.4} aria-hidden="true" />
        </Link>
      </nav>
    </div>
  )
}
