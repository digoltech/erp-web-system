import {
  ArrowLeftRight,
  ChevronRight,
  Copy,
  Package,
  Plus,
  ReceiptText,
  Search,
  User,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useOutletContext } from 'react-router'

import type { DashboardOutletContext } from '@/layouts/DashboardLayout'
import { ApiError, api } from '@/lib/api'

interface StoredUser {
  id?: string | number
  role?: string
  storeId?: number | string | null
}

interface SearchItem {
  id: string | number
  kind: 'customer' | 'sale' | 'new-phone' | 'old-phone'
  title: string
  subtitle: string
  meta: string
  to: string
  icon: LucideIcon
  tone: 'primary' | 'warning' | 'success' | 'neutral'
  thumbnail?: string
  initials?: string
}

interface ListResult {
  items: unknown[]
  total: number
}

interface SearchResults {
  customers: ListResult
  sales: ListResult
  newPhones: ListResult
  oldPhones: ListResult
}

const TONE_CLASSES: Record<SearchItem['tone'], string> = {
  primary: 'bg-[color-mix(in_srgb,#5B4BFF_10%,white)] text-primary',
  warning: 'bg-[#FFF1DE] text-[#964C00]',
  success: 'bg-success-soft text-success',
  neutral: 'bg-[#F1F0F7] text-ink',
}

const TABS: { key: SearchItem['kind'] | 'all'; label: string; icon: LucideIcon }[] = [
  { key: 'all', label: 'All', icon: Search },
  { key: 'new-phone', label: 'New phones', icon: Package },
  { key: 'customer', label: 'Customers', icon: Users },
  { key: 'sale', label: 'Bills', icon: ReceiptText },
  { key: 'old-phone', label: 'Old phones', icon: ArrowLeftRight },
]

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

function buildStoreParams(user: StoredUser | null): URLSearchParams {
  const params = new URLSearchParams()
  if (user?.role === 'EMPLOYEE' && user.id != null) {
    params.set('employeeId', String(user.id))
  } else if (user?.storeId != null) {
    params.set('storeId', String(user.storeId))
  }
  return params
}

function normalizeList(response: unknown): ListResult {
  const r = response as Record<string, unknown> | null
  if (!r || typeof r !== 'object') return { items: [], total: 0 }
  if (Array.isArray(r)) return { items: r, total: r.length }
  const items =
    Array.isArray(r.data) ? r.data :
    Array.isArray(r.newPhones) ? r.newPhones :
    Array.isArray(r.oldPhones) ? r.oldPhones :
    Array.isArray(r.sales) ? r.sales :
    Array.isArray(r.customers) ? r.customers :
    []
  const total = Number(
    (r.pagination as { total?: number } | undefined)?.total ??
      (r as { total?: number }).total ??
      items.length,
  )
  return { items, total }
}

function searchEndpoint(kind: SearchItem['kind'], query: string, storeParams: URLSearchParams): string {
  const base = {
    customer: '/customers',
    sale: '/sales',
    'new-phone': '/newPhones',
    'old-phone': '/oldPhones',
  }[kind]
  const params = new URLSearchParams({ search: query, limit: '8' })
  storeParams.forEach((value, key) => params.set(key, value))
  return `${base}?${params.toString()}`
}

