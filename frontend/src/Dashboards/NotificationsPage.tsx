import {
  ArrowLeftRight,
  Bell,
  Plus,
  ReceiptText,
  Search,
  Tag,
  UserPlus,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useOutletContext } from 'react-router'

import type { DashboardOutletContext } from '@/layouts/DashboardLayout'
import { ApiError, api } from '@/lib/api'

interface StoredUser {
  id?: string | number
  role?: string
  storeId?: number | string | null
}

interface NotificationItem {
  id: number
  title: string
  message: string
  type: string
  entity?: string | null
  entityId?: number | null
  read: boolean
  createdAt: string
}

interface NotificationsResponse {
  items: NotificationItem[]
  total: number
  page: number
  totalPages: number
}

interface UnreadCountResponse {
  unreadCount: number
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

function formatDate(date: Date): string {
  return date.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  })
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

function isToday(isoDate: string): boolean {
  const d = new Date(isoDate)
  const now = new Date()
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  )
}

function isYesterday(isoDate: string): boolean {
  const d = new Date(isoDate)
  const yesterday = new Date()
  yesterday.setDate(yesterday.getDate() - 1)
  return (
    d.getFullYear() === yesterday.getFullYear() &&
    d.getMonth() === yesterday.getMonth() &&
    d.getDate() === yesterday.getDate()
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

function NotificationRow({
  item,
  onMarkRead,
}: {
  item: NotificationItem
  onMarkRead: (id: number) => void
}) {
  return (
    <div
      className={`flex min-h-14.5 items-start gap-3 px-5 py-2.75 transition-colors hover:bg-surface ${
        item.read ? '' : 'bg-[color-mix(in_srgb,#5B4BFF_4%,white)]'
      }`}
    >
      <span
        className={`mt-0.5 inline-flex size-9.5 shrink-0 items-center justify-center rounded-full ${
          item.read
            ? 'bg-[#F1F0F7] text-[#6B6880]'
            : 'bg-[color-mix(in_srgb,#5B4BFF_10%,white)] text-primary'
        }`}
      >
        <Bell size={18} aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold text-ink">{item.title}</span>
        <span className="block truncate text-[13px] font-medium text-muted">
          {item.message}
        </span>
      </span>
      <span className="shrink-0 text-[12.5px] font-bold text-muted">
        {formatRelativeAge(item.createdAt)}
      </span>
      {!item.read && (
        <button
          type="button"
          onClick={() => onMarkRead(item.id)}
          className="shrink-0 rounded-full bg-primary px-2.5 py-1 text-[11px] font-bold text-white hover:bg-primary/90"
          aria-label={`Mark ${item.title} as read`}
        >
          Read
        </button>
      )}
    </div>
  )
}

export function NotificationsPage() {
  const outlet = useOutletContext<DashboardOutletContext | undefined>()
  const setShellMeta = outlet?.setShellMeta

  const token = readAccessToken()
  const user = useMemo(() => readStoredUser(), [])
  const [notifications, setNotifications] = useState<NotificationItem[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [followUps, setFollowUps] = useState<FollowUp[]>([])
  const [discountRequests, setDiscountRequests] = useState<DiscountRequestItem[]>([])
  const [loading, setLoading] = useState(() => Boolean(token))
  const [statusMessage, setStatusMessage] = useState<string | null>(null)
  const [tab, setTab] = useState<'all' | 'unread'>('all')
  const [markingAll, setMarkingAll] = useState(false)

  useEffect(() => {
    if (!token) {
      setLoading(false)
      return
    }

    let cancelled = false
    const scope = buildScopeParams(user)

    const discountParams = new URLSearchParams({
      limit: '5',
      status: 'PENDING,MODIFIED',
    })
    scope?.forEach((value, key) => discountParams.set(key, value))

    const discountRequest = scope
      ? api<DiscountRequestsResponse>(`/discountRequests?${discountParams.toString()}`, { token })
      : Promise.resolve<DiscountRequestsResponse>({ discountRequests: [], total: 0 })

    Promise.allSettled([
      api<NotificationsResponse>('/notifications?limit=20', { token }),
      api<UnreadCountResponse>('/notifications/unread-count', { token }),
      api<FollowUpsResponse>('/followUps/today', { token }),
      discountRequest,
    ]).then((results) => {
      if (cancelled) return

      const messages: string[] = []

      const notifResult = results[0]
      if (notifResult.status === 'fulfilled') {
        setNotifications(notifResult.value.items ?? [])
      } else {
        messages.push(messageFor(notifResult.reason, "Couldn't load notifications."))
      }

      const unreadResult = results[1]
      if (unreadResult.status === 'fulfilled') {
        setUnreadCount(unreadResult.value.unreadCount ?? 0)
      } else {
        messages.push(messageFor(unreadResult.reason, "Couldn't load unread count."))
      }

      const followUpsResult = results[2]
      if (followUpsResult.status === 'fulfilled') {
        setFollowUps(followUpsResult.value.followUps ?? [])
      } else {
        messages.push(messageFor(followUpsResult.reason, "Couldn't load today's follow-ups."))
      }

      const discountsResult = results[3]
      if (discountsResult.status === 'fulfilled') {
        setDiscountRequests(discountsResult.value.discountRequests ?? [])
      } else {
        messages.push(messageFor(discountsResult.reason, "Couldn't load discount requests."))
      }

      if (messages.length > 0) {
        setStatusMessage(messages[0] ?? null)
      }
      setLoading(false)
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

  const todayLabel = useMemo(() => formatDate(new Date()), [])

  const greeting =
    user?.role === 'ADMIN' ? 'Owner' : user?.role === 'STORE_MANAGER' ? 'Manager' : 'Staff'
  const storeLabel = user?.storeId != null ? `Store #${user.storeId}` : 'No store assigned'

  const handleMarkRead = useCallback(
    async (id: number) => {
      if (!token) return
      try {
        await api<{ id: number }>(`/notifications/${id}/read`, {
          method: 'PATCH',
          token,
        })
        setNotifications((prev) =>
          prev.map((n) => (n.id === id ? { ...n, read: true } : n)),
        )
        setUnreadCount((prev) => Math.max(0, prev - 1))
      } catch {
        // ignore
      }
    },
    [token],
  )

  const handleMarkAllRead = useCallback(async () => {
    if (!token) return
    setMarkingAll(true)
    try {
      await api<null>('/notifications/read-all', { method: 'PATCH', token })
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
      setUnreadCount(0)
    } catch {
      // ignore
    } finally {
      setMarkingAll(false)
    }
  }, [token])

  useEffect(() => {
    setShellMeta?.({
      badges: {
        oldPhones: 0,
        discounts: pendingDiscounts.length,
        followUps: followUps.length,
        actionCenter: 0,
        notifications: unreadCount,
      },
    })
  }, [setShellMeta, pendingDiscounts.length, followUps.length, unreadCount])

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

  const filteredNotifications =
    tab === 'unread' ? notifications.filter((n) => !n.read) : notifications

  const todayNotifications = filteredNotifications.filter((n) => isToday(n.createdAt))
  const yesterdayNotifications = filteredNotifications.filter((n) => isYesterday(n.createdAt))
  const olderNotifications = filteredNotifications.filter(
    (n) => !isToday(n.createdAt) && !isYesterday(n.createdAt),
  )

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
            <Search size={17} aria-hidden="true" />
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

      {/* Quick actions */}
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
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[
            { label: 'New bill', description: 'Sell a phone or accessory', to: '/sales/new', icon: ReceiptText, tone: 'primary' as const },
            { label: 'Buy old phone', description: 'Take a phone from customer', to: '/old-phones/add', icon: ArrowLeftRight, tone: 'warning' as const },
            { label: 'Ask discount', description: 'Send to manager', to: '/discounts', icon: Tag, tone: 'neutral' as const },
            { label: 'Add lead', description: 'Customer may buy later', to: '/leads/add', icon: UserPlus, tone: 'success' as const },
          ].map((action) => (
            <Link
              key={action.to}
              to={action.to}
              className="flex min-h-24 items-center gap-3.5 rounded-[20px] border border-line bg-surface p-4 transition-colors hover:bg-white hover:shadow-[0_1px_2px_rgba(30,20,90,0.05),0_8px_24px_rgba(30,20,90,0.045)]"
            >
              <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-[color-mix(in_srgb,#5B4BFF_10%,white)] text-primary">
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
      </section>

      {/* Notifications */}
      <section className="overflow-hidden rounded-[20px] bg-white shadow-[0_1px_2px_rgba(30,20,90,0.05),0_8px_24px_rgba(30,20,90,0.045)]">
        <div className="flex items-center justify-between gap-3 px-5 pt-4.5 pb-3">
          <div className="flex items-center gap-2">
            <h2 className="text-base leading-[1.35] font-bold tracking-[-0.015em] text-ink">
              Notifications
            </h2>
            {unreadCount > 0 && (
              <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-[10px] bg-[#C62828] px-1.5 text-[11px] font-bold text-white">
                {unreadCount}
              </span>
            )}
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleMarkAllRead}
              disabled={markingAll || unreadCount === 0}
              className="font-semibold whitespace-nowrap text-primary hover:underline disabled:opacity-50"
            >
              {markingAll ? 'Reading…' : 'Read all'}
            </button>
            <Link
              to="/notification-settings"
              className="font-semibold whitespace-nowrap text-primary hover:underline"
            >
              Settings
            </Link>
          </div>
        </div>

        <div className="flex gap-1 px-5 pb-3">
          <button
            type="button"
            onClick={() => setTab('all')}
            className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm font-semibold transition-colors ${
              tab === 'all'
                ? 'border-primary bg-[color-mix(in_srgb,#5B4BFF_10%,white)] text-primary'
                : 'border-transparent bg-[#F1F0F7] text-[#6B6880] hover:bg-[#E9E7F2]'
            }`}
          >
            All
            <span className="ml-1 min-w-[18px] h-4.5 shrink-0 rounded-[9px] bg-[#F1F0F7] px-1.5 text-[10px] font-bold text-muted">
              {notifications.length}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setTab('unread')}
            className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm font-semibold transition-colors ${
              tab === 'unread'
                ? 'border-primary bg-[color-mix(in_srgb,#5B4BFF_10%,white)] text-primary'
                : 'border-transparent bg-[#F1F0F7] text-[#6B6880] hover:bg-[#E9E7F2]'
            }`}
          >
            Unread
            <span className="ml-1 min-w-[18px] h-4.5 shrink-0 rounded-[9px] bg-[#F1F0F7] px-1.5 text-[10px] font-bold text-muted">
              {unreadCount}
            </span>
          </button>
        </div>

        {loading ? (
          <LoadingRows />
        ) : filteredNotifications.length === 0 ? (
          <p className="border-t border-[#F0EFF5] px-5 py-8 text-center text-sm text-muted">
            {tab === 'unread' ? 'No unread notifications.' : 'No notifications yet.'}
          </p>
        ) : (
          <>
            {todayNotifications.length > 0 && (
              <>
                <div className="px-5 pt-3 pb-1 text-xs font-semibold tracking-wide text-muted uppercase">
                  Today
                </div>
                <div className="flex flex-col">
                  {todayNotifications.map((item, index) => (
                    <div
                      key={item.id}
                      className={index > 0 ? 'border-t border-[#F0EFF5]' : ''}
                    >
                      <NotificationRow item={item} onMarkRead={handleMarkRead} />
                    </div>
                  ))}
                </div>
              </>
            )}
            {yesterdayNotifications.length > 0 && (
              <>
                <div className="px-5 pt-3 pb-1 text-xs font-semibold tracking-wide text-muted uppercase">
                  Yesterday
                </div>
                <div className="flex flex-col">
                  {yesterdayNotifications.map((item, index) => (
                    <div
                      key={item.id}
                      className={index > 0 ? 'border-t border-[#F0EFF5]' : ''}
                    >
                      <NotificationRow item={item} onMarkRead={handleMarkRead} />
                    </div>
                  ))}
                </div>
              </>
            )}
            {olderNotifications.length > 0 && (
              <>
                <div className="px-5 pt-3 pb-1 text-xs font-semibold tracking-wide text-muted uppercase">
                  Earlier
                </div>
                <div className="flex flex-col">
                  {olderNotifications.map((item, index) => (
                    <div
                      key={item.id}
                      className={index > 0 ? 'border-t border-[#F0EFF5]' : ''}
                    >
                      <NotificationRow item={item} onMarkRead={handleMarkRead} />
                    </div>
                  ))}
                </div>
              </>
            )}
          </>
        )}
      </section>
    </div>
  )
}