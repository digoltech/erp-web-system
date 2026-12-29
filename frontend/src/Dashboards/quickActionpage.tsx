import {
  ArrowLeftRight,
  BarChart3,
  ChevronRight,
  FileText,
  Lock,
  Phone,
  Plus,
  ReceiptText,
  Tag,
  User,
  UserPlus,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useOutletContext } from 'react-router'

import type { DashboardOutletContext } from '@/layouts/DashboardLayout'
import { ApiError, api } from '@/lib/api'

interface StoredUser {
  id?: string | number
  role?: string
  storeId?: number | string | null
}

interface FollowUp {
  id: number
  note: string | null
  followUpDate: string
  status: string
  customer: { id: number; name: string; phoneNumber: string }
  assignedTo: { id: number; name: string } | null
}

interface FollowUpsResponse {
  followUps: FollowUp[]
}

interface Sale {
  id: number
  createdAt: string
  paymentMethod: string
  totalPrice: number | string
  status: string
  inventoryType: string
  inventoryId: number
  customer: { id: number; name: string; phoneNumber: string }
}

interface SalesResponse {
  sales: Sale[]
  total: number
}

interface DiscountRequestItem {
  id: number
  inventoryType: string
  inventoryId: number
  customerName: string | null
  originalPrice: number | string
  requestedPrice: number | string
  status: string
  createdAt: string
  store: { id: number; name: string } | null
  employee: { id: number; name: string } | null
}

interface DiscountRequestsResponse {
  discountRequests: DiscountRequestItem[]
  total: number
}

interface DashboardResponse {
  kpis?: {
    inventory: { totalNewPhones: number; totalOldPhones: number }
  }
}

interface QuickAction {
  label: string
  description: string
  to: string
  icon: LucideIcon
  tone: 'primary' | 'warning' | 'success' | 'neutral'
}

interface NeedsItem {
  id: string
  title: string
  subtitle: string
  meta: string
  to: string
  icon: LucideIcon
  tone: QuickAction['tone']
}

interface StatCardProps {
  label: string
  value: string
  subtitle: string
  to: string
  subtitleClassName?: string
}

const TONE_CLASSES: Record<QuickAction['tone'], string> = {
  primary: 'bg-[color-mix(in_srgb,#5B4BFF_10%,white)] text-primary',
  warning: 'bg-[#FFF1DE] text-[#964C00]',
  success: 'bg-success-soft text-success',
  neutral: 'bg-[#F1F0F7] text-ink',
}

const PRIMARY_ACTIONS: QuickAction[] = [
  {
    label: 'New bill',
    description: 'Sell a phone or accessory',
    to: '/sales/new',
    icon: ReceiptText,
    tone: 'primary',
  },
  {
    label: 'Buy old phone',
    description: 'Take a phone from customer',
    to: '/old-phones/add',
    icon: ArrowLeftRight,
    tone: 'warning',
  },
  {
    label: 'Ask discount',
    description: 'Send to manager',
    to: '/discounts',
    icon: Tag,
    tone: 'neutral',
  },
  {
    label: 'Add lead',
    description: 'Customer may buy later',
    to: '/leads/add',
    icon: UserPlus,
    tone: 'success',
  },
]

const MORE_ACTIONS: QuickAction[] = [
  {
    label: 'Add customer',
    description: 'Save name and number',
    to: '/customers/add',
    icon: User,
    tone: 'neutral',
  },
  {
    label: 'Add follow-up',
    description: 'Remind me to call',
    to: '/follow-ups',
    icon: Phone,
    tone: 'primary',
  },
  {
    label: 'New quote',
    description: 'Send a written price',
    to: '/quotes/new',
    icon: FileText,
    tone: 'neutral',
  },
  {
    label: 'Hold a phone',
    description: 'Keep it for a customer',
    to: '/holds/new',
    icon: Lock,
    tone: 'warning',
  },
]

const PAYMENT_LABELS: Record<string, string> = {
  UPI: 'UPI',
  CASH: 'Cash',
  CARD: 'Card',
}

function readAccessToken(): string | null {
  try {
    return (
      window.localStorage.getItem('talktime.accessToken') ??
      window.sessionStorage.getItem('talktime.accessToken')
    )
  } catch {
    return null
  }
}

