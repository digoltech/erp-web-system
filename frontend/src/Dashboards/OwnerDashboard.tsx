import {
  AlertTriangle,
  ArrowLeftRight,
  ChevronRight,
  Download,
  Flame,
  ListChecks,
  Store,
  Tag,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useOutletContext } from 'react-router'

import type { DashboardOutletContext } from '@/layouts/DashboardLayout'
import { ApiError, api } from '@/lib/api'

type RangeKey = 'today' | '7d' | '30d' | '12m'

interface StoreRow {
  id: number
  name: string
  city: string | null
  state: string | null
}

interface StoresListResponse {
  success: boolean
  message: string
  data: StoreRow[]
}

interface StoreBreakdownItem {
  storeId: number
  storeName: string
  inventoryType: string
  totalSales: number
  totalQuantity: number
  totalRevenue: number
}

interface TrendPoint {
  period: string
  totalRevenue: number
  totalQuantity: number
  totalSales: number
}

interface AdminDashboardResponse {
  kpis?: {
    period: string
    inventory: { totalNewPhones: number; totalOldPhones: number }
    pending: { discountRequests: number; tasks: number }
    totals: { totalQuantity: number; totalRevenue: number; totalSales: number }
  }
  analytics?: {
    summary: {
      totalSummary: { totalSales: number; totalQuantity: number; totalRevenue: number }
      breakdownByType: {
        newPhone: {
          totalSales: number
          totalQuantity: number
          totalRevenue: number
          stores: StoreBreakdownItem[]
        }
        oldPhone: {
          totalSales: number
          totalQuantity: number
          totalRevenue: number
          stores: StoreBreakdownItem[]
        }
        otherInventory: {
          totalSales: number
          totalQuantity: number
          totalRevenue: number
          stores: StoreBreakdownItem[]
        }
      }
    }
    trends: {
      interval: 'daily' | 'weekly' | 'monthly'
      totalSummary: { totalSales: number; totalQuantity: number; totalRevenue: number }
      trends: TrendPoint[]
    }
  }
  discountRequests?: {
    items: Array<{
      id: number
      status: string
      createdAt: string
      store: { id: number; name: string } | null
    }>
  }
}

interface ActionCenterItem {
  id: string
  type: string
  priority: string
  dueAt: string | null
  storeId?: number | null
}

interface ActionCenterResponse {
  success: boolean
  data: {
    items: ActionCenterItem[]
    counts: {
      high: number
      total: number
      unreadNotifications: number
    }
  }
}

const RANGE_OPTIONS: Array<{ key: RangeKey; label: string; apiPeriod: '7d' | '30d' | '12m' }> = [
  { key: 'today', label: 'Today', apiPeriod: '7d' },
  { key: '7d', label: '7 days', apiPeriod: '7d' },
  { key: '30d', label: '30 days', apiPeriod: '30d' },
  { key: '12m', label: '12 months', apiPeriod: '12m' },
]

const SERIES_COLORS = ['#5B4BFF', '#D9730D', '#0E9384', '#B72222']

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

function formatShortINR(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '₹0'
  if (value >= 10000000) return `₹${(value / 10000000).toFixed(1)} Cr`
  if (value >= 100000) return `₹${(value / 100000).toFixed(1)} L`
  if (value >= 1000) return `₹${(value / 1000).toFixed(1)}K`
  return formatINR(value)
}

function formatHeaderDate(): string {
  return new Date().toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  })
}

function buildLastSevenDays(): Array<{ key: string; label: string }> {
  const days: Array<{ key: string; label: string }> = []
  const now = new Date()
  for (let offset = 6; offset >= 0; offset -= 1) {
    const date = new Date(now)
    date.setDate(now.getDate() - offset)
    days.push({
      key: date.toISOString().slice(0, 10),
      label: date.toLocaleDateString('en-IN', { weekday: 'short' }),
    })
  }
  return days
}

function formatOldestWait(isoDates: string[], nowMs: number): string | null {
  if (isoDates.length === 0) return null
  const oldestMs = Math.min(...isoDates.map((d) => new Date(d).getTime()))
  const minutes = Math.max(0, Math.floor((nowMs - oldestMs) / 60000))
  if (minutes < 60) return `Oldest is waiting ${minutes} m`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `Oldest is waiting ${hours} h`
  return `Oldest is waiting ${Math.floor(hours / 24)} d`
}

export function OwnerDashboard() {
  const outlet = useOutletContext<DashboardOutletContext | undefined>()
  const setShellMeta = outlet?.setShellMeta

  const [range, setRange] = useState<RangeKey>('today')
  const [renderedAt] = useState(() => Date.now())
  const [dashboard, setDashboard] = useState<AdminDashboardResponse | null>(null)
  const [actionCenter, setActionCenter] = useState<ActionCenterResponse['data'] | null>(null)
  const [stores, setStores] = useState<StoreRow[]>([])
  const [statusMessage, setStatusMessage] = useState<string | null>(null)

  const headerDate = useMemo(() => formatHeaderDate(), [])
  const sevenDays = useMemo(() => buildLastSevenDays(), [])
  const todayKey = sevenDays[sevenDays.length - 1]?.key ?? ''
  const selectedPeriod = RANGE_OPTIONS.find((opt) => opt.key === range)?.apiPeriod ?? '7d'

  useEffect(() => {
    setShellMeta?.({
      homePath: '/dashboard/owner',
      storeName: 'All stores',
      userName: 'Owner',
      userRole: 'Owner',
      userInitials: 'OW',
    })
  }, [setShellMeta])

  useEffect(() => {
    const token = readAccessToken()
    let cancelled = false

    const requests: [
      Promise<StoresListResponse>,
      Promise<AdminDashboardResponse> | null,
      Promise<ActionCenterResponse> | null,
    ] = [
      api<StoresListResponse>('/stores?page=1&limit=20', token ? { token } : {}),
      token
        ? api<AdminDashboardResponse>(
            `/dashboard/admin?include=kpis,analytics,recentSales,inventory,tasks,discountRequests&period=${selectedPeriod}`,
            { token },
          )
        : null,
      token ? api<ActionCenterResponse>('/ops/action-center', { token }) : null,
    ]

    Promise.allSettled(requests.map((req) => req ?? Promise.resolve(null))).then(
      ([storesRes, dashboardRes, actionRes]) => {
        if (cancelled) return

        const messages: string[] = []
        let nextDiscounts = 0
        let nextFollowUps = 0
        let nextActionTotal = 0
        let nextNotifications = 0

        if (storesRes.status === 'fulfilled' && storesRes.value) {
          setStores((storesRes.value as StoresListResponse).data ?? [])
        }

        if (dashboardRes.status === 'fulfilled' && dashboardRes.value) {
          const data = dashboardRes.value as AdminDashboardResponse
          setDashboard(data)
          nextDiscounts = data.kpis?.pending.discountRequests ?? 0
        } else if (dashboardRes.status === 'rejected') {
          const reason = dashboardRes.reason
          messages.push(
            reason instanceof ApiError ? reason.message : 'Could not load dashboard metrics.',
          )
        }

        if (actionRes.status === 'fulfilled' && actionRes.value) {
          const data = (actionRes.value as ActionCenterResponse).data
          setActionCenter(data)
          nextActionTotal = data.counts.total
          nextNotifications = data.counts.unreadNotifications
          nextFollowUps = data.items.filter(
            (item) => item.type === 'OVERDUE_FOLLOW_UP' || item.type === 'MISSED_FOLLOW_UP',
          ).length
        } else if (actionRes.status === 'rejected' && token) {
          const reason = actionRes.reason
          messages.push(
            reason instanceof ApiError ? reason.message : 'Could not load action center items.',
          )
        }

        setStatusMessage(messages[0] ?? null)

        if (token) {
          setShellMeta?.({
            badges: {
              oldPhones: 0,
              discounts: nextDiscounts,
              followUps: nextFollowUps,
              actionCenter: nextActionTotal,
              notifications: nextNotifications,
            },
          })
        }
      },
    )

    return () => {
      cancelled = true
    }
  }, [selectedPeriod, setShellMeta])

  const todayTrend = useMemo(
    () =>
      dashboard?.analytics?.trends.trends.find((point) => point.period.slice(0, 10) === todayKey),
    [dashboard, todayKey],
  )

  const kpiRevenue =
    range === 'today'
      ? (todayTrend?.totalRevenue ?? 0)
      : (dashboard?.kpis?.totals.totalRevenue ?? 0)
  const kpiBills =
    range === 'today' ? (todayTrend?.totalSales ?? 0) : (dashboard?.kpis?.totals.totalSales ?? 0)
  const avgBill = kpiBills > 0 ? kpiRevenue / kpiBills : 0
  const oldPhonesBought =
    dashboard?.analytics?.summary.breakdownByType.oldPhone.totalQuantity ??
    dashboard?.kpis?.inventory.totalOldPhones ??
    0
  const totalPhonesCount =
    (dashboard?.kpis?.inventory.totalNewPhones ?? 0) +
    (dashboard?.kpis?.inventory.totalOldPhones ?? 0)

  const storeMetrics = useMemo(() => {
    const byStore = new Map<
      number,
      {
        storeId: number
        name: string
        subtitle: string
        bills: number
        sales: number
        oldPhones: number
        waiting: number
      }
    >()

    for (const store of stores) {
      byStore.set(store.id, {
        storeId: store.id,
        name: store.name,
        subtitle: [store.city, store.state].filter(Boolean).join(' · ') || 'Active branch',
        bills: 0,
        sales: 0,
        oldPhones: 0,
        waiting: 0,
      })
    }

    const breakdown = dashboard?.analytics?.summary.breakdownByType
    if (breakdown) {
      for (const bucket of [breakdown.newPhone, breakdown.oldPhone, breakdown.otherInventory]) {
        for (const item of bucket.stores ?? []) {
          const existing = byStore.get(item.storeId) ?? {
            storeId: item.storeId,
            name: item.storeName,
            subtitle: 'Active branch',
            bills: 0,
            sales: 0,
            oldPhones: 0,
            waiting: 0,
          }
          existing.bills += item.totalSales
          existing.sales += item.totalRevenue
          if (item.inventoryType === 'OLD_PHONE') {
            existing.oldPhones += item.totalQuantity
          }
          byStore.set(item.storeId, existing)
        }
      }
    }

    for (const req of dashboard?.discountRequests?.items ?? []) {
      if (req.store && (req.status === 'PENDING' || req.status === 'MODIFIED')) {
        const existing = byStore.get(req.store.id)
        if (existing) existing.waiting += 1
      }
    }

    return Array.from(byStore.values())
  }, [stores, dashboard])

  const totals = useMemo(
    () =>
      storeMetrics.reduce(
        (acc, row) => ({
          bills: acc.bills + row.bills,
          sales: acc.sales + row.sales,
          oldPhones: acc.oldPhones + row.oldPhones,
          waiting: acc.waiting + row.waiting,
        }),
        { bills: 0, sales: 0, oldPhones: 0, waiting: 0 },
      ),
    [storeMetrics],
  )

  const pendingDiscountItems = useMemo(
    () =>
      (dashboard?.discountRequests?.items ?? []).filter(
        (item) => item.status === 'PENDING' || item.status === 'MODIFIED',
      ),
    [dashboard],
  )
  const pendingDiscountsCount =
    dashboard?.kpis?.pending.discountRequests ?? pendingDiscountItems.length
  const oldestDiscountText =
    formatOldestWait(
      pendingDiscountItems.map((item) => item.createdAt),
      renderedAt,
    ) ?? 'None waiting'
  const isDiscountLate = pendingDiscountItems.some(
    (item) => renderedAt - new Date(item.createdAt).getTime() >= 4 * 60 * 60 * 1000,
  )

  const openTasksCount = dashboard?.kpis?.pending.tasks ?? 0
  const lateTasksCount = useMemo(
    () =>
      (actionCenter?.items ?? []).filter(
        (item) =>
          item.type === 'TASK' && (item.priority === 'HIGH' || item.priority === 'CRITICAL'),
      ).length,
    [actionCenter],
  )
  const staleLeadsCount = useMemo(
    () => (actionCenter?.items ?? []).filter((item) => item.type === 'STALE_LEAD').length,
    [actionCenter],
  )

  const salesMetricLabel =
    range === 'today'
      ? 'Sales today'
      : range === '7d'
        ? 'Sales · 7 days'
        : range === '30d'
          ? 'Sales · 30 days'
          : 'Sales · 12 months'

  return (
    <div className="flex flex-col gap-4.5">
      {/* Header */}
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="min-w-0">
          <h1 className="text-[26px] leading-[1.2] font-extrabold tracking-[-0.03em] text-ink md:text-[28px]">
            Hello, Owner
          </h1>
          <p className="mt-0.75 text-sm text-muted">{headerDate} · All stores</p>
        </div>

        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <div className="inline-flex max-w-full flex-nowrap gap-0.75 overflow-x-auto rounded-[20px] bg-[#E9E7F2] p-0.75">
            {RANGE_OPTIONS.map((option) => (
              <button
                key={option.key}
                type="button"
                aria-pressed={range === option.key}
                onClick={() => setRange(option.key)}
                className={`inline-flex h-8.5 cursor-pointer items-center rounded-[17px] px-3.75 font-semibold whitespace-nowrap transition-shadow ${
                  range === option.key
                    ? 'bg-white text-ink shadow-[0_1px_3px_rgba(30,20,90,0.14)]'
                    : 'text-body hover:text-ink'
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>

          <Link
            to="/exports"
            className="inline-flex h-10 items-center justify-center gap-2 rounded-[20px] bg-white px-4.5 font-bold whitespace-nowrap text-ink shadow-[0_1px_2px_rgba(30,20,90,0.08),0_0_0_1px_#E9E7F1] transition-colors hover:bg-[#F8F8FB]"
          >
            <Download size={17} aria-hidden="true" />
            <span>Download</span>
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

      {/* Top 4 KPI cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Link
          to="/reports"
          className="flex flex-col gap-0.5 rounded-[20px] bg-white px-5 py-4 shadow-[0_1px_2px_rgba(30,20,90,0.05),0_8px_24px_rgba(30,20,90,0.045)] transition-colors hover:bg-surface"
        >
          <span className="font-semibold text-muted">{salesMetricLabel}</span>
          <span className="text-[26px] leading-[1.25] font-extrabold tracking-[-0.03em] text-ink">
            {formatINR(kpiRevenue)}
          </span>
          <span className="text-[13px] font-semibold text-muted">
            {kpiBills > 0 ? `${kpiBills} recorded bills` : 'No sales yet'}
          </span>
        </Link>

        <Link
          to="/sales"
          className="flex flex-col gap-0.5 rounded-[20px] bg-white px-5 py-4 shadow-[0_1px_2px_rgba(30,20,90,0.05),0_8px_24px_rgba(30,20,90,0.045)] transition-colors hover:bg-surface"
        >
          <span className="font-semibold text-muted">Bills</span>
          <span className="text-[26px] leading-[1.25] font-extrabold tracking-[-0.03em] text-ink">
            {kpiBills}
          </span>
          <span className="text-[13px] font-semibold text-muted">
            Avg. {formatShortINR(avgBill)}
          </span>
        </Link>

        <Link
          to="/old-phones"
          className="flex flex-col gap-0.5 rounded-[20px] bg-white px-5 py-4 shadow-[0_1px_2px_rgba(30,20,90,0.05),0_8px_24px_rgba(30,20,90,0.045)] transition-colors hover:bg-surface"
        >
          <span className="font-semibold text-muted">Old phones bought</span>
          <span className="text-[26px] leading-[1.25] font-extrabold tracking-[-0.03em] text-ink">
            {oldPhonesBought}
          </span>
          <span className="text-[13px] font-semibold text-muted">
            {stores.length} {stores.length === 1 ? 'store' : 'stores'}
          </span>
        </Link>

        <Link
          to="/stock"
          className="flex flex-col gap-0.5 rounded-[20px] bg-white px-5 py-4 shadow-[0_1px_2px_rgba(30,20,90,0.05),0_8px_24px_rgba(30,20,90,0.045)] transition-colors hover:bg-surface"
        >
          <span className="font-semibold text-muted">Stock value</span>
          <span className="text-[26px] leading-[1.25] font-extrabold tracking-[-0.03em] text-ink">
            ₹0
          </span>
          <span className="text-[13px] font-semibold text-muted">{totalPhonesCount} phones</span>
        </Link>
      </div>

      {/* Main split section */}
      <div className="flex flex-wrap items-start gap-4.5">
        {/* Left main column */}
        <div className="flex min-w-0 flex-[999_1_600px] flex-col gap-4">
          {/* Stores table */}
          <section className="overflow-hidden rounded-[20px] bg-white shadow-[0_1px_2px_rgba(30,20,90,0.05),0_8px_24px_rgba(30,20,90,0.045)]">
            <div className="flex items-center justify-between gap-3 px-5 pt-4.5 pb-3">
              <h2 className="text-base leading-[1.35] font-bold tracking-[-0.015em] text-ink">
                Stores
              </h2>
              <Link
                to="/stores"
                className="font-semibold whitespace-nowrap text-primary hover:underline"
              >
                Manage
              </Link>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[620px] border-separate border-spacing-0 text-sm">
                <thead>
                  <tr>
                    <th
                      scope="col"
                      className="w-[30%] bg-surface py-2.5 pr-3 pl-5 text-left text-[13px] font-semibold whitespace-nowrap text-muted"
                    >
                      Store
                    </th>
                    <th
                      scope="col"
                      className="w-[10%] bg-surface px-3 py-2.5 text-right text-[13px] font-semibold whitespace-nowrap text-muted"
                    >
                      Bills
                    </th>
                    <th
                      scope="col"
                      className="w-[18%] bg-surface px-3 py-2.5 text-right text-[13px] font-semibold whitespace-nowrap text-muted"
                    >
                      {salesMetricLabel}
                    </th>
                    <th
                      scope="col"
                      className="w-[14%] bg-surface px-3 py-2.5 text-right text-[13px] font-semibold whitespace-nowrap text-muted"
                    >
                      vs last week
                    </th>
                    <th
                      scope="col"
                      className="w-[14%] bg-surface px-3 py-2.5 text-right text-[13px] font-semibold whitespace-nowrap text-muted"
                    >
                      Old phones
                    </th>
                    <th
                      scope="col"
                      className="w-[14%] bg-surface py-2.5 pr-5 pl-3 text-right text-[13px] font-semibold whitespace-nowrap text-muted"
                    >
                      Waiting
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {storeMetrics.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="border-t border-[#F0EFF5] px-5 py-8 text-center text-sm text-muted"
                      >
                        No stores added yet.
                      </td>
                    </tr>
                  ) : (
                    storeMetrics.map((row) => (
                      <tr key={row.storeId} className="hover:bg-surface">
                        <th
                          scope="row"
                          className="border-t border-[#F0EFF5] py-2.75 pr-3 pl-5 text-left font-medium"
                        >
                          <span className="flex min-w-0 items-center gap-3">
                            <span className="inline-flex size-9.5 shrink-0 items-center justify-center rounded-full bg-[color-mix(in_srgb,#5B4BFF_10%,white)] text-primary">
                              <Store size={18} aria-hidden="true" />
                            </span>
                            <span className="min-w-0 flex-1">
                              <Link
                                to="/stores"
                                className="block truncate font-semibold text-ink hover:text-primary"
                              >
                                {row.name}
                              </Link>
                              <span className="block truncate text-[13px] font-medium text-muted">
                                {row.subtitle}
                              </span>
                            </span>
                          </span>
                        </th>
                        <td className="border-t border-[#F0EFF5] px-3 py-2.75 text-right font-medium text-ink">
                          {row.bills}
                        </td>
                        <td className="border-t border-[#F0EFF5] px-3 py-2.75 text-right font-bold whitespace-nowrap text-ink tabular-nums">
                          {formatINR(row.sales)}
                        </td>
                        <td className="border-t border-[#F0EFF5] px-3 py-2.75 text-right font-semibold text-muted">
                          —
                        </td>
                        <td className="border-t border-[#F0EFF5] px-3 py-2.75 text-right font-medium text-ink">
                          {row.oldPhones}
                        </td>
                        <td className="border-t border-[#F0EFF5] py-2.75 pr-5 pl-3 text-right">
                          <span className="inline-flex h-6 items-center rounded-xl bg-[color-mix(in_srgb,#5B4BFF_10%,white)] px-2.5 text-[12.5px] font-bold text-primary">
                            {row.waiting}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
                <tfoot>
                  <tr>
                    <td className="border-t border-[#F0EFF5] bg-surface py-2.75 pr-3 pl-5 text-left font-bold text-ink">
                      All stores
                    </td>
                    <td className="border-t border-[#F0EFF5] bg-surface px-3 py-2.75 text-right font-bold text-ink">
                      {totals.bills}
                    </td>
                    <td className="border-t border-[#F0EFF5] bg-surface px-3 py-2.75 text-right font-bold whitespace-nowrap text-ink tabular-nums">
                      {formatINR(totals.sales)}
                    </td>
                    <td className="border-t border-[#F0EFF5] bg-surface px-3 py-2.75 text-right font-bold text-muted">
                      —
                    </td>
                    <td className="border-t border-[#F0EFF5] bg-surface px-3 py-2.75 text-right font-bold text-ink">
                      {totals.oldPhones}
                    </td>
                    <td className="border-t border-[#F0EFF5] bg-surface py-2.75 pr-5 pl-3 text-right font-bold text-ink">
                      {totals.waiting}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </section>

          {/* Sales by store · last 7 days */}
          <section className="rounded-[20px] bg-white px-5 py-4.5 shadow-[0_1px_2px_rgba(30,20,90,0.05),0_8px_24px_rgba(30,20,90,0.045)]">
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 className="text-base leading-[1.35] font-bold tracking-[-0.015em] text-ink">
                Sales by store · last 7 days
              </h2>
              <Link
                to="/reports"
                className="font-semibold whitespace-nowrap text-primary hover:underline"
              >
                Full report
              </Link>
            </div>

            {stores.length > 0 && (
              <div className="mb-2.5 flex flex-wrap gap-4 text-[13px] font-medium text-body">
                {stores.slice(0, 4).map((store, index) => (
                  <span key={store.id} className="flex items-center gap-1.75">
                    <i
                      className="block size-2.5 rounded-[3px]"
                      style={{ backgroundColor: SERIES_COLORS[index % SERIES_COLORS.length] }}
                    />
                    {store.name}
                  </span>
                ))}
              </div>
            )}

            <div className="relative">
              <svg
                viewBox="0 0 720 220"
                width="100%"
                role="img"
                aria-label="Sales by store line chart"
                className="block overflow-visible"
              >
                {[
                  { y: 192, label: '0' },
                  { y: 147, label: '₹1 L' },
                  { y: 102, label: '₹2 L' },
                  { y: 57, label: '₹3 L' },
                  { y: 12, label: '₹4 L' },
                ].map((tick) => (
                  <g key={tick.label}>
                    <line
                      x1="44"
                      x2="680"
                      y1={tick.y}
                      y2={tick.y}
                      stroke="#ECEAF4"
                      strokeWidth="1"
                    />
                    <text x="34" y={tick.y + 4} textAnchor="end" fontSize="11.5" fill="#6B6880">
                      {tick.label}
                    </text>
                  </g>
                ))}
                {sevenDays.map((day, index) => {
                  const x = 44 + (index * (680 - 44)) / (sevenDays.length - 1)
                  return (
                    <text
                      key={day.key}
                      x={x}
                      y="214"
                      textAnchor="middle"
                      fontSize="11.5"
                      fill="#6B6880"
                    >
                      {day.label}
                    </text>
                  )
                })}
              </svg>
              <p className="pointer-events-none absolute inset-x-0 top-[42%] text-center text-sm text-muted">
                No daily per-store sales trend data yet.
              </p>
            </div>
          </section>
        </div>

        {/* Right side column */}
        <aside className="flex max-w-full min-w-0 flex-[1_1_360px] flex-col gap-4">
          {/* Waiting approval */}
          <section className="overflow-hidden rounded-[20px] bg-white shadow-[0_1px_2px_rgba(30,20,90,0.05),0_8px_24px_rgba(30,20,90,0.045)]">
            <div className="flex items-center justify-between gap-3 px-5 pt-4.5 pb-3">
              <h2 className="text-base leading-[1.35] font-bold tracking-[-0.015em] text-ink">
                Waiting approval
              </h2>
              <span className="inline-flex h-6 items-center rounded-xl bg-[color-mix(in_srgb,#5B4BFF_10%,white)] px-2.5 text-[12.5px] font-bold text-primary">
                {pendingDiscountsCount}
              </span>
            </div>

            <div className="flex flex-col">
              <Link
                to="/discounts"
                className="flex min-h-[58px] items-center gap-3 px-5 py-2.75 transition-colors hover:bg-surface"
              >
                <span className="inline-flex size-9.5 shrink-0 items-center justify-center rounded-full bg-[color-mix(in_srgb,#5B4BFF_10%,white)] text-primary">
                  <Tag size={18} aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold text-ink">
                    {pendingDiscountsCount} {pendingDiscountsCount === 1 ? 'discount' : 'discounts'}
                  </span>
                  <span className="block truncate text-[13px] font-medium text-muted">
                    {oldestDiscountText}
                  </span>
                </span>
                {isDiscountLate && (
                  <span className="inline-flex h-6 items-center rounded-xl bg-danger-soft px-2.5 text-[12.5px] font-bold text-danger">
                    Late
                  </span>
                )}
                <ChevronRight size={15} className="shrink-0 text-[#A9A6B8]" aria-hidden="true" />
              </Link>

              <Link
                to="/old-phones"
                className="flex min-h-[58px] items-center gap-3 border-t border-[#F0EFF5] px-5 py-2.75 transition-colors hover:bg-surface"
              >
                <span className="inline-flex size-9.5 shrink-0 items-center justify-center rounded-full bg-[#FFF1DE] text-[#964C00]">
                  <ArrowLeftRight size={18} aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold text-ink">0 old phone prices</span>
                  <span className="block truncate text-[13px] font-medium text-muted">
                    None waiting
                  </span>
                </span>
                <ChevronRight size={15} className="shrink-0 text-[#A9A6B8]" aria-hidden="true" />
              </Link>
            </div>
          </section>

          {/* Keep an eye on */}
          <section className="overflow-hidden rounded-[20px] bg-white shadow-[0_1px_2px_rgba(30,20,90,0.05),0_8px_24px_rgba(30,20,90,0.045)]">
            <div className="flex items-center justify-between gap-3 px-5 pt-4.5 pb-3">
              <h2 className="text-base leading-[1.35] font-bold tracking-[-0.015em] text-ink">
                Keep an eye on
              </h2>
            </div>

            <div className="flex flex-col">
              <Link
                to="/tasks"
                className="flex min-h-[58px] items-center gap-3 px-5 py-2.75 transition-colors hover:bg-surface"
              >
                <span className="inline-flex size-9.5 shrink-0 items-center justify-center rounded-full bg-[#F1F0F7] text-ink">
                  <ListChecks size={18} aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold text-ink">Tasks</span>
                  <span className="block truncate text-[13px] font-medium text-muted">
                    {openTasksCount} open · {lateTasksCount} urgent
                  </span>
                </span>
                <ChevronRight size={15} className="shrink-0 text-[#A9A6B8]" aria-hidden="true" />
              </Link>

              <Link
                to="/leads"
                className="flex min-h-[58px] items-center gap-3 border-t border-[#F0EFF5] px-5 py-2.75 transition-colors hover:bg-surface"
              >
                <span className="inline-flex size-9.5 shrink-0 items-center justify-center rounded-full bg-danger-soft text-danger">
                  <Flame size={18} aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold text-ink">Leads</span>
                  <span className="block truncate text-[13px] font-medium text-muted">
                    {staleLeadsCount} needing follow-up
                  </span>
                </span>
                <ChevronRight size={15} className="shrink-0 text-[#A9A6B8]" aria-hidden="true" />
              </Link>

              <Link
                to="/stock"
                className="flex min-h-[58px] items-center gap-3 border-t border-[#F0EFF5] px-5 py-2.75 transition-colors hover:bg-surface"
              >
                <span className="inline-flex size-9.5 shrink-0 items-center justify-center rounded-full bg-[#FFF1DE] text-[#964C00]">
                  <AlertTriangle size={18} aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold text-ink">Low stock</span>
                  <span className="block truncate text-[13px] font-medium text-muted">
                    0 items across stores
                  </span>
                </span>
                <ChevronRight size={15} className="shrink-0 text-[#A9A6B8]" aria-hidden="true" />
              </Link>
            </div>
          </section>
        </aside>
      </div>
    </div>
  )
}