function ResultItem({ item }: { item: SearchItem }) {
  return (
    <Link
      to={item.to}
      className="flex min-h-13 items-center gap-3 px-4 py-3 transition-colors hover:bg-surface"
    >
      {item.thumbnail ? (
        <img
          src={item.thumbnail}
          alt=""
          className="size-9 shrink-0 rounded-full object-cover"
          aria-hidden="true"
        />
      ) : (
        <span
          className={`inline-flex size-9 shrink-0 place-items-center rounded-full ${TONE_CLASSES[item.tone]}`}
        >
          {item.initials ?? getInitials(item.title)}
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold text-ink">{item.title}</span>
        <span className="block truncate text-[13px] font-medium text-muted">
          {item.subtitle}
        </span>
      </span>
      <span className="shrink-0 text-[12.5px] font-bold text-muted">{item.meta}</span>
      <ChevronRight
        size={15}
        className="shrink-0 text-[#A9A6B8]"
        aria-hidden="true"
      />
    </Link>
  )
}

function LoadingRows() {
  return (
    <div className="flex flex-col" aria-hidden="true">
      {[0, 1, 2].map((index) => (
        <div
          key={index}
          className="flex min-h-13 items-center gap-3 border-t border-[#F0EFF5] px-4 py-3 first:border-t-0"
        >
          <span className="size-9 animate-pulse rounded-full bg-[#F1F0F7]" />
          <span className="flex min-w-0 flex-1 flex-col gap-2">
            <span className="h-3 w-2/5 animate-pulse rounded-md bg-[#F1F0F7]" />
            <span className="h-2.5 w-3/5 animate-pulse rounded-md bg-[#F1F0F7]" />
          </span>
        </div>
      ))}
    </div>
  )
}

function SectionHeader({ label, count, to }: { label: string; count: number; to: string }) {
  return (
    <div className="flex items-baseline justify-between gap-2 px-1 pb-2.5">
      <div>
        <h2 className="text-base leading-[1.35] font-bold tracking-[-0.015em] text-ink">
          {label}
        </h2>
        <span className="ml-1.5 text-[12px] font-medium text-muted">
          ({count})
        </span>
      </div>
      {count > 0 && (
        <Link
          to={to}
          className="font-semibold whitespace-nowrap text-primary hover:underline"
        >
          View all
        </Link>
      )}
    </div>
  )
}

function customerItem(item: unknown): SearchItem {
  const c = item as { id?: number | string; name?: string; phoneNumber?: string }
  const id = c.id ?? 0
  return {
    id: `customer-${id}`,
    kind: 'customer',
    title: c.name ?? 'Customer',
    subtitle: c.phoneNumber ?? 'No phone',
    meta: 'Customer',
    to: `/customers/${id}`,
    icon: User,
    tone: 'neutral',
    initials: c.name ? getInitials(c.name) : undefined,
  }
}

function saleItem(item: unknown): SearchItem {
  const s = item as {
    id?: number | string
    customer?: { name?: string; phoneNumber?: string }
    totalPrice?: number | string
    createdAt?: string
  }
  const id = s.id ?? 0
  return {
    id: `sale-${id}`,
    kind: 'sale',
    title: `#${id}`,
    subtitle: `${s.customer?.name ?? 'Customer'} · ${formatINR(Number(s.totalPrice || 0))}`,
    meta: s.createdAt ? formatTime(s.createdAt) : 'Sale',
    to: `/sales/${id}`,
    icon: ReceiptText,
    tone: 'primary',
    initials: s.customer?.name ? getInitials(s.customer.name) : undefined,
  }
}

function newPhoneItem(item: unknown): SearchItem {
  const p = item as {
    id?: number | string
    brand?: string
    model?: string
    basePrice?: number | string
    basePhoto?: string | null
    createdAt?: string
  }
  const id = p.id ?? 0
  return {
    id: `new-phone-${id}`,
    kind: 'new-phone',
    title: `${p.brand ?? ''} ${p.model ?? ''}`.trim() || 'New phone',
    subtitle: formatINR(Number(p.basePrice || 0)),
    meta: p.createdAt ? formatRelativeAge(p.createdAt) : 'In stock',
    to: `/new-phones/${id}`,
    icon: Package,
    tone: 'success',
    thumbnail: p.basePhoto || undefined,
    initials: `${p.brand ?? ''}${p.model ?? ''}` ? getInitials(`${p.brand} ${p.model}`) : undefined,
  }
}

function oldPhoneItem(item: unknown): SearchItem {
  const p = item as {
    id?: number | string
    brand?: string
    model?: string
    finalPurchasePrice?: number | string
    photos?: string[] | null
    createdAt?: string
  }
  const id = p.id ?? 0
  const photos = Array.isArray(p.photos) ? p.photos : []
  return {
    id: `old-phone-${id}`,
    kind: 'old-phone',
    title: `${p.brand ?? ''} ${p.model ?? ''}`.trim() || 'Old phone',
    subtitle: formatINR(Number(p.finalPurchasePrice || 0)),
    meta: p.createdAt ? formatRelativeAge(p.createdAt) : 'In stock',
    to: `/old-phones/${id}`,
    icon: ArrowLeftRight,
    tone: 'warning',
    thumbnail: photos[0] || undefined,
    initials: `${p.brand ?? ''}${p.model ?? ''}` ? getInitials(`${p.brand} ${p.model}`) : undefined,
  }
}

export function SearchEverythingPage() {
  const outlet = useOutletContext<DashboardOutletContext | undefined>()
  const setShellMeta = outlet?.setShellMeta

  const token = readAccessToken()
  const user = useMemo(() => readStoredUser(), [])
  const storeParams = useMemo(() => buildStoreParams(user), [user])
  const [query, setQuery] = useState('')
  const [tab, setTab] = useState<SearchItem['kind'] | 'all'>('all')
  const [results, setResults] = useState<SearchResults | null>(null)
  const [loading, setLoading] = useState(() => Boolean(token))
  const [statusMessage, setStatusMessage] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const search = useCallback(async () => {
    if (!token) {
      setLoading(false)
      return
    }
    const trimmed = query.trim()
    if (!trimmed) {
      setResults(null)
      setLoading(false)
      return
    }
    setLoading(true)
    setStatusMessage(null)

    const kinds: SearchItem['kind'][] = ['customer', 'sale', 'new-phone', 'old-phone']
    const settled = await Promise.allSettled(
      kinds.map((kind) =>
        api<unknown>(searchEndpoint(kind, trimmed, storeParams), { token })
      )
    )

    const next: SearchResults = {
      customers: { items: [], total: 0 },
      sales: { items: [], total: 0 },
      newPhones: { items: [], total: 0 },
      oldPhones: { items: [], total: 0 },
    }
    const messages: string[] = []

    const kindToKey: Record<SearchItem['kind'], keyof SearchResults> = {
      customer: 'customers',
      sale: 'sales',
      'new-phone': 'newPhones',
      'old-phone': 'oldPhones',
    }

    kinds.forEach((kind, index) => {
      const result = settled[index]
      const key = kindToKey[kind]
      if (result.status === 'fulfilled') {
        next[key] = normalizeList(result.value)
      } else {
        messages.push(messageFor(result.reason, `Couldn't load ${kind}s.`))
      }
    })

    setResults(next)
    if (messages.length > 0) {
      setStatusMessage(messages[0] ?? null)
    }
    setLoading(false)
  }, [token, query, storeParams])

  useEffect(() => {
    const id = setTimeout(search, 250)
    return () => clearTimeout(id)
  }, [search])

  useEffect(() => {
    setShellMeta?.({
      badges: {
        oldPhones: 0,
        discounts: 0,
        followUps: 0,
        actionCenter: 0,
        notifications: 0,
      },
    })
  }, [setShellMeta])

  const totalCount = useMemo(() => {
    if (!results) return 0
    if (tab === 'all') {
      return (
        results.customers.total +
        results.sales.total +
        results.newPhones.total +
        results.oldPhones.total
      )
    }
    if (tab === 'customer') return results.customers.total
    if (tab === 'sale') return results.sales.total
    if (tab === 'new-phone') return results.newPhones.total
    return results.oldPhones.total
  }, [results, tab])

  const activeResults = useMemo<SearchItem[]>(() => {
    if (!results) return []
    const convert = (list: unknown[], kind: SearchItem['kind']): SearchItem[] => {
      switch (kind) {
        case 'customer': return list.map(customerItem)
        case 'sale': return list.map(saleItem)
        case 'new-phone': return list.map(newPhoneItem)
        case 'old-phone': return list.map(oldPhoneItem)
      }
    }

    if (tab === 'all') {
      return [
        ...convert(results.customers.items, 'customer'),
        ...convert(results.newPhones.items, 'new-phone'),
        ...convert(results.sales.items, 'sale'),
        ...convert(results.oldPhones.items, 'old-phone'),
      ]
    }
    return convert(
      tab === 'customer' ? results.customers.items :
      tab === 'sale' ? results.sales.items :
      tab === 'new-phone' ? results.newPhones.items :
      results.oldPhones.items,
      tab
    )
  }, [results, tab])

  const greeting =
    user?.role === 'ADMIN' ? 'Owner' : user?.role === 'STORE_MANAGER' ? 'Manager' : 'Staff'
  const storeLabel = user?.storeId != null ? `Store #${user.storeId}` : 'No store assigned'
  const todayLabel = useMemo(() => formatDate(new Date()), [])

  const clearQuery = useCallback(() => {
    setQuery('')
    inputRef.current?.focus()
  }, [])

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

        <div className="flex items-end gap-2">
          <button
            type="button"
            onClick={() => {
              setTab('all')
              inputRef.current?.focus()
            }}
            className="inline-flex h-10 items-center gap-2 rounded-[20px] border border-line bg-white px-3 font-semibold text-ink transition-colors hover:bg-[#F8F8FB]"
            aria-label="Filters"
          >
            <Copy size={16} aria-hidden="true" />
            <span className="hidden sm:inline">Filters</span>
          </button>
          <Link
            to="/quick-actions"
            className="inline-flex h-10 items-center justify-center gap-2 rounded-[20px] bg-white px-3.5 font-bold text-ink shadow-[0_1px_2px_rgba(30,20,90,0.05),0_0_0_1px_#E9E7F1] transition-colors hover:bg-[#F8F8FB]"
          >
            <Plus size={16} aria-hidden="true" />
            <span className="hidden sm:inline">New bill</span>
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
        <div className="px-1.5 pb-3.5">
          <div className="relative">
            <Search
              size={17}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 shrink-0 text-[#A9A6B8]"
              aria-hidden="true"
            />
            <input
              ref={inputRef}
              type="search"
              placeholder="Search phone, IMEI or customer…"
              aria-label="Search everything"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Escape') clearQuery()
              }}
              className="w-full h-11 pl-10 pr-9 rounded-[22px] border border-line bg-[#F3F2F8] px-3 text-sm text-ink outline-none placeholder:text-[#77748B] focus:border-primary focus:bg-white transition-colors"
            />
            {query && (
              <button
                type="button"
                onClick={clearQuery}
                className="absolute right-3 top-1/2 -translate-y-1/2 shrink-0 text-[#A9A6B8] hover:text-ink"
                aria-label="Clear search"
              >
                <X size={16} aria-hidden="true" />
              </button>
            )}
            <kbd className="absolute right-9 top-1/2 -translate-y-1/2 shrink-0 rounded-[7px] bg-[#F1F0F7] px-1.75 py-0.5 text-[11px] font-semibold whitespace-nowrap text-muted hidden sm:inline">
              Esc
            </kbd>
          </div>
          <p className="mt-1.5 text-xs font-semibold tracking-wide text-muted uppercase">
            Press {query ? 'Esc' : 'Ctrl K'} to search
          </p>
        </div>

        <div className="flex flex-wrap gap-1 px-1.5 pb-3">
          {TABS.map((tabItem) => {
            const active = tab === tabItem.key
            const count =
              tabItem.key === 'all'
                ? totalCount
                : tabItem.key === 'customer'
                  ? results?.customers.total ?? 0
                  : tabItem.key === 'sale'
                    ? results?.sales.total ?? 0
                    : tabItem.key === 'new-phone'
                      ? results?.newPhones.total ?? 0
                      : results?.oldPhones.total ?? 0
            const Icon = tabItem.icon
            return (
              <button
                key={tabItem.key}
                type="button"
                onClick={() => setTab(tabItem.key)}
                className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm font-semibold transition-colors ${
                  active
                    ? 'border-primary bg-[color-mix(in_srgb,#5B4BFF_10%,white)] text-primary shadow-[0_1px_2px_color-mix(in_srgb,#5B4BFF_30%,transparent)]'
                    : 'border-transparent bg-[#F1F0F7] text-[#6B6880] hover:bg-[#E9E7F2]'
                }`}
              >
                <Icon size={15} aria-hidden="true" />
                <span className="whitespace-nowrap">{tabItem.label}</span>
                {count > 0 && (
                  <span className="ml-1 min-w-[18px] h-4.5 shrink-0 rounded-[9px] bg-[#F1F0F7] px-1.5 text-[10px] font-bold text-muted">
                    {count}
                  </span>
                )}
              </button>
            )
          })}
        </div>

        {loading ? (
          <LoadingRows />
        ) : results === null ? (
          <p className="border-t border-[#F0EFF5] px-4 py-8 text-center text-sm text-muted">
            Type a phone model, IMEI, customer name or bill number to search.
          </p>
        ) : totalCount === 0 ? (
          <p className="border-t border-[#F0EFF5] px-4 py-8 text-center text-sm text-muted">
            No results found for “{query}”.
          </p>
        ) : (
          <>
            <div className="flex items-baseline justify-between gap-3 px-1 pb-2.5">
              <h2 className="text-base leading-[1.35] font-bold tracking-[-0.015em] text-ink">
                Results for “{query}”
              </h2>
              <span className="text-[12px] font-medium text-muted">
                {totalCount} {totalCount === 1 ? 'result' : 'results'}
              </span>
            </div>
            <div className="space-y-3">
              {tab === 'all' && (
                <>
                  {results.customers.items.length > 0 && (
                    <>
                      <SectionHeader
                        label="Customers"
                        count={results.customers.total}
                        to="/customers"
                      />
                      <div className="flex flex-col space-y-1">
                        {results.customers.items.slice(0, 4).map((item, index) => (
                          <ResultItem key={`customer-${index}`} item={customerItem(item)} />
                        ))}
                      </div>
                    </>
                  )}
                  {results.newPhones.items.length > 0 && (
                    <>
                      <SectionHeader
                        label="New phones"
                        count={results.newPhones.total}
                        to="/new-phones"
                      />
                      <div className="flex flex-col space-y-1">
                        {results.newPhones.items.slice(0, 4).map((item, index) => (
                          <ResultItem key={`new-phone-${index}`} item={newPhoneItem(item)} />
                        ))}
                      </div>
                    </>
                  )}
                  {results.sales.items.length > 0 && (
                    <>
                      <SectionHeader
                        label="Bills"
                        count={results.sales.total}
                        to="/sales"
                      />
                      <div className="flex flex-col space-y-1">
                        {results.sales.items.slice(0, 4).map((item, index) => (
                          <ResultItem key={`sale-${index}`} item={saleItem(item)} />
                        ))}
                      </div>
                    </>
                  )}
                  {results.oldPhones.items.length > 0 && (
                    <>
                      <SectionHeader
                        label="Old phones"
                        count={results.oldPhones.total}
                        to="/old-phones"
                      />
                      <div className="flex flex-col space-y-1">
                        {results.oldPhones.items.slice(0, 4).map((item, index) => (
                          <ResultItem key={`old-phone-${index}`} item={oldPhoneItem(item)} />
                        ))}
                      </div>
                    </>
                  )}
                </>
              )}
              {tab !== 'all' && activeResults.length > 0 && (
                <div className="flex flex-col space-y-1">
                  {activeResults.slice(0, 8).map((item, index) => (
                    <ResultItem key={String(item.id) + index} item={item} />
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </section>
    </div>
  )
}