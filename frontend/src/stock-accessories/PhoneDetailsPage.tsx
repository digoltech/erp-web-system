import { ChevronRight, Pencil, Plus, ShoppingBag, Smartphone, Tag, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'

import { ApiError, api } from '@/lib/api'
import { AddTypeDrawer, type VariantDraft } from '@/stock-accessories/AddTypeDrawer'

interface PhoneDiscount {
  discountType?: string
  discountCardType?: string | null
  discountDuration?: string | null
  companyDiscount?: number | string | null
  shopDiscount?: number | string | null
}

interface PhoneVariantItem {
  id: number
  ram: string
  storage: string
  color: string
  price: number | string
  stock: number
  stockThreshold: number
}

interface PhoneSpecItem {
  photos?: string[]
  screenType?: string | null
  screenSize?: string | null
  refreshRate?: string | null
  battery?: string | null
  frontCamera?: string | null
  rearCamera?: string | null
  companyWarrantyPeriod?: string | null
  shopWarrantyPeriod?: string | null
}

interface NewPhoneItem {
  id: number
  brand: string
  model: string
  basePhoto?: string | null
  totalStock: number
  discount?: PhoneDiscount | null
  variants?: PhoneVariantItem[]
  spec?: PhoneSpecItem | null
  waitlistCount?: number
}

interface NewPhoneDetailResponse {
  data?: NewPhoneItem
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

function readUserRole(): string | null {
  try {
    const raw =
      window.localStorage.getItem('talktime.user') ?? window.sessionStorage.getItem('talktime.user')
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed === 'object' && parsed !== null && 'role' in parsed) {
      const role = (parsed as { role?: unknown }).role
      return typeof role === 'string' ? role : null
    }
    return null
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

export function PhoneDetailsPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const userRole = readUserRole()

  const [phone, setPhone] = useState<NewPhoneItem | null>(null)
  const [loading, setLoading] = useState(() => Boolean(id && readAccessToken()))
  const [statusMessage, setStatusMessage] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  const [drawerOpen, setDrawerOpen] = useState(false)
  const [editingVariant, setEditingVariant] = useState<PhoneVariantItem | null>(null)
  const [savingVariant, setSavingVariant] = useState(false)
  const [drawerError, setDrawerError] = useState<string | null>(null)

  useEffect(() => {
    const token = readAccessToken()
    if (!token || !id) return

    let cancelled = false
    api<NewPhoneDetailResponse>(`/newPhones/${id}`, { token })
      .then((res) => {
        if (cancelled) return
        setPhone(res.data ?? null)
        setStatusMessage(null)
      })
      .catch((err) => {
        if (cancelled) return
        setStatusMessage(err instanceof ApiError ? err.message : 'Could not load phone details.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [id, reloadKey])

  async function handleSaveVariant(draft: VariantDraft) {
    const token = readAccessToken()
    if (!token || !phone) return

    setSavingVariant(true)
    setDrawerError(null)
    try {
      const existing = phone.variants ?? []
      const updatedVariants = draft.id
        ? existing.map((v) =>
            v.id === draft.id
              ? {
                  ...v,
                  ram: draft.ram,
                  storage: draft.storage,
                  color: draft.color,
                  price: draft.price,
                  stock: draft.stock,
                  stockThreshold: draft.stockThreshold,
                }
              : v,
          )
        : [
            ...existing,
            {
              ram: draft.ram,
              storage: draft.storage,
              color: draft.color,
              price: draft.price,
              stock: draft.stock,
              stockThreshold: draft.stockThreshold,
            },
          ]

      await api(`/newPhones/${phone.id}`, {
        method: 'PATCH',
        token,
        body: { variants: updatedVariants },
      })

      setDrawerOpen(false)
      setEditingVariant(null)
      setReloadKey((k) => k + 1)
    } catch (err) {
      setDrawerError(err instanceof ApiError ? err.message : 'Could not save phone type.')
    } finally {
      setSavingVariant(false)
    }
  }

  async function handlePermanentDelete() {
    const token = readAccessToken()
    if (!token || !phone || userRole !== 'ADMIN') return
    try {
      await api(`/newPhones/${phone.id}/permanent`, { method: 'DELETE', token })
      navigate('/stock', { replace: true })
    } catch (err) {
      setStatusMessage(err instanceof ApiError ? err.message : 'Could not delete phone.')
    }
  }

  if (loading) {
    return (
      <section className="rounded-[20px] bg-white px-6 py-12 text-center text-sm text-muted shadow-[0_1px_2px_rgba(30,20,90,0.05)]">
        Loading phone details…
      </section>
    )
  }

  if (!phone) {
    return (
      <section className="rounded-[20px] bg-white px-6 py-12 text-center shadow-[0_1px_2px_rgba(30,20,90,0.05)]">
        <p className="text-base font-bold text-ink">{statusMessage ?? 'Phone not found'}</p>
        <Link
          to="/stock"
          className="mt-3 inline-flex h-9 items-center rounded-full bg-primary px-4 text-sm font-bold text-white"
        >
          Back to Stock
        </Link>
      </section>
    )
  }

  const variants = phone.variants ?? []
  const offerLabel = formatOfferLabel(phone.discount)
  const stockBadge = getStockBadge(phone.totalStock, 2)
  const spec = phone.spec
  const screenSummary = [spec?.screenSize, spec?.screenType, spec?.refreshRate]
    .filter(Boolean)
    .join(' · ')
  const cameraSummary = [spec?.rearCamera, spec?.frontCamera ? `${spec.frontCamera} front` : null]
    .filter(Boolean)
    .join(' + ')
  const warrantySummary = [spec?.companyWarrantyPeriod, spec?.shopWarrantyPeriod]
    .filter(Boolean)
    .join(' + ')
  const galleryPhotos = spec?.photos?.length
    ? spec.photos
    : phone.basePhoto
      ? [phone.basePhoto]
      : []

  return (
    <div className="flex flex-col gap-4.5">
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="min-w-0">
          <nav
            aria-label="Breadcrumb"
            className="mb-1 flex items-center gap-1.5 text-xs text-muted"
          >
            <Link to="/stock" className="hover:text-ink hover:underline">
              Stock
            </Link>
            <ChevronRight size={13} aria-hidden="true" />
            <span className="truncate font-semibold text-body">{phone.model}</span>
          </nav>

          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-[26px] leading-tight font-extrabold tracking-[-0.03em] text-ink md:text-[28px]">
              {phone.model}
            </h1>
            <span
              className={`inline-flex h-6 items-center rounded-full px-2.5 text-xs font-bold ${stockBadge.toneClass}`}
            >
              {phone.totalStock} in stock
            </span>
          </div>
          <p className="mt-0.75 text-sm text-muted">
            {phone.brand}
            {offerLabel ? ` · Offer ${offerLabel}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to={`/stock/${phone.id}/edit`}
            className="inline-flex h-10 items-center justify-center gap-1.75 rounded-full bg-white px-4 font-bold whitespace-nowrap text-ink shadow-[0_1px_2px_rgba(30,20,90,0.08),0_0_0_1px_#E9E7F1] hover:bg-[#F8F8FB]"
          >
            <Pencil size={15} aria-hidden="true" />
            <span>Edit</span>
          </Link>

          <Link
            to="/discounts"
            className="inline-flex h-10 items-center justify-center gap-1.75 rounded-full bg-white px-4 font-bold whitespace-nowrap text-ink shadow-[0_1px_2px_rgba(30,20,90,0.08),0_0_0_1px_#E9E7F1] hover:bg-[#F8F8FB]"
          >
            <Tag size={15} aria-hidden="true" />
            <span>Ask discount</span>
          </Link>

          <Link
            to="/sales/new"
            className="inline-flex h-10 items-center justify-center gap-1.75 rounded-full bg-primary px-4.5 font-bold whitespace-nowrap text-white shadow-[0_6px_16px_color-mix(in_srgb,#5B4BFF_30%,transparent)]"
          >
            <ShoppingBag size={15} aria-hidden="true" />
            <span>Sell</span>
          </Link>

          {userRole === 'ADMIN' && (
            <button
              type="button"
              onClick={handlePermanentDelete}
              title="Permanently delete phone"
              className="inline-flex size-10 cursor-pointer items-center justify-center rounded-full bg-danger-soft text-danger hover:opacity-90"
            >
              <Trash2 size={16} aria-hidden="true" />
            </button>
          )}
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

      <div className="flex flex-wrap items-start gap-4.5">
        <div className="flex min-w-0 flex-[999_1_580px] flex-col gap-4">
          <section className="overflow-hidden rounded-[20px] bg-white shadow-[0_1px_2px_rgba(30,20,90,0.05),0_8px_24px_rgba(30,20,90,0.045)]">
            <div className="flex items-center justify-between gap-3 px-5 pt-4.5 pb-3">
              <h2 className="text-base leading-snug font-bold tracking-[-0.015em] text-ink">
                Types
              </h2>
              <button
                type="button"
                onClick={() => {
                  setEditingVariant(null)
                  setDrawerError(null)
                  setDrawerOpen(true)
                }}
                className="inline-flex h-8.5 cursor-pointer items-center gap-1.5 rounded-full bg-primary/10 px-3.5 text-xs font-bold text-primary hover:bg-primary/15"
              >
                <Plus size={14} strokeWidth={2.5} aria-hidden="true" />
                <span>Add type</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-130 border-separate border-spacing-0 text-sm">
                <thead>
                  <tr>
                    <th
                      scope="col"
                      className="bg-surface py-2.5 pr-3 pl-5 text-left text-[13px] font-semibold text-muted"
                    >
                      Type
                    </th>
                    <th
                      scope="col"
                      className="bg-surface px-3 py-2.5 text-right text-[13px] font-semibold text-muted"
                    >
                      Price
                    </th>
                    <th
                      scope="col"
                      className="bg-surface px-3 py-2.5 text-right text-[13px] font-semibold text-muted"
                    >
                      In stock
                    </th>
                    <th
                      scope="col"
                      className="bg-surface px-3 py-2.5 text-right text-[13px] font-semibold text-muted"
                    >
                      Alert below
                    </th>
                    <th
                      scope="col"
                      className="bg-surface py-2.5 pr-5 pl-3 text-right text-[13px] font-semibold text-muted"
                    />
                  </tr>
                </thead>
                <tbody>
                  {variants.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="border-t border-[#F0EFF5] px-5 py-8 text-center text-sm text-muted"
                      >
                        No types added yet.
                      </td>
                    </tr>
                  ) : (
                    variants.map((variant) => {
                      const badge = getStockBadge(variant.stock, variant.stockThreshold ?? 2)
                      const label = `${variant.ram} / ${variant.storage} · ${variant.color}`
                      return (
                        <tr key={variant.id} className="hover:bg-surface">
                          <th
                            scope="row"
                            className="border-t border-[#F0EFF5] py-3 pr-3 pl-5 text-left font-semibold text-ink"
                          >
                            {label}
                          </th>
                          <td className="border-t border-[#F0EFF5] px-3 py-3 text-right font-bold whitespace-nowrap text-ink tabular-nums">
                            {formatINR(variant.price)}
                          </td>
                          <td className="border-t border-[#F0EFF5] px-3 py-3 text-right font-semibold text-ink tabular-nums">
                            {variant.stock}
                          </td>
                          <td className="border-t border-[#F0EFF5] px-3 py-3 text-right text-muted tabular-nums">
                            {variant.stockThreshold ?? 2}
                          </td>
                          <td className="border-t border-[#F0EFF5] py-3 pr-5 pl-3 text-right">
                            <div className="inline-flex items-center gap-3">
                              <span
                                className={`inline-flex h-6 items-center rounded-full px-2.5 text-xs font-bold whitespace-nowrap ${badge.toneClass}`}
                              >
                                {badge.label}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingVariant(variant)
                                  setDrawerError(null)
                                  setDrawerOpen(true)
                                }}
                                className="cursor-pointer font-semibold text-primary hover:underline"
                              >
                                Edit
                              </button>
                            </div>
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="overflow-hidden rounded-[20px] bg-white px-5 py-4.5 shadow-[0_1px_2px_rgba(30,20,90,0.05),0_8px_24px_rgba(30,20,90,0.045)]">
            <h2 className="mb-3 text-base leading-snug font-bold tracking-[-0.015em] text-ink">
              Details
            </h2>
            <dl className="divide-y divide-[#F0EFF5] text-sm">
              {[
                { label: 'Screen', value: screenSummary || '—' },
                { label: 'Battery', value: spec?.battery || '—' },
                { label: 'Camera', value: cameraSummary || '—' },
                { label: 'Warranty', value: warrantySummary || '—' },
              ].map((row) => (
                <div key={row.label} className="flex items-center justify-between gap-4 py-2.75">
                  <dt className="font-medium text-muted">{row.label}</dt>
                  <dd className="text-right font-semibold text-ink">{row.value}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>

        <aside className="flex max-w-full min-w-0 flex-[1_1_320px] flex-col gap-4">
          <section className="rounded-[20px] bg-white p-4 shadow-[0_1px_2px_rgba(30,20,90,0.05),0_8px_24px_rgba(30,20,90,0.045)]">
            <div className="flex h-48 items-center justify-center gap-3 overflow-hidden rounded-2xl bg-[#F3F2F8] p-3">
              {galleryPhotos.length > 0 ? (
                galleryPhotos
                  .slice(0, 2)
                  .map((src, index) => (
                    <img
                      key={`${src}-${index}`}
                      src={src}
                      alt={`${phone.model} preview ${index + 1}`}
                      className="h-full max-w-[48%] object-contain"
                    />
                  ))
              ) : (
                <div className="flex flex-col items-center gap-1.5 text-muted">
                  <Smartphone size={34} aria-hidden="true" />
                  <span className="text-xs font-medium">No photo uploaded</span>
                </div>
              )}
            </div>
          </section>

          <section className="rounded-[20px] bg-white px-5 py-4.5 shadow-[0_1px_2px_rgba(30,20,90,0.05),0_8px_24px_rgba(30,20,90,0.045)]">
            <h2 className="mb-2.5 text-base leading-snug font-bold tracking-[-0.015em] text-ink">
              Offer now
            </h2>
            {offerLabel ? (
              <dl className="divide-y divide-[#F0EFF5] text-sm">
                <div className="flex items-center justify-between py-2">
                  <dt className="text-muted">Offer</dt>
                  <dd className="font-semibold text-ink">{offerLabel}</dd>
                </div>
                <div className="flex items-center justify-between py-2">
                  <dt className="text-muted">Works on</dt>
                  <dd className="font-semibold text-ink">All types</dd>
                </div>
                {phone.discount?.discountDuration && (
                  <div className="flex items-center justify-between py-2">
                    <dt className="text-muted">Ends</dt>
                    <dd className="font-semibold text-ink">{phone.discount.discountDuration}</dd>
                  </div>
                )}
              </dl>
            ) : (
              <p className="text-sm text-muted">No active offer on this phone.</p>
            )}
          </section>

          <section className="rounded-[20px] bg-white px-5 py-4.5 shadow-[0_1px_2px_rgba(30,20,90,0.05),0_8px_24px_rgba(30,20,90,0.045)]">
            <h2 className="mb-2.5 text-base leading-snug font-bold tracking-[-0.015em] text-ink">
              Waitlist
            </h2>
            {phone.waitlistCount && phone.waitlistCount > 0 ? (
              <Link
                to="/holds"
                className="flex items-center justify-between rounded-xl bg-surface px-3 py-2.5 text-sm hover:bg-line"
              >
                <span className="font-semibold text-ink">
                  {phone.waitlistCount} {phone.waitlistCount === 1 ? 'person' : 'people'} waiting
                </span>
                <ChevronRight size={15} className="text-muted" aria-hidden="true" />
              </Link>
            ) : (
              <p className="text-sm text-muted">No customers waiting right now.</p>
            )}
          </section>
        </aside>
      </div>

      <AddTypeDrawer
        key={editingVariant?.id ?? (drawerOpen ? 'new' : 'closed')}
        open={drawerOpen}
        brand={phone.brand}
        model={phone.model}
        initialVariant={editingVariant}
        saving={savingVariant}
        error={drawerError}
        onClose={() => {
          setDrawerOpen(false)
          setEditingVariant(null)
        }}
        onSave={handleSaveVariant}
      />
    </div>
  )
}
