import { AlertTriangle, Download, MoreHorizontal, Plus, Search, Smartphone } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'

import { ApiError, api } from '@/lib/api'

type StockTab = 'new' | 'old' | 'accessories'
type StockViewMode = 'list' | 'photos'

interface PhoneDiscount {
  discountType?: string
  discountCardType?: string | null
  companyDiscount?: number | string | null
  shopDiscount?: number | string | null
}

interface PhoneVariantSummary {
  id: number
  color: string
  price: number | string
  stock: number
  stockThreshold: number
}

interface NewPhoneItem {
  id: number
  brand: string
  model: string
  basePrice: number | string
  basePhoto?: string | null
  totalStock: number
  discount?: PhoneDiscount | null
  variants?: PhoneVariantSummary[]
}

interface NewPhonesListResponse {
  data?: NewPhoneItem[] | { items?: NewPhoneItem[]; total?: number }
  pagination?: { total?: number }
}

interface BrandCountResponse {
  data?: Array<{ brand: string; count: number }> | Record<string, number>
}

interface LowStockResponse {
  data?: Array<{ id?: number }>
}

const PAGE_SIZE = 10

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

function formatINR(value: number | string | null | undefined): string {
  const num = Number(value ?? 0)
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Number.isFinite(num) ? num : 0)
}

function formatOfferLabel(discount?: PhoneDiscount | null): string | null {
  if (!discount) return null
  const shop = Number(discount.shopDiscount ?? 0)
  const company = Number(discount.companyDiscount ?? 0)
  const amount = shop > 0 ? shop : company
  if (!Number.isFinite(amount) || amount <= 0) return null
  if (discount.discountType === 'PERCENTAGE') return `${amount}% off`
  if (discount.discountCardType) return `Card ${formatINR(amount)}`
  return `${formatINR(amount)} off`
}

function getStockBadge(stock: number, threshold: number): { label: string; toneClass: string } {
  if (stock <= 0) return { label: 'Sold out', toneClass: 'bg-danger-soft text-danger' }
  if (stock <= threshold) {
    return {
      label: stock === 1 ? '1 left' : `${stock} left`,
      toneClass: 'bg-[#FFF1DE] text-[#964C00]',
    }
  }
  return { label: `${stock} left`, toneClass: 'bg-success-soft text-success' }
}

function extractPhonesList(res: NewPhonesListResponse | null): {
  items: NewPhoneItem[]
  total: number
} {
  if (!res) return { items: [], total: 0 }
  if (Array.isArray(res.data)) {
    return { items: res.data, total: res.pagination?.total ?? res.data.length }
  }
  const items = res.data?.items ?? []
  const total = res.data?.total ?? res.pagination?.total ?? items.length
  return { items, total }
}

function extractBrandCounts(
  res: BrandCountResponse | null,
): Array<{ brand: string; count: number }> {
  if (!res?.data) return []
  if (Array.isArray(res.data)) return res.data.filter((entry) => entry.brand)
  return Object.entries(res.data).map(([brand, count]) => ({ brand, count: Number(count) || 0 }))
}

export function StockPage() {
  const navigate = useNavigate()

  const [tab, setTab] = useState<StockTab>('new')
  const [viewMode, setViewMode] = useState<StockViewMode>('list')
  const [search, setSearch] = useState('')
  const [selectedBrand, setSelectedBrand] = useState('All')
  const [lowStockOnly, setLowStockOnly] = useState(false)
  const [page, setPage] = useState(1)

  const [phones, setPhones] = useState<NewPhoneItem[]>([])
  const [totalPhones, setTotalPhones] = useState(0)
  const [brands, setBrands] = useState<Array<{ brand: string; count: number }>>([])
  const [lowStockCount, setLowStockCount] = useState(0)
  const [loading, setLoading] = useState(false)
  const [statusMessage, setStatusMessage] = useState<string | null>(null)
  const [exporting, setExporting] = useState(false)

  useEffect(() => {
    const token = readAccessToken()
    if (!token || tab !== 'new') return

    let cancelled = false
    const query = new URLSearchParams({
      page: String(page),
      limit: String(PAGE_SIZE),
    })
    if (search.trim()) query.set('search', search.trim())
    if (selectedBrand !== 'All') query.set('brand', selectedBrand)

    Promise.allSettled([
      api<NewPhonesListResponse>(`/newPhones?${query.toString()}`, { token }),
      api<BrandCountResponse>('/newPhones/brand-count', { token }),
      api<LowStockResponse>('/newPhones/low-stock', { token }),
    ])
      .then(([phonesRes, brandsRes, lowRes]) => {
        if (cancelled) return

        if (phonesRes.status === 'fulfilled') {
          const parsed = extractPhonesList(phonesRes.value)
          setPhones(parsed.items)
          setTotalPhones(parsed.total)
          setStatusMessage(null)
        } else {
          const reason = phonesRes.reason
          setStatusMessage(reason instanceof ApiError ? reason.message : 'Could not load stock.')
        }

        if (brandsRes.status === 'fulfilled') {
          setBrands(extractBrandCounts(brandsRes.value))
        }
        if (lowRes.status === 'fulfilled') {
          setLowStockCount(lowRes.value.data?.length ?? 0)
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [tab, page, search, selectedBrand])

  const displayedPhones = useMemo(() => {
    if (!lowStockOnly) return phones
    return phones.filter((phone) => {
      const variants = phone.variants ?? []
      if (variants.length > 0) {
        return variants.some((v) => v.stock <= (v.stockThreshold ?? 2))
      }
      return phone.totalStock <= 2
    })
  }, [phones, lowStockOnly])

  const totalPages = Math.max(1, Math.ceil(totalPhones / PAGE_SIZE))

  async function handleExport() {
    const token = readAccessToken()
    if (!token || exporting) return
    setExporting(true)
    try {
      await api('/newPhones/export', { method: 'POST', token, body: {} })
      setStatusMessage('Stock export started. Check Exports or Downloads shortly.')
    } catch (err) {
      setStatusMessage(err instanceof ApiError ? err.message : 'Could not export stock.')
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className="flex flex-col gap-4.5">
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="min-w-0">
          <h1 className="text-[26px] leading-tight font-extrabold tracking-[-0.03em] text-ink md:text-[28px]">
            Stock
          </h1>
          <p className="mt-0.75 text-sm text-muted">
            {totalPhones} {totalPhones === 1 ? 'phone model' : 'phone models'}
          </p>
        </div>

        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <button
            type="button"
            onClick={handleExport}
            disabled={exporting}
            className="inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-full bg-white px-4.5 font-bold whitespace-nowrap text-ink shadow-[0_1px_2px_rgba(30,20,90,0.08),0_0_0_1px_#E9E7F1] transition-colors hover:bg-[#F8F8FB] disabled:opacity-60"
          >
            <Download size={16} aria-hidden="true" />
            <span>{exporting ? 'Downloading…' : 'Download'}</span>
          </button>

          <Link
            to="/stock/add"
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-primary px-4.5 font-bold whitespace-nowrap text-white shadow-[0_6px_16px_color-mix(in_srgb,#5B4BFF_30%,transparent)] transition active:scale-97"
          >
            <Plus size={17} strokeWidth={2.4} aria-hidden="true" />
            <span>Add phone</span>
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

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex rounded-full bg-[#E9E7F2] p-0.75">
            {(
              [
                { key: 'new', label: 'New', count: totalPhones },
                { key: 'old', label: 'Old', count: null },
                { key: 'accessories', label: 'Accessories', count: null },
              ] as const
            ).map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  setTab(item.key)
                  setPage(1)
                }}
                className={`inline-flex h-8.5 cursor-pointer items-center gap-1.5 rounded-full px-3.75 text-sm font-semibold whitespace-nowrap transition-shadow ${
                  tab === item.key
                    ? 'bg-white text-ink shadow-[0_1px_3px_rgba(30,20,90,0.14)]'
                    : 'text-body hover:text-ink'
                }`}
              >
                <span>{item.label}</span>
                {item.count !== null && (
                  <span className="text-xs font-bold text-primary">{item.count}</span>
                )}
              </button>
            ))}
          </div>

          <div className="flex h-10 min-w-60 items-center gap-2 rounded-full bg-white px-3.75 shadow-[0_1px_2px_rgba(30,20,90,0.05),0_0_0_1px_#ECEAF4]">
            <Search size={16} className="shrink-0 text-muted" aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value)
                setPage(1)
              }}
              placeholder="Search model or scan IMEI"
              aria-label="Search model or scan IMEI"
              className="w-full min-w-0 bg-transparent text-sm text-ink outline-none placeholder:text-[#77748B]"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-pressed={lowStockOnly}
            onClick={() => setLowStockOnly((prev) => !prev)}
            className={`inline-flex h-10 cursor-pointer items-center gap-1.75 rounded-full px-3.75 text-sm font-semibold whitespace-nowrap transition-colors ${
              lowStockOnly
                ? 'bg-[#FFF1DE] text-[#964C00] shadow-[0_0_0_1px_#F3D2A2]'
                : 'bg-white text-ink shadow-[0_1px_2px_rgba(30,20,90,0.05),0_0_0_1px_#ECEAF4] hover:bg-[#F8F8FB]'
            }`}
          >
            <AlertTriangle size={15} aria-hidden="true" />
            <span>Low stock {lowStockCount}</span>
          </button>

          <div className="inline-flex rounded-full bg-[#E9E7F2] p-0.75">
            {(['list', 'photos'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setViewMode(mode)}
                className={`inline-flex h-8.5 cursor-pointer items-center rounded-full px-3.5 text-sm font-semibold capitalize transition-shadow ${
                  viewMode === mode
                    ? 'bg-white text-ink shadow-[0_1px_3px_rgba(30,20,90,0.14)]'
                    : 'text-body hover:text-ink'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
        </div>
      </div>

      {tab === 'new' && lowStockCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#FFF6E6] px-4.5 py-3 shadow-[inset_0_0_0_1px_#F4DEC0]">
          <div className="flex items-center gap-2.5 text-sm text-[#7A4100]">
            <AlertTriangle size={17} className="shrink-0" aria-hidden="true" />
            <span>
              <strong>
                {lowStockCount} {lowStockCount === 1 ? 'item' : 'items'} running low.
              </strong>{' '}
              Order before they finish.
            </span>
          </div>
          <Link
            to="/tasks"
            className="inline-flex h-8.5 items-center rounded-full bg-white px-3.5 text-xs font-bold text-[#7A4100] shadow-[0_1px_2px_rgba(30,20,90,0.08)] hover:bg-[#FFFDF9]"
          >
            Make order task
          </Link>
        </div>
      )}

      {tab === 'new' && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setSelectedBrand('All')
              setPage(1)
            }}
            className={`inline-flex h-9 cursor-pointer items-center rounded-full px-4 text-sm font-semibold transition-colors ${
              selectedBrand === 'All'
                ? 'bg-primary text-white shadow-[0_4px_12px_color-mix(in_srgb,#5B4BFF_28%,transparent)]'
                : 'bg-white text-ink shadow-[0_1px_2px_rgba(30,20,90,0.05),0_0_0_1px_#ECEAF4] hover:bg-[#F8F8FB]'
            }`}
          >
            All
          </button>
          {brands.map((item) => (
            <button
              key={item.brand}
              type="button"
              onClick={() => {
                setSelectedBrand(item.brand)
                setPage(1)
              }}
              className={`inline-flex h-9 cursor-pointer items-center rounded-full px-4 text-sm font-semibold transition-colors ${
                selectedBrand === item.brand
                  ? 'bg-primary text-white shadow-[0_4px_12px_color-mix(in_srgb,#5B4BFF_28%,transparent)]'
                  : 'bg-white text-ink shadow-[0_1px_2px_rgba(30,20,90,0.05),0_0_0_1px_#ECEAF4] hover:bg-[#F8F8FB]'
              }`}
            >
              {item.brand}
            </button>
          ))}
        </div>
      )}

      {tab !== 'new' ? (
        <section className="rounded-[20px] bg-white px-6 py-12 text-center shadow-[0_1px_2px_rgba(30,20,90,0.05),0_8px_24px_rgba(30,20,90,0.045)]">
          <p className="text-base font-bold text-ink">
            {tab === 'old' ? 'Old phones inventory' : 'Accessories inventory'}
          </p>
          <p className="mt-1 text-sm text-muted">
            {tab === 'old'
              ? 'Open Old phones from the sidebar to view and price trade-ins.'
              : 'Accessories inventory screen will connect here.'}
          </p>
        </section>
      ) : viewMode === 'photos' ? (
        displayedPhones.length === 0 ? (
          <section className="rounded-[20px] bg-white px-6 py-12 text-center shadow-[0_1px_2px_rgba(30,20,90,0.05),0_8px_24px_rgba(30,20,90,0.045)]">
            <p className="text-base font-bold text-ink">
              {loading ? 'Loading stock…' : 'No phones in stock yet'}
            </p>
            <p className="mt-1 text-sm text-muted">
              {loading
                ? 'Fetching your phone catalogue.'
                : 'Add your first phone model to start tracking variants and stock.'}
            </p>
          </section>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {displayedPhones.map((phone) => {
              const badge = getStockBadge(phone.totalStock, 2)
              return (
                <Link
                  key={phone.id}
                  to={`/stock/${phone.id}`}
                  className="flex flex-col gap-3 rounded-[20px] bg-white p-4 shadow-[0_1px_2px_rgba(30,20,90,0.05),0_8px_24px_rgba(30,20,90,0.045)] transition-colors hover:bg-surface"
                >
                  <div className="flex h-40 items-center justify-center overflow-hidden rounded-2xl bg-[#F3F2F8]">
                    {phone.basePhoto ? (
                      <img
                        src={phone.basePhoto}
                        alt={`${phone.brand} ${phone.model}`}
                        className="h-full w-full object-contain p-3"
                      />
                    ) : (
                      <Smartphone size={36} className="text-muted" aria-hidden="true" />
                    )}
                  </div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-bold text-ink">{phone.model}</p>
                      <p className="truncate text-xs font-medium text-muted">{phone.brand}</p>
                    </div>
                    <span
                      className={`inline-flex h-6 shrink-0 items-center rounded-full px-2.5 text-xs font-bold ${badge.toneClass}`}
                    >
                      {badge.label}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-bold text-ink">{formatINR(phone.basePrice)}</span>
                    <span className="text-xs text-muted">
                      {phone.variants?.length ?? 1}{' '}
                      {(phone.variants?.length ?? 1) === 1 ? 'type' : 'types'}
                    </span>
                  </div>
                </Link>
              )
            })}
          </div>
        )
      ) : (
        <section className="overflow-hidden rounded-[20px] bg-white shadow-[0_1px_2px_rgba(30,20,90,0.05),0_8px_24px_rgba(30,20,90,0.045)]">
          <div className="overflow-x-auto">
            <table className="w-full min-w-180 border-separate border-spacing-0 text-sm">
              <thead>
                <tr>
                  <th
                    scope="col"
                    className="bg-surface py-3 pr-3 pl-5 text-left text-[13px] font-semibold text-muted"
                  >
                    Phone
                  </th>
                  <th
                    scope="col"
                    className="bg-surface px-3 py-3 text-left text-[13px] font-semibold text-muted"
                  >
                    Types
                  </th>
                  <th
                    scope="col"
                    className="bg-surface px-3 py-3 text-right text-[13px] font-semibold text-muted"
                  >
                    Price from
                  </th>
                  <th
                    scope="col"
                    className="bg-surface px-3 py-3 text-right text-[13px] font-semibold text-muted"
                  >
                    Stock
                  </th>
                  <th
                    scope="col"
                    className="bg-surface px-3 py-3 text-right text-[13px] font-semibold text-muted"
                  >
                    Alert below
                  </th>
                  <th
                    scope="col"
                    className="bg-surface px-3 py-3 text-left text-[13px] font-semibold text-muted"
                  >
                    Offer
                  </th>
                  <th
                    scope="col"
                    className="bg-surface py-3 pr-5 pl-3 text-right text-[13px] font-semibold text-muted"
                  />
                </tr>
              </thead>
              <tbody>
                {displayedPhones.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="border-t border-[#F0EFF5] px-5 py-10 text-center text-sm text-muted"
                    >
                      {loading ? 'Loading stock…' : 'No phones added yet.'}
                    </td>
                  </tr>
                ) : (
                  displayedPhones.map((phone) => {
                    const variants = phone.variants ?? []
                    const typesCount = variants.length > 0 ? variants.length : 1
                    const colourCount =
                      variants.length > 0
                        ? new Set(variants.map((v) => v.color).filter(Boolean)).size
                        : 1
                    const threshold =
                      variants.length > 0
                        ? Math.min(...variants.map((v) => v.stockThreshold ?? 2))
                        : 2
                    const minPrice =
                      variants.length > 0
                        ? Math.min(...variants.map((v) => Number(v.price ?? 0)))
                        : Number(phone.basePrice ?? 0)
                    const badge = getStockBadge(phone.totalStock, threshold)
                    const offerText = formatOfferLabel(phone.discount)

                    return (
                      <tr
                        key={phone.id}
                        onClick={() => navigate(`/stock/${phone.id}`)}
                        className="cursor-pointer transition-colors hover:bg-surface"
                      >
                        <th
                          scope="row"
                          className="border-t border-[#F0EFF5] py-3 pr-3 pl-5 text-left font-medium"
                        >
                          <div className="flex items-center gap-3">
                            <span className="inline-flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#F3F2F8] text-muted">
                              {phone.basePhoto ? (
                                <img
                                  src={phone.basePhoto}
                                  alt={phone.model}
                                  className="size-full object-contain p-1"
                                />
                              ) : (
                                <Smartphone size={18} aria-hidden="true" />
                              )}
                            </span>
                            <span className="min-w-0">
                              <span className="block truncate font-semibold text-ink">
                                {phone.model}
                              </span>
                              <span className="block truncate text-[13px] font-medium text-muted">
                                {phone.brand}
                              </span>
                            </span>
                          </div>
                        </th>
                        <td className="border-t border-[#F0EFF5] px-3 py-3 text-body">
                          {typesCount} {typesCount === 1 ? 'type' : 'types'} · {colourCount}{' '}
                          {colourCount === 1 ? 'colour' : 'colours'}
                        </td>
                        <td className="border-t border-[#F0EFF5] px-3 py-3 text-right font-bold whitespace-nowrap text-ink tabular-nums">
                          {formatINR(minPrice)}
                        </td>
                        <td className="border-t border-[#F0EFF5] px-3 py-3 text-right font-semibold text-ink tabular-nums">
                          {phone.totalStock}
                        </td>
                        <td className="border-t border-[#F0EFF5] px-3 py-3 text-right text-muted tabular-nums">
                          {threshold}
                        </td>
                        <td className="border-t border-[#F0EFF5] px-3 py-3">
                          {offerText ? (
                            <span className="inline-flex h-6 items-center rounded-full bg-primary/10 px-2.5 text-xs font-bold whitespace-nowrap text-primary">
                              {offerText}
                            </span>
                          ) : (
                            <span className="text-muted">—</span>
                          )}
                        </td>
                        <td className="border-t border-[#F0EFF5] py-3 pr-5 pl-3 text-right">
                          <div className="inline-flex items-center gap-3">
                            <span
                              className={`inline-flex h-6 items-center rounded-full px-2.5 text-xs font-bold whitespace-nowrap ${badge.toneClass}`}
                            >
                              {badge.label}
                            </span>
                            <Link
                              to={`/stock/${phone.id}`}
                              onClick={(event) => event.stopPropagation()}
                              aria-label={`View ${phone.model}`}
                              className="inline-flex size-7 items-center justify-center rounded-lg text-muted hover:bg-line hover:text-ink"
                            >
                              <MoreHorizontal size={16} aria-hidden="true" />
                            </Link>
                          </div>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#F0EFF5] px-5 py-3.5 text-sm text-muted">
            <span>
              Showing {displayedPhones.length} of {totalPhones} models
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex h-8.5 cursor-pointer items-center rounded-full bg-[#F3F2F8] px-3.5 text-xs font-bold text-ink transition-colors hover:bg-[#E9E7F2] disabled:cursor-not-allowed disabled:opacity-50"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex h-8.5 cursor-pointer items-center rounded-full bg-[#F3F2F8] px-3.5 text-xs font-bold text-ink transition-colors hover:bg-[#E9E7F2] disabled:cursor-not-allowed disabled:opacity-50"
              >
                Next
              </button>
            </div>
          </div>
        </section>
      )}
    </div>
  )
}