function readStoredUser(): StoredUser | null {
  try {
    const raw =
      window.localStorage.getItem('talktime.user') ?? window.sessionStorage.getItem('talktime.user')
    return raw ? (JSON.parse(raw) as StoredUser) : null
  } catch {
    return null
  }
}

function toDateInput(date: Date): string {
  const offset = date.getTimezoneOffset()
  return new Date(date.getTime() - offset * 60_000).toISOString().slice(0, 10)
}

function formatDate(date: Date): string {
  return date.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  })
}

function formatTime(isoDate: string): string {
  return new Date(isoDate).toLocaleTimeString('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
  })
}

function formatINR(value: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Number.isFinite(value) ? value : 0)
}

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('')
}

function formatPaymentMethod(method: string): string {
  return PAYMENT_LABELS[method] ?? method
}

function formatRelativeAge(isoDate: string | null): string {
  if (!isoDate) return 'New'
  const diffMs = Date.now() - new Date(isoDate).getTime()
  const minutes = Math.max(0, Math.floor(diffMs / 60000))
  if (minutes < 5) return 'New'
  if (minutes < 60) return `${minutes} m`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} h`
  return `${Math.floor(hours / 24)} d`
}

function messageFor(reason: unknown, fallback: string): string {
  return reason instanceof ApiError ? reason.message : fallback
}

function buildScopeParams(user: StoredUser | null): URLSearchParams | null {
  if (user?.role === 'EMPLOYEE' && user.id != null) {
    return new URLSearchParams({ employeeId: String(user.id) })
  }
  if (user?.storeId != null) {
    return new URLSearchParams({ storeId: String(user.storeId) })
  }
  return null
}

function StatCard({ label, value, subtitle, to, subtitleClassName = 'text-muted' }: StatCardProps) {
  return (
    <Link
      to={to}
      className="flex flex-col gap-0.5 rounded-[20px] bg-white px-5 py-4 shadow-[0_1px_2px_rgba(30,20,90,0.05),0_8px_24px_rgba(30,20,90,0.045)] transition-colors hover:bg-surface"
    >
      <span className="font-semibold text-muted">{label}</span>
      <span className="text-[26px] leading-tight font-extrabold tracking-[-0.03em] text-ink">
        {value}
      </span>
      <span className={`text-[13px] font-semibold ${subtitleClassName}`}>{subtitle}</span>
    </Link>
  )
}

function LoadingRows() {
  return (
    <div className="flex flex-col" aria-hidden="true">
      {[0, 1, 2].map((index) => (
        <div
          key={index}
          className="flex min-h-14.5 items-center gap-3 border-t border-[#F0EFF5] px-5 py-2.75 first:border-t-0"
        >
          <span className="size-9.5 animate-pulse rounded-full bg-[#F1F0F7]" />
          <span className="flex min-w-0 flex-1 flex-col gap-2">
            <span className="h-3 w-2/5 animate-pulse rounded-md bg-[#F1F0F7]" />
            <span className="h-2.5 w-3/5 animate-pulse rounded-md bg-[#F1F0F7]" />
          </span>
        </div>
      ))}
    </div>
  )
}

export function QuickActionPage() {
  const outlet = useOutletContext<DashboardOutletContext | undefined>()
  const setShellMeta = outlet?.setShellMeta

  const token = readAccessToken()
  const user = useMemo(() => readStoredUser(), [])
  const [followUps, setFollowUps] = useState<FollowUp[]>([])
  const [sales, setSales] = useState<Sale[]>([])
  const [discountRequests, setDiscountRequests] = useState<DiscountRequestItem[]>([])
  const [oldPhoneStock, setOldPhoneStock] = useState(0)
  const [loading, setLoading] = useState(() => Boolean(token))
  const [statusMessage, setStatusMessage] = useState<string | null>(null)

  useEffect(() => {
    if (!token) {
      return
    }

    let cancelled = false
    const today = toDateInput(new Date())
    const scope = buildScopeParams(user)

    const salesParams = new URLSearchParams({
      limit: '100',
      startDate: today,
      endDate: today,
    })
    scope?.forEach((value, key) => salesParams.set(key, value))

    const discountParams = new URLSearchParams({
      limit: '5',
      status: 'PENDING,MODIFIED',
    })
    scope?.forEach((value, key) => discountParams.set(key, value))

    const salesRequest = scope
      ? api<SalesResponse>(`/sales?${salesParams.toString()}`, { token })
      : Promise.resolve<SalesResponse>({ sales: [], total: 0 })
    const discountRequest = scope
      ? api<DiscountRequestsResponse>(`/discountRequests?${discountParams.toString()}`, { token })
      : Promise.resolve<DiscountRequestsResponse>({ discountRequests: [], total: 0 })

    Promise.allSettled([
      api<FollowUpsResponse>('/followUps/today', { token }),
      salesRequest,
      discountRequest,
      api<DashboardResponse>('/dashboard/admin?include=kpis,inventory', { token }),
    ])
      .then(([followUpsResult, salesResult, discountsResult, dashboardResult]) => {
        if (cancelled) return

        const messages: string[] = []

        if (followUpsResult.status === 'fulfilled') {
          setFollowUps(followUpsResult.value.followUps ?? [])
        } else {
          messages.push(messageFor(followUpsResult.reason, "Couldn't load today's follow-ups."))
        }

        if (salesResult.status === 'fulfilled') {
          setSales(salesResult.value.sales ?? [])
        } else {
          messages.push(messageFor(salesResult.reason, "Couldn't load today's sales."))
        }

        if (discountsResult.status === 'fulfilled') {
          setDiscountRequests(discountsResult.value.discountRequests ?? [])
        } else {
          messages.push(messageFor(discountsResult.reason, "Couldn't load discount requests."))
        }

        if (dashboardResult.status === 'fulfilled') {
          setOldPhoneStock(dashboardResult.value.kpis?.inventory.totalOldPhones ?? 0)
        } else {
          messages.push(messageFor(dashboardResult.reason, 'Could not load the store overview.'))
        }

        if (messages.length > 0) {
          setStatusMessage(messages[0] ?? null)
        }

        setLoading(false)
      })
      .catch(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [token, user])

  const pendingDiscounts = useMemo(
    () => discountRequests.filter(
      (item) => item.status === 'PENDING' || item.status === 'MODIFIED',
    ),
    [discountRequests],
  )

  const todayRevenue = useMemo(
    () => sales.reduce((sum, sale) => sum + Number(sale.totalPrice || 0), 0),
    [sales],
  )

  const todayLabel = useMemo(() => formatDate(new Date()), [])

  const needsItems = useMemo<NeedsItem[]>(() => {
    const items: NeedsItem[] = []

    followUps.slice(0, 2).forEach((followUp) => {
      items.push({
        id: `follow-up-${followUp.id}`,
        title: followUp.customer.name,
        subtitle: followUp.note ?? 'Follow-up scheduled',
        meta: formatTime(followUp.followUpDate),
        to: '/follow-ups',
        icon: Phone,
        tone: 'primary',
      })
    })

    pendingDiscounts.slice(0, 2).forEach((item) => {
      const original = Number(item.originalPrice || 0)
      const requested = Number(item.requestedPrice || 0)
      const diff = Math.max(0, original - requested)
      items.push({
        id: `discount-${item.id}`,
        title: diff > 0 ? `Discount · ${formatINR(diff)} off` : 'Discount request',
        subtitle: `${item.employee?.name ?? 'Staff'} for ${item.customerName ?? 'customer'}`,
        meta: formatRelativeAge(item.createdAt),
        to: '/discounts',
        icon: Tag,
        tone: item.status === 'MODIFIED' ? 'warning' : 'neutral',
      })
    })

    return items.slice(0, 4)
  }, [followUps, pendingDiscounts])

  const greeting =
    user?.role === 'ADMIN' ? 'Owner' : user?.role === 'STORE_MANAGER' ? 'Manager' : 'Staff'
  const storeLabel = user?.storeId != null ? `Store #${user.storeId}` : 'No store assigned'

  useEffect(() => {
    setShellMeta?.({
      badges: {
        oldPhones: 0,
        discounts: pendingDiscounts.length,
        followUps: followUps.length,
        actionCenter: 0,
        notifications: 0,
      },
    })
  }, [setShellMeta, pendingDiscounts.length, followUps.length])

  if (!token) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="w-full max-w-sm rounded-[20px] bg-white p-6 text-center shadow-[0_1px_2px_rgba(30,20,90,0.05),0_8px_24px_rgba(30,20,90,0.045)]">
          <h2 className="text-lg font-extrabold tracking-[-0.02em] text-ink">Session required</h2>
          <p className="mt-1.5 text-sm text-muted">Please log in again to continue.</p>
          <Link
            to="/login"
            className="mt-4 inline-flex h-10 items-center justify-center rounded-[20px] bg-primary px-5 font-bold text-white"
          >
            Log in
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4.5">
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="min-w-0">
          <h1 className="text-[26px] leading-[1.2] font-extrabold tracking-[-0.03em] text-ink md:text-[28px]">
            Hello, {greeting}
          </h1>
          <p className="mt-0.75 text-sm text-muted">
            {todayLabel} · {storeLabel}
          </p>
        </div>

        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <Link
            to="/sales/new"
            className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-[20px] bg-primary px-4.5 font-bold whitespace-nowrap text-white shadow-[0_6px_16px_color-mix(in_srgb,#5B4BFF_30%,transparent)] transition-transform active:scale-97 sm:h-10 sm:flex-none"
          >
            <Plus size={17} aria-hidden="true" />
            <span>New bill</span>
          </Link>
          <Link
            to="/reports"
            className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-[20px] bg-white px-4.5 font-bold whitespace-nowrap text-ink shadow-[0_1px_2px_rgba(30,20,90,0.08),0_0_0_1px_#E9E7F1] transition-colors hover:bg-[#F8F8FB] sm:h-10 sm:flex-none"
          >
            <BarChart3 size={17} aria-hidden="true" />
            <span>Today’s report</span>
          </Link>
        </div>
      </header>

      {statusMessage && (
        <div
          role="status"
          className="rounded-2xl bg-[#FFF1DE] px-4 py-3 text-[13px] font-medium text-[#964C00]"
        >
          {statusMessage}
        </div>
      )}

      <section className="rounded-[20px] bg-white p-4.5 shadow-[0_1px_2px_rgba(30,20,90,0.05),0_8px_24px_rgba(30,20,90,0.045)]">
        <div className="flex flex-wrap items-end justify-between gap-2 px-1.5 pb-3.5">
          <div>
            <h2 className="text-base leading-[1.35] font-bold tracking-[-0.015em] text-ink">
              Quick actions
            </h2>
            <p className="mt-0.5 text-[13px] font-medium text-muted">
              The most common jobs, one tap away.
            </p>
          </div>
          <Link
            to="/tasks"
            className="font-semibold whitespace-nowrap text-primary hover:underline"
          >
            Task list
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {PRIMARY_ACTIONS.map((action) => (
            <Link
              key={action.to}
              to={action.to}
              className="flex min-h-24 items-center gap-3.5 rounded-[20px] border border-line bg-surface p-4 transition-colors hover:bg-white hover:shadow-[0_1px_2px_rgba(30,20,90,0.05),0_8px_24px_rgba(30,20,90,0.045)]"
            >
              <span
                className={`inline-flex size-11 shrink-0 items-center justify-center rounded-full ${TONE_CLASSES[action.tone]}`}
              >
                <action.icon size={19} aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block font-bold text-ink">{action.label}</span>
                <span className="mt-0.5 block text-[13px] font-medium text-muted">
                  {action.description}
                </span>
              </span>
            </Link>
          ))}
        </div>

        <div className="mt-4 border-t border-line pt-3.5">
          <p className="px-1.5 pb-2 text-xs font-semibold tracking-wide text-muted uppercase">
            More actions
          </p>
          <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
            {MORE_ACTIONS.map((action) => (
              <Link
                key={action.to}
                to={action.to}
                className="flex items-center gap-3 rounded-xl px-1.5 py-2 transition-colors hover:bg-surface"
              >
                <span
                  className={`inline-flex size-9 shrink-0 items-center justify-center rounded-full ${TONE_CLASSES[action.tone]}`}
                >
                  <action.icon size={16} aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-ink">
                    {action.label}
                  </span>
                  <span className="block truncate text-[13px] font-medium text-muted">
                    {action.description}
                  </span>
                </span>
                <ChevronRight
                  size={15}
                  className="shrink-0 text-[#A9A6B8]"
                  aria-hidden="true"
                />
              </Link>
            ))}
          </div>
        </div>
      </section>

      <div className="flex flex-wrap items-start gap-4.5">
        <div className="flex min-w-0 flex-[999_1_600px] flex-col gap-4">
          <section className="overflow-hidden rounded-[20px] bg-white shadow-[0_1px_2px_rgba(30,20,90,0.05),0_8px_24px_rgba(30,20,90,0.045)]">
            <div className="flex items-center justify-between gap-3 px-5 pt-4.5 pb-3">
              <h2 className="text-base leading-[1.35] font-bold tracking-[-0.015em] text-ink">
                Needs you
              </h2>
              <Link
                to="/follow-ups"
                className="font-semibold whitespace-nowrap text-primary hover:underline"
              >
                {loading ? '…' : `${needsItems.length} waiting`}
              </Link>
            </div>

            {loading ? (
              <LoadingRows />
            ) : needsItems.length === 0 ? (
              <p className="border-t border-[#F0EFF5] px-5 py-6 text-center text-sm text-muted">
                Nothing needs you right now.
              </p>
            ) : (
              <div className="flex flex-col">
                {needsItems.map((item, index) => (
                  <Link
                    key={item.id}
                    to={item.to}
                    className={`flex min-h-14.5 items-center gap-3 px-5 py-2.75 transition-colors hover:bg-surface ${
                      index > 0 ? 'border-t border-[#F0EFF5]' : ''
                    }`}
                  >
                    <span
                      className={`inline-flex size-9.5 shrink-0 items-center justify-center rounded-full ${TONE_CLASSES[item.tone]}`}
                    >
                      <item.icon size={18} aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold text-ink">{item.title}</span>
                      <span className="block truncate text-[13px] font-medium text-muted">
                        {item.subtitle}
                      </span>
                    </span>
                    <span className="shrink-0 text-[12.5px] font-bold text-muted">
                      {item.meta}
                    </span>
                    <ChevronRight
                      size={15}
                      className="shrink-0 text-[#A9A6B8]"
                      aria-hidden="true"
                    />
                  </Link>
                ))}
              </div>
            )}
          </section>

          <section className="overflow-hidden rounded-[20px] bg-white shadow-[0_1px_2px_rgba(30,20,90,0.05),0_8px_24px_rgba(30,20,90,0.045)]">
            <div className="flex items-center justify-between gap-3 px-5 pt-4.5 pb-3">
              <h2 className="text-base leading-[1.35] font-bold tracking-[-0.015em] text-ink">
                My latest bills
              </h2>
              <Link
                to="/sales"
                className="font-semibold whitespace-nowrap text-primary hover:underline"
              >
                All bills
              </Link>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-140 border-separate border-spacing-0 text-sm">
                <thead>
                  <tr>
                    <th
                      scope="col"
                      className="w-[34%] bg-surface py-2.5 pl-5 pr-3 text-left text-[13px] font-semibold whitespace-nowrap text-muted"
                    >
                      Customer
                    </th>
                    <th
                      scope="col"
                      className="w-[14%] bg-surface px-3 py-2.5 text-left text-[13px] font-semibold whitespace-nowrap text-muted"
                    >
                      Sale
                    </th>
                    <th
                      scope="col"
                      className="w-[16%] bg-surface px-3 py-2.5 text-left text-[13px] font-semibold whitespace-nowrap text-muted"
                    >
                      Paid by
                    </th>
                    <th
                      scope="col"
                      className="w-[16%] bg-surface px-3 py-2.5 text-left text-[13px] font-semibold whitespace-nowrap text-muted"
                    >
                      Time
                    </th>
                    <th
                      scope="col"
                      className="w-[20%] bg-surface py-2.5 pr-5 pl-3 text-right text-[13px] font-semibold whitespace-nowrap text-muted"
                    >
                      Amount
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={5} className="border-t border-[#F0EFF5] px-5 py-8">
                        <LoadingRows />
                      </td>
                    </tr>
                  ) : sales.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="border-t border-[#F0EFF5] px-5 py-8 text-center text-sm text-muted"
                      >
                        No bills recorded today yet.
                      </td>
                    </tr>
                  ) : (
                    sales.slice(0, 5).map((sale) => (
                      <tr key={sale.id}>
                        <td className="px-3 py-2.5 pl-5">
                          <div className="flex min-w-0 items-center gap-3">
                            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[color-mix(in_srgb,#5B4BFF_10%,white)] text-[12.5px] font-bold text-primary">
                              {getInitials(sale.customer.name)}
                            </span>
                            <span className="min-w-0">
                              <span className="block truncate font-semibold text-ink">
                                {sale.customer.name}
                              </span>
                              <span className="block truncate text-xs font-medium text-muted">
                                {sale.customer.phoneNumber}
                              </span>
                            </span>
                          </div>
                        </td>
                        <td className="px-3 py-2.5 font-semibold text-ink">#{sale.id}</td>
                        <td className="px-3 py-2.5 font-medium text-body">
                          {formatPaymentMethod(sale.paymentMethod)}
                        </td>
                        <td className="px-3 py-2.5 font-medium text-muted">
                          {formatTime(sale.createdAt)}
                        </td>
                        <td className="px-3 py-2.5 pr-5 pl-3 text-right font-bold whitespace-nowrap text-ink tabular-nums">
                          {formatINR(Number(sale.totalPrice))}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        <aside className="flex min-w-0 flex-[1_1_380px] flex-col gap-4">
          <div className="grid grid-cols-2 gap-4">
            <StatCard
              label="My sales today"
              value={loading ? '…' : formatINR(todayRevenue)}
              subtitle={`${sales.length} ${sales.length === 1 ? 'bill' : 'bills'}`}
              to="/sales"
            />
            <StatCard
              label="Follow-ups today"
              value={loading ? '…' : String(followUps.length)}
              subtitle={followUps.length > 0 ? 'Needs a call' : 'All caught up'}
              to="/follow-ups"
              subtitleClassName={followUps.length > 0 ? 'text-danger' : 'text-muted'}
            />
            <StatCard
              label="Pending discounts"
              value={loading ? '…' : String(pendingDiscounts.length)}
              subtitle={pendingDiscounts.length > 0 ? 'Waiting for review' : 'None waiting'}
              to="/discounts"
              subtitleClassName={
                pendingDiscounts.length > 0 ? 'text-[#964C00]' : 'text-muted'
              }
            />
            <StatCard
              label="Old phones in stock"
              value={loading ? '…' : String(oldPhoneStock)}
              subtitle="Available to sell"
              to="/stock"
            />
          </div>

          <section className="overflow-hidden rounded-[20px] bg-white shadow-[0_1px_2px_rgba(30,20,90,0.05),0_8px_24px_rgba(30,20,90,0.045)]">
            <div className="flex items-center justify-between gap-3 px-5 pt-4.5 pb-3">
              <h2 className="text-base leading-[1.35] font-bold tracking-[-0.015em] text-ink">
                Follow-ups today
              </h2>
              <Link
                to="/follow-ups"
                className="font-semibold whitespace-nowrap text-primary hover:underline"
              >
                View all
              </Link>
            </div>

            {loading ? (
              <LoadingRows />
            ) : followUps.length === 0 ? (
              <p className="border-t border-[#F0EFF5] px-5 py-6 text-center text-sm text-muted">
                No follow-ups scheduled for today.
              </p>
            ) : (
              <div className="flex flex-col">
                {followUps.slice(0, 5).map((followUp, index) => (
                  <Link
                    key={followUp.id}
                    to="/follow-ups"
                    className={`flex min-h-14.5 items-center gap-3 px-5 py-2.75 transition-colors hover:bg-surface ${
                      index > 0 ? 'border-t border-[#F0EFF5]' : ''
                    }`}
                  >
                    <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[color-mix(in_srgb,#5B4BFF_10%,white)] text-primary">
                      <Phone size={18} aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold text-ink">
                        {followUp.customer.name}
                      </span>
                      <span className="block truncate text-[13px] font-medium text-muted">
                        {followUp.note ?? 'Follow-up scheduled'}
                      </span>
                    </span>
                    <span className="shrink-0 text-sm font-bold text-muted">
                      {formatTime(followUp.followUpDate)}
                    </span>
                    <ChevronRight
                      size={15}
                      className="shrink-0 text-[#A9A6B8]"
                      aria-hidden="true"
                    />
                  </Link>
                ))}
              </div>
            )}
          </section>
        </aside>
      </div>
    </div>
  )
}