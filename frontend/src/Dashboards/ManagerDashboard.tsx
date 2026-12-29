import {
  ArrowLeftRight,
  BarChart3,
  ChevronRight,
  ListChecks,
  Lock,
  Package,
  Tag,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useOutletContext } from 'react-router'

import type { DashboardOutletContext } from '@/layouts/DashboardLayout'
import { ApiError, api } from '@/lib/api'

interface DashboardTrendPoint {
  period: string
  totalRevenue: number
  totalQuantity: number
  totalSales: number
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

interface AdminDashboardResponse {
  meta?: {
    generatedAt: string
    cacheTtlSec: number
    partials: boolean
    sectionErrors: Record<string, string>
  }
  kpis?: {
    period: string
    startDate: string
    endDate: string
    inventory: { totalNewPhones: number; totalOldPhones: number }
    pending: { discountRequests: number; tasks: number }
    totals: { totalQuantity: number; totalRevenue: number; totalSales: number }
  }
  analytics?: {
    summary: {
      totalSummary: { totalSales: number; totalQuantity: number; totalRevenue: number }
    }
    trends: {
      interval: 'daily' | 'weekly' | 'monthly'
      totalSummary: { totalSales: number; totalQuantity: number; totalRevenue: number }
      trends: DashboardTrendPoint[]
    }
  }
  discountRequests?: {
    items: DiscountRequestItem[]
  }
}

interface ActionCenterItem {
  id: string
  type: string
  entityType: string
  entityId: number
  title: string
  message: string
  dueAt: string | null
  priority: string
  cta: string
  owner?: { id: number; name?: string } | null
  storeId?: number | null
}

interface ActionCenterResponse {
  success: boolean
  message: string
  data: {
    items: ActionCenterItem[]
    counts: {
      high: number
      total: number
      unreadNotifications: number
    }
  }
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

function formatINR(value: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Number.isFinite(value) ? value : 0)
}

function formatCompactINR(value: number): string {
  if (value <= 0) return ''
  if (value >= 100000) {
    return `₹${(value / 100000).toFixed(1)} L`
  }
  if (value >= 1000) {
    return `₹${(value / 1000).toFixed(1)} k`
  }
  return `₹${Math.round(value)}`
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

function buildLastSevenDays(): Array<{ key: string; label: string; isToday: boolean }> {
  const days: Array<{ key: string; label: string; isToday: boolean }> = []
  const now = new Date()
  for (let offset = 6; offset >= 0; offset -= 1) {
    const date = new Date(now)
    date.setDate(now.getDate() - offset)
    const key = date.toISOString().slice(0, 10)
    const label = offset === 0 ? 'Today' : date.toLocaleDateString('en-IN', { weekday: 'short' })
    days.push({ key, label, isToday: offset === 0 })
  }
  return days
}

function formatHeaderDate(): string {
  return new Date().toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  })
}

export function ManagerDashboard() {
  const outlet = useOutletContext<DashboardOutletContext | undefined>()
  const setShellMeta = outlet?.setShellMeta

  const [dashboard, setDashboard] = useState<AdminDashboardResponse | null>(null)
  const [actionCenter, setActionCenter] = useState<ActionCenterResponse['data'] | null>(null)
  const [loading, setLoading] = useState(() => Boolean(readAccessToken()))
  const [statusMessage, setStatusMessage] = useState<string | null>(null)

  const todayDays = useMemo(() => buildLastSevenDays(), [])
  const todayKey = todayDays[todayDays.length - 1]?.key ?? ''
  const headerDate = useMemo(() => formatHeaderDate(), [])

  useEffect(() => {
    const token = readAccessToken()
    if (!token) {
      return
    }

    let cancelled = false

    Promise.allSettled([
      api<AdminDashboardResponse>(
        '/dashboard/admin?include=kpis,analytics,recentSales,inventory,tasks,discountRequests&period=7d',
        { token },
      ),
      api<ActionCenterResponse>('/ops/action-center', { token }),
    ])
      .then(([dashboardResult, actionResult]) => {
        if (cancelled) return

        const messages: string[] = []
        let nextDiscounts = 0
        let nextFollowUps = 0
        let nextActionTotal = 0
        let nextNotifications = 0
        let nextStoreName: string | undefined

        if (dashboardResult.status === 'fulfilled') {
          setDashboard(dashboardResult.value)
          nextDiscounts = dashboardResult.value.kpis?.pending.discountRequests ?? 0
          const firstStore = dashboardResult.value.discountRequests?.items.find(
            (item) => item.store,
          )?.store?.name
          if (firstStore) nextStoreName = firstStore
        } else {
          const reason = dashboardResult.reason
          if (reason instanceof ApiError) {
            messages.push(reason.message)
          } else {
            messages.push('Could not load dashboard metrics.')
          }
        }

        if (actionResult.status === 'fulfilled') {
          const data = actionResult.value.data
          setActionCenter(data)
          nextActionTotal = data.counts.total
          nextNotifications = data.counts.unreadNotifications
          nextFollowUps = data.items.filter(
            (item) => item.type === 'OVERDUE_FOLLOW_UP' || item.type === 'MISSED_FOLLOW_UP',
          ).length
        } else if (dashboardResult.status === 'fulfilled') {
          const reason = actionResult.reason
          messages.push(
            reason instanceof ApiError ? reason.message : 'Could not load action center items.',
          )
        }

        if (messages.length > 0) {
          setStatusMessage(messages[0] ?? null)
        }

        setShellMeta?.({
          ...(nextStoreName ? { storeName: nextStoreName } : {}),
          badges: {
            oldPhones: 0,
            discounts: nextDiscounts,
            followUps: nextFollowUps,
            actionCenter: nextActionTotal,
            notifications: nextNotifications,
          },
        })
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [setShellMeta])

  const trendByDate = useMemo(() => {
    const map = new Map<string, DashboardTrendPoint>()
    for (const point of dashboard?.analytics?.trends.trends ?? []) {
      map.set(point.period.slice(0, 10), point)
    }
    return map
  }, [dashboard])

  const chartBars = useMemo(() => {
    const values = todayDays.map((day) => {
      const point = trendByDate.get(day.key)
      return {
        ...day,
        revenue: point?.totalRevenue ?? 0,
        sales: point?.totalSales ?? 0,
      }
    })
    const maxRevenue = Math.max(...values.map((item) => item.revenue), 0)
    return values.map((item) => ({
      ...item,
      heightPx: maxRevenue > 0 ? Math.max(8, Math.round((item.revenue / maxRevenue) * 126)) : 0,
      showLabel: item.isToday || (maxRevenue > 0 && item.revenue === maxRevenue),
    }))
  }, [todayDays, trendByDate])

  const todayPoint = trendByDate.get(todayKey)
  const todayRevenue = todayPoint?.totalRevenue ?? 0
  const todayBills = todayPoint?.totalSales ?? 0
  const sevenDayRevenue = dashboard?.analytics?.trends.totalSummary.totalRevenue ?? 0

  const pendingApprovals = useMemo(() => {
    const discountItems = (dashboard?.discountRequests?.items ?? [])
      .filter((item) => item.status === 'PENDING' || item.status === 'MODIFIED')
      .map((item) => {
        const original = Number(item.originalPrice || 0)
        const requested = Number(item.requestedPrice || 0)
        const diff = Math.max(0, original - requested)
        return {
          id: `discount-${item.id}`,
          kind: 'discount' as const,
          title: diff > 0 ? `Discount · ${formatINR(diff)} off` : 'Discount request',
          subtitle: `${item.employee?.name ?? 'Staff'} for ${item.customerName ?? 'customer'}`,
          age: formatRelativeAge(item.createdAt),
          to: '/discounts',
        }
      })

    const taskApprovals = (actionCenter?.items ?? [])
      .filter((item) => item.type === 'DISCOUNT_APPROVAL')
      .filter(
        (item) => !discountItems.some((existing) => existing.id === `discount-${item.entityId}`),
      )
      .map((item) => ({
        id: item.id,
        kind: 'discount' as const,
        title: item.title,
        subtitle: item.message,
        age: formatRelativeAge(item.dueAt),
        to: '/discounts',
      }))

    return [...discountItems, ...taskApprovals].slice(0, 3)
  }, [dashboard, actionCenter])

  const pendingCount = dashboard?.kpis?.pending.discountRequests ?? pendingApprovals.length

  const followUpsLateCount = useMemo(
    () =>
      (actionCenter?.items ?? []).filter(
        (item) => item.type === 'OVERDUE_FOLLOW_UP' || item.type === 'MISSED_FOLLOW_UP',
      ).length,
    [actionCenter],
  )

  const alsoTodayItems = useMemo(
    () =>
      (actionCenter?.items ?? [])
        .filter((item) =>
          ['RESERVATION_EXPIRING', 'WAITLIST_MATCH', 'TASK', 'STALE_LEAD'].includes(item.type),
        )
        .slice(0, 3),
    [actionCenter],
  )

  const storeLabel =
    dashboard?.discountRequests?.items.find((item) => item.store)?.store?.name ?? 'Your store'

  return (
    <div className="flex flex-col gap-4.5">
      {/* Page header */}
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="min-w-0">
          <h1 className="text-[26px] leading-[1.2] font-extrabold tracking-[-0.03em] text-ink md:text-[28px]">
            Hello, Manager
          </h1>
          <p className="mt-0.75 text-sm text-muted">
            {headerDate} · {storeLabel}
          </p>
        </div>

        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <Link
            to="/old-phones/add"
            className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-[20px] bg-white px-4.5 font-bold whitespace-nowrap text-ink shadow-[0_1px_2px_rgba(30,20,90,0.08),0_0_0_1px_#E9E7F1] transition-colors hover:bg-[#F8F8FB] sm:h-10 sm:flex-none"
          >
            <ArrowLeftRight size={17} aria-hidden="true" />
            <span>Buy old phone</span>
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

      {/* Main split layout */}
      <div className="flex flex-wrap items-start gap-4.5">
        {/* Left main column */}
        <div className="flex min-w-0 flex-[999_1_600px] flex-col gap-4">
          {/* Store sales today */}
          <section className="rounded-[20px] bg-white px-5 py-4.5 shadow-[0_1px_2px_rgba(30,20,90,0.05),0_8px_24px_rgba(30,20,90,0.045)]">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <span className="font-semibold text-muted">Store sales today</span>
                <div className="text-[30px] leading-[1.25] font-extrabold tracking-[-0.03em] text-ink md:text-[34px]">
                  {loading ? '…' : formatINR(todayRevenue)}
                </div>
                <span className="font-semibold text-success">
                  {todayBills} bills · 7-day total {formatINR(sevenDayRevenue)}
                </span>
              </div>
            </div>

            <span className="mt-3.5 mb-5 block h-2 overflow-hidden rounded-sm bg-[#E9E7F2]">
              <span
                className="block h-full rounded-sm bg-primary transition-all"
                style={{
                  width: `${
                    sevenDayRevenue > 0
                      ? Math.min(100, Math.round((todayRevenue / sevenDayRevenue) * 100))
                      : 0
                  }%`,
                }}
              />
            </span>

            <div
              role="img"
              aria-label="7-day store sales bar chart"
              className="flex h-44 items-end gap-2.5"
            >
              {chartBars.map((bar) => (
                <div
                  key={bar.key}
                  className="group relative flex h-full min-w-0 flex-1 flex-col items-center justify-end"
                >
                  {bar.revenue > 0 && (
                    <span className="pointer-events-none absolute -top-2 z-10 rounded-lg bg-ink px-2.25 py-1 text-xs font-semibold whitespace-nowrap text-white opacity-0 transition-opacity group-hover:opacity-100">
                      {bar.label}: {formatCompactINR(bar.revenue)}
                    </span>
                  )}
                  <span className="mb-1.25 min-h-[17px] text-xs font-bold whitespace-nowrap text-ink">
                    {bar.showLabel ? formatCompactINR(bar.revenue) : ''}
                  </span>
                  <span
                    className={`w-full max-w-[34px] rounded-t-[6px] ${
                      bar.isToday
                        ? bar.revenue > 0
                          ? 'bg-primary'
                          : 'bg-[color-mix(in_srgb,#5B4BFF_20%,white)]'
                        : 'bg-[#DAD7E8]'
                    }`}
                    style={{ height: `${bar.heightPx > 0 ? bar.heightPx : 6}px` }}
                  />
                  <span className="mt-1.75 h-[19px] text-xs whitespace-nowrap text-muted">
                    {bar.label}
                  </span>
                </div>
              ))}
            </div>
          </section>

          {/* My team today */}
          <section className="overflow-hidden rounded-[20px] bg-white shadow-[0_1px_2px_rgba(30,20,90,0.05),0_8px_24px_rgba(30,20,90,0.045)]">
            <div className="flex items-center justify-between gap-3 px-5 pt-4.5 pb-3">
              <h2 className="text-base leading-[1.35] font-bold tracking-[-0.015em] text-ink">
                My team today
              </h2>
              <Link
                to="/staff"
                className="font-semibold whitespace-nowrap text-primary hover:underline"
              >
                All staff
              </Link>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] border-separate border-spacing-0 text-sm">
                <thead>
                  <tr>
                    <th
                      scope="col"
                      className="w-[34%] bg-surface py-2.5 pr-3 pl-5 text-left text-[13px] font-semibold whitespace-nowrap text-muted"
                    >
                      Name
                    </th>
                    <th
                      scope="col"
                      className="w-[12%] bg-surface px-3 py-2.5 text-right text-[13px] font-semibold whitespace-nowrap text-muted"
                    >
                      Bills
                    </th>
                    <th
                      scope="col"
                      className="w-[20%] bg-surface px-3 py-2.5 text-right text-[13px] font-semibold whitespace-nowrap text-muted"
                    >
                      Sales
                    </th>
                    <th
                      scope="col"
                      className="w-[18%] bg-surface px-3 py-2.5 text-right text-[13px] font-semibold whitespace-nowrap text-muted"
                    >
                      Follow-ups
                    </th>
                    <th
                      scope="col"
                      className="w-[16%] bg-surface py-2.5 pr-5 pl-3 text-right text-[13px] font-semibold whitespace-nowrap text-muted"
                    />
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td
                      colSpan={5}
                      className="border-t border-[#F0EFF5] px-5 py-8 text-center text-sm text-muted"
                    >
                      No team sales data recorded today yet.
                    </td>
                  </tr>
                </tbody>
                <tfoot>
                  <tr>
                    <td className="border-t border-[#F0EFF5] bg-surface py-2.75 pr-3 pl-5 text-left font-bold text-ink">
                      {storeLabel}
                    </td>
                    <td className="border-t border-[#F0EFF5] bg-surface px-3 py-2.75 text-right font-bold text-ink">
                      {todayBills}
                    </td>
                    <td className="border-t border-[#F0EFF5] bg-surface px-3 py-2.75 text-right font-bold whitespace-nowrap text-ink tabular-nums">
                      {formatINR(todayRevenue)}
                    </td>
                    <td className="border-t border-[#F0EFF5] bg-surface px-3 py-2.75 text-right font-bold text-ink">
                      {followUpsLateCount} late
                    </td>
                    <td className="border-t border-[#F0EFF5] bg-surface py-2.75 pr-5 pl-3" />
                  </tr>
                </tfoot>
              </table>
            </div>
          </section>
        </div>

        {/* Right side column */}
        <aside className="flex max-w-full min-w-0 flex-[1_1_380px] flex-col gap-4">
          {/* Approve now */}
          <section className="overflow-hidden rounded-[20px] bg-white shadow-[0_1px_2px_rgba(30,20,90,0.05),0_8px_24px_rgba(30,20,90,0.045)]">
            <div className="flex items-center justify-between gap-3 px-5 pt-4.5 pb-3">
              <h2 className="text-base leading-[1.35] font-bold tracking-[-0.015em] text-ink">
                Approve now
              </h2>
              <Link
                to="/discounts"
                className="font-semibold whitespace-nowrap text-primary hover:underline"
              >
                {pendingCount} waiting
              </Link>
            </div>

            {pendingApprovals.length === 0 ? (
              <p className="border-t border-[#F0EFF5] px-5 py-6 text-center text-sm text-muted">
                No approvals waiting right now.
              </p>
            ) : (
              <div className="flex flex-col">
                {pendingApprovals.map((item, idx) => (
                  <Link
                    key={item.id}
                    to={item.to}
                    className={`flex min-h-[58px] items-center gap-3 px-5 py-2.75 transition-colors hover:bg-surface ${
                      idx > 0 ? 'border-t border-[#F0EFF5]' : ''
                    }`}
                  >
                    <span className="inline-flex size-9.5 shrink-0 items-center justify-center rounded-full bg-[color-mix(in_srgb,#5B4BFF_10%,white)] text-primary">
                      <Tag size={18} aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold text-ink">{item.title}</span>
                      <span className="block truncate text-[13px] font-medium text-muted">
                        {item.subtitle}
                      </span>
                    </span>
                    <span
                      className={`inline-flex h-6 items-center rounded-xl px-2.5 text-[12.5px] font-bold whitespace-nowrap ${
                        item.age === 'New'
                          ? 'bg-[color-mix(in_srgb,#5B4BFF_10%,white)] text-primary'
                          : 'bg-[#F1F0F7] text-[#5F5C74]'
                      }`}
                    >
                      {item.age}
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

          {/* KPI stat pair */}
          <div className="grid grid-cols-2 gap-4">
            <Link
              to="/follow-ups"
              className="flex flex-col gap-0.5 rounded-[20px] bg-white px-5 py-4 shadow-[0_1px_2px_rgba(30,20,90,0.05),0_8px_24px_rgba(30,20,90,0.045)] transition-colors hover:bg-surface"
            >
              <span className="font-semibold text-muted">Follow-ups late</span>
              <span className="text-[26px] leading-[1.25] font-extrabold tracking-[-0.03em] text-ink">
                {followUpsLateCount}
              </span>
              <span
                className={`text-[13px] font-semibold ${
                  followUpsLateCount > 0 ? 'text-danger' : 'text-muted'
                }`}
              >
                {followUpsLateCount > 0 ? 'Needs a push' : 'All caught up'}
              </span>
            </Link>

            <Link
              to="/stock"
              className="flex flex-col gap-0.5 rounded-[20px] bg-white px-5 py-4 shadow-[0_1px_2px_rgba(30,20,90,0.05),0_8px_24px_rgba(30,20,90,0.045)] transition-colors hover:bg-surface"
            >
              <span className="font-semibold text-muted">Low stock</span>
              <span className="text-[26px] leading-[1.25] font-extrabold tracking-[-0.03em] text-ink">
                0 items
              </span>
              <span className="text-[13px] font-semibold text-muted">All stocked</span>
            </Link>
          </div>

          {/* Also today */}
          <section className="overflow-hidden rounded-[20px] bg-white shadow-[0_1px_2px_rgba(30,20,90,0.05),0_8px_24px_rgba(30,20,90,0.045)]">
            <div className="flex items-center justify-between gap-3 px-5 pt-4.5 pb-3">
              <h2 className="text-base leading-[1.35] font-bold tracking-[-0.015em] text-ink">
                Also today
              </h2>
              <Link
                to="/action-center"
                className="font-semibold whitespace-nowrap text-primary hover:underline"
              >
                Action center
              </Link>
            </div>

            {alsoTodayItems.length === 0 ? (
              <p className="border-t border-[#F0EFF5] px-5 py-6 text-center text-sm text-muted">
                Nothing urgent for today.
              </p>
            ) : (
              <div className="flex flex-col">
                {alsoTodayItems.map((item, idx) => {
                  const Icon =
                    item.type === 'RESERVATION_EXPIRING'
                      ? Lock
                      : item.type === 'WAITLIST_MATCH'
                        ? Package
                        : ListChecks
                  const iconTone =
                    item.type === 'WAITLIST_MATCH'
                      ? 'bg-success-soft text-success'
                      : 'bg-[#F1F0F7] text-ink'
                  const isUrgent = item.priority === 'HIGH' || item.priority === 'CRITICAL'

                  return (
                    <Link
                      key={item.id}
                      to="/action-center"
                      className={`flex min-h-[58px] items-center gap-3 px-5 py-2.75 transition-colors hover:bg-surface ${
                        idx > 0 ? 'border-t border-[#F0EFF5]' : ''
                      }`}
                    >
                      <span
                        className={`inline-flex size-9.5 shrink-0 items-center justify-center rounded-full ${iconTone}`}
                      >
                        <Icon size={18} aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold text-ink">{item.title}</span>
                        <span className="block truncate text-[13px] font-medium text-muted">
                          {item.message}
                        </span>
                      </span>
                      {isUrgent && (
                        <span className="inline-flex h-6 items-center rounded-xl bg-danger-soft px-2.5 text-[12.5px] font-bold whitespace-nowrap text-danger">
                          Urgent
                        </span>
                      )}
                      <ChevronRight
                        size={15}
                        className="shrink-0 text-[#A9A6B8]"
                        aria-hidden="true"
                      />
                    </Link>
                  )
                })}
              </div>
            )}
          </section>
        </aside>
      </div>
    </div>
  )
}
