import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { Box, Check, Plus, ScanLine, Search, Smartphone, Tag } from 'lucide-react'

import { api } from '@/lib/api'

type ItemTab = 'new' | 'old' | 'accessory'

interface SelectedCustomer {
  id: number
  name: string
  phoneNumber: string
  subtitle?: string
}

interface CatalogItem {
  key: string
  id: number
  variantId?: number
  category: ItemTab
  title: string
  spec: string
  meta: string
  price: number
  stock: number
  badge?: string
  waitlistCount?: number
}

interface NewPhonesApiResponse {
  newPhones?: Array<{
    id: number
    brand: string
    model: string
    basePrice: number
    totalStock: number
    variants?: Array<{
      id: number
      ram: string
      storage: string
      color: string
      price: number
      stock: number
    }>
  }>
  data?: Array<{
    id: number
    brand: string
    model: string
    basePrice: number
    totalStock: number
    variants?: Array<{
      id: number
      ram: string
      storage: string
      color: string
      price: number
      stock: number
    }>
  }>
}

interface OldPhonesApiResponse {
  oldPhones?: Array<{
    id: number
    brand: string
    model: string
    ram?: string
    storage?: string
    color?: string
    imei?: string
    sellingPrice?: number | null
    finalPurchasePrice?: number | null
    isSold?: boolean
  }>
  data?: Array<{
    id: number
    brand: string
    model: string
    ram?: string
    storage?: string
    color?: string
    imei?: string
    sellingPrice?: number | null
    finalPurchasePrice?: number | null
    isSold?: boolean
  }>
}

interface OtherInventoryApiResponse {
  items?: Array<{
    id: number
    name: string
    category?: string
    sellingPrice?: number
    price?: number
    stock?: number
    quantity?: number
  }>
  data?: Array<{
    id: number
    name: string
    category?: string
    sellingPrice?: number
    price?: number
    stock?: number
    quantity?: number
  }>
}

const CURRENCY = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
})

const DUMMY_ITEMS: CatalogItem[] = [
  {
    key: 'dummy-new-1',
    id: 101,
    variantId: 1001,
    category: 'new',
    title: 'Galaxy A35 5G · 8/128 · Navy',
    spec: '8/128 · Navy · IMEI ...4471',
    meta: 'IMEI ...4471 · scanned · 4 left',
    price: 30999,
    stock: 4,
  },
  {
    key: 'dummy-new-2',
    id: 101,
    variantId: 1002,
    category: 'new',
    title: 'Galaxy A35 5G · 8/128 · Lilac',
    spec: '8/128 · Lilac',
    meta: 'Last 1',
    price: 30999,
    stock: 1,
    badge: 'Last 1',
  },
  {
    key: 'dummy-new-3',
    id: 101,
    variantId: 1003,
    category: 'new',
    title: 'Galaxy A35 5G · 8/256 · Navy',
    spec: '8/256 · Navy',
    meta: 'Sold out · 2 waiting',
    price: 33999,
    stock: 0,
    waitlistCount: 2,
  },
  {
    key: 'dummy-old-1',
    id: 201,
    category: 'old',
    title: 'iPhone 13 · 128 GB · Midnight',
    spec: '128 GB · Midnight',
    meta: 'IMEI ...8821 · 1 left',
    price: 34500,
    stock: 1,
    badge: 'Last 1',
  },
  {
    key: 'dummy-acc-1',
    id: 301,
    category: 'accessory',
    title: 'A35 Back cover',
    spec: 'Accessory',
    meta: 'Accessory · 12 left',
    price: 499,
    stock: 12,
  },
]

function readToken(): string | null {
  try {
    return (
      window.localStorage.getItem('talktime.accessToken') ??
      window.sessionStorage.getItem('talktime.accessToken')
    )
  } catch {
    return null
  }
}

function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0] ?? '')
    .join('')
    .toUpperCase()
}

export default function Newbill2Items() {
  const navigate = useNavigate()
  const location = useLocation()
  const locationState = (location.state ?? {}) as {
    customer?: SelectedCustomer
    walkIn?: boolean
  }

  const customer: SelectedCustomer = locationState.customer ?? {
    id: 0,
    name: locationState.walkIn ? 'Walk-in customer' : 'Customer',
    phoneNumber: locationState.walkIn ? 'No phone number' : '',
    subtitle: locationState.walkIn ? 'Walk-in bill' : 'Select a customer',
  }

  const [activeTab, setActiveTab] = useState<ItemTab>('new')
  const [search, setSearch] = useState('')
  const [items, setItems] = useState<CatalogItem[]>(DUMMY_ITEMS)
  const [loading, setLoading] = useState(() => Boolean(readToken()))
  const [cartKeys, setCartKeys] = useState<string[]>([])
  const [waitlistKeys, setWaitlistKeys] = useState<string[]>([])
  const [discountAmount, setDiscountAmount] = useState(0)
  const [discountNote, setDiscountNote] = useState<string | null>(null)
  const [showDiscountInput, setShowDiscountInput] = useState(false)
  const [discountDraft, setDiscountDraft] = useState('')
  const [imeiNotice, setImeiNotice] = useState<string | null>(null)

  useEffect(() => {
    const token = readToken()
    if (!token) return

    let active = true

    Promise.allSettled([
      api<NewPhonesApiResponse>('/newPhones?limit=50', { token }),
      api<OldPhonesApiResponse>('/oldPhones?limit=50', { token }),
      api<OtherInventoryApiResponse>('/otherInventory?limit=50', { token }),
    ])
      .then(([newRes, oldRes, otherRes]) => {
        if (!active) return
        const nextItems: CatalogItem[] = []

        if (newRes.status === 'fulfilled') {
          const phones = newRes.value.newPhones ?? newRes.value.data ?? []
          for (const phone of phones) {
            const name = `${phone.brand} ${phone.model}`.trim()
            if (phone.variants && phone.variants.length > 0) {
              for (const variant of phone.variants) {
                const spec = `${variant.ram}/${variant.storage} · ${variant.color}`
                nextItems.push({
                  key: `new-${phone.id}-${variant.id}`,
                  id: phone.id,
                  variantId: variant.id,
                  category: 'new',
                  title: `${name} · ${spec}`,
                  spec,
                  meta:
                    variant.stock === 0
                      ? 'Sold out'
                      : variant.stock === 1
                        ? 'Last 1'
                        : `${variant.stock} left`,
                  price: variant.price || phone.basePrice,
                  stock: variant.stock,
                  badge: variant.stock === 1 ? 'Last 1' : undefined,
                })
              }
            } else {
              nextItems.push({
                key: `new-${phone.id}`,
                id: phone.id,
                category: 'new',
                title: name,
                spec: 'Standard',
                meta: phone.totalStock === 0 ? 'Sold out' : `${phone.totalStock} left`,
                price: phone.basePrice,
                stock: phone.totalStock,
                badge: phone.totalStock === 1 ? 'Last 1' : undefined,
              })
            }
          }
        }

        if (oldRes.status === 'fulfilled') {
          const oldPhones = oldRes.value.oldPhones ?? oldRes.value.data ?? []
          for (const phone of oldPhones) {
            if (phone.isSold) continue
            const name = `${phone.brand} ${phone.model}`.trim()
            const specParts = [
              phone.ram && phone.storage ? `${phone.ram}/${phone.storage}` : phone.storage,
              phone.color,
            ].filter(Boolean)
            const spec = specParts.join(' · ') || 'Pre-owned'
            nextItems.push({
              key: `old-${phone.id}`,
              id: phone.id,
              category: 'old',
              title: `${name} · ${spec}`,
              spec,
              meta: phone.imei ? `IMEI ...${phone.imei.slice(-4)} · 1 left` : 'Pre-owned · 1 left',
              price: phone.sellingPrice ?? phone.finalPurchasePrice ?? 0,
              stock: 1,
              badge: 'Last 1',
            })
          }
        }

        if (otherRes.status === 'fulfilled') {
          const accessories = otherRes.value.items ?? otherRes.value.data ?? []
          for (const acc of accessories) {
            const stock = acc.stock ?? acc.quantity ?? 0
            nextItems.push({
              key: `acc-${acc.id}`,
              id: acc.id,
              category: 'accessory',
              title: acc.name,
              spec: acc.category ?? 'Accessory',
              meta: stock === 0 ? 'Sold out' : `${acc.category ?? 'Accessory'} · ${stock} left`,
              price: acc.sellingPrice ?? acc.price ?? 0,
              stock,
            })
          }
        }

        if (nextItems.length > 0) {
          setItems(nextItems)
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [])

  const visibleItems = useMemo(() => {
    const query = search.trim().toLowerCase()
    return items.filter((item) => {
      if (item.category !== activeTab) return false
      if (!query) return true
      return (
        item.title.toLowerCase().includes(query) ||
        item.spec.toLowerCase().includes(query) ||
        item.meta.toLowerCase().includes(query)
      )
    })
  }, [items, activeTab, search])

  const cartItems = useMemo(
    () => items.filter((item) => cartKeys.includes(item.key)),
    [items, cartKeys],
  )

  const subtotal = useMemo(() => cartItems.reduce((sum, item) => sum + item.price, 0), [cartItems])

  const total = Math.max(0, subtotal - discountAmount)

  const toggleCartItem = (key: string) => {
    setCartKeys((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]))
  }

  const toggleWaitlist = (key: string) => {
    setWaitlistKeys((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]))
  }

  const handleApplyDiscount = (e: React.FormEvent) => {
    e.preventDefault()
    const parsed = Number(discountDraft.replace(/[^\d]/g, ''))
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setDiscountAmount(0)
      setDiscountNote(null)
    } else {
      setDiscountAmount(parsed)
      setDiscountNote('Discount applied')
    }
    setShowDiscountInput(false)
  }

  return (
    <div className="flex flex-col gap-5">
      {/* Breadcrumb & Header */}
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <nav
            aria-label="Breadcrumb"
            className="flex items-center gap-1.5 text-xs font-medium text-muted"
          >
            <Link to="/bills" className="hover:text-ink">
              Bills
            </Link>
            <span aria-hidden="true">&gt;</span>
            <span className="text-body">New bill</span>
          </nav>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-ink md:text-[28px]">
            New bill
          </h1>
          <p className="mt-0.5 text-sm text-muted">Bill by Ravi · Main Store</p>
        </div>

        <button
          type="button"
          onClick={() => navigate('/bills')}
          className="inline-flex h-10 items-center justify-center rounded-full bg-white px-5 text-sm font-bold text-ink shadow-sm ring-1 ring-line transition hover:bg-[#f8f8fb]"
        >
          Cancel
        </button>
      </header>

      {/* 3-Step Progress Bar */}
      <div className="grid grid-cols-3 gap-4" role="tablist" aria-label="New bill steps">
        <div className="border-t-[2.5px] border-primary pt-2.5 text-sm font-bold text-primary">
          1 · Customer
        </div>
        <div className="border-t-[2.5px] border-primary pt-2.5 text-sm font-bold text-primary">
          2 · Items
        </div>
        <div className="border-t-[2.5px] border-line pt-2.5 text-sm font-medium text-muted">
          3 · Payment
        </div>
      </div>

      {/* Main 2-Column Content */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        {/* Left Column: Customer Banner + Add Items */}
        <div className="flex flex-col gap-4">
          {/* Selected Customer Banner */}
          <div className="flex items-center justify-between gap-3 rounded-2xl bg-white px-5 py-3.5 shadow-sm ring-1 ring-line">
            <div className="flex min-w-0 items-center gap-3.5">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#ECE9FF] text-sm font-bold text-primary">
                {getInitials(customer.name)}
              </span>
              <div className="min-w-0">
                <p className="truncate text-[15px] font-bold text-ink">{customer.name}</p>
                <p className="truncate text-[13px] text-muted">
                  {customer.subtitle || customer.phoneNumber}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => navigate('/sales/new')}
              className="shrink-0 text-sm font-bold text-primary hover:underline"
            >
              Change
            </button>
          </div>

          {/* Add Items Card */}
          <section className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-line">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-[17px] font-extrabold text-ink">Add items</h2>

              <button
                type="button"
                onClick={() => setImeiNotice('Type or scan an IMEI in the search box below.')}
                className="inline-flex h-9 items-center gap-2 rounded-full bg-white px-4 text-xs font-bold text-ink shadow-sm ring-1 ring-line transition hover:bg-[#f8f8fb]"
              >
                <ScanLine size={15} aria-hidden="true" />
                Scan IMEI
              </button>
            </div>

            {imeiNotice ? (
              <p className="mt-2 text-xs font-medium text-primary">{imeiNotice}</p>
            ) : null}

            {/* Search & Category Tabs */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <div className="relative min-w-[200px] flex-1">
                <Search
                  size={16}
                  className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search phone, IMEI or accessory"
                  className="h-10 w-full rounded-full border border-line bg-surface/60 pr-4 pl-10 text-sm text-ink placeholder:text-muted focus:border-primary focus:bg-white focus:outline-none"
                />
              </div>

              <div className="inline-flex items-center rounded-full bg-[#F5F4FA] p-1 ring-1 ring-line">
                {(
                  [
                    { id: 'new', label: 'New phone' },
                    { id: 'old', label: 'Old phone' },
                    { id: 'accessory', label: 'Accessory' },
                  ] as const
                ).map((tab) => {
                  const isActive = activeTab === tab.id
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveTab(tab.id)}
                      className={`rounded-full px-3.5 py-1.5 text-xs transition ${
                        isActive
                          ? 'bg-white font-bold text-ink shadow-sm'
                          : 'font-semibold text-muted hover:text-ink'
                      }`}
                    >
                      {tab.label}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Items List */}
            <div className="mt-4">
              {loading ? (
                <p className="py-10 text-center text-sm text-muted">Loading inventory...</p>
              ) : visibleItems.length === 0 ? (
                <p className="py-10 text-center text-sm text-muted">
                  No items found in this category.
                </p>
              ) : (
                <ul className="divide-y divide-line">
                  {visibleItems.map((item) => {
                    const isAdded = cartKeys.includes(item.key)
                    const isWaitlisted = waitlistKeys.includes(item.key)
                    const isOutOfStock = item.stock <= 0

                    return (
                      <li
                        key={item.key}
                        className={`flex items-center justify-between gap-3 py-3.5 transition ${
                          isAdded ? '-mx-3 rounded-xl bg-[#F8F7FF] px-3' : ''
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-3.5">
                          <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-[#F5F4FA] text-body">
                            {item.category === 'accessory' ? (
                              <Box size={19} aria-hidden="true" />
                            ) : (
                              <Smartphone size={19} aria-hidden="true" />
                            )}
                          </span>

                          <div className="min-w-0">
                            <p className="truncate text-[14.5px] font-bold text-ink">
                              {item.title}
                            </p>
                            {item.badge === 'Last 1' ? (
                              <span className="mt-1 inline-block rounded-full bg-[#FFF1DE] px-2.5 py-0.5 text-[11px] font-bold text-[#964C00]">
                                Last 1
                              </span>
                            ) : (
                              <p className="mt-0.5 truncate text-[12.5px] text-muted">
                                {item.meta}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-3">
                          <span className="text-[14.5px] font-bold text-ink">
                            {CURRENCY.format(item.price)}
                          </span>

                          {isOutOfStock ? (
                            <button
                              type="button"
                              onClick={() => toggleWaitlist(item.key)}
                              className={`inline-flex h-9 items-center justify-center rounded-full px-4 text-xs font-bold transition ${
                                isWaitlisted
                                  ? 'bg-[#FFF1DE] text-[#964C00]'
                                  : 'bg-white text-ink ring-1 ring-line hover:bg-[#f8f8fb]'
                              }`}
                            >
                              {isWaitlisted ? 'Waitlisted' : 'Waitlist'}
                            </button>
                          ) : isAdded ? (
                            <button
                              type="button"
                              onClick={() => toggleCartItem(item.key)}
                              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-4 text-xs font-bold text-white shadow-sm transition hover:opacity-90"
                            >
                              <Check size={14} strokeWidth={2.5} aria-hidden="true" />
                              Added
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => toggleCartItem(item.key)}
                              className="inline-flex h-9 items-center gap-1 rounded-full bg-[#F4F2FF] px-4 text-xs font-bold text-primary transition hover:bg-[#EAE6FF]"
                            >
                              <Plus size={14} strokeWidth={2.5} aria-hidden="true" />
                              Add
                            </button>
                          )}
                        </div>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          </section>
        </div>

        {/* Right Column: This Bill Summary */}
        <aside className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-line">
          <h2 className="text-[17px] font-extrabold text-ink">This bill</h2>

          {cartItems.length === 0 ? (
            <p className="mt-3 text-sm text-muted">
              No items added yet. Select items from the list.
            </p>
          ) : (
            <ul className="mt-3.5 flex flex-col gap-3">
              {cartItems.map((item) => (
                <li key={item.key} className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-ink">
                      {item.title.split(' · ')[0]}
                    </p>
                    <p className="truncate text-xs text-muted">{item.spec}</p>
                  </div>
                  <span className="shrink-0 text-sm font-bold text-ink">
                    {CURRENCY.format(item.price)}
                  </span>
                </li>
              ))}
            </ul>
          )}

          {discountAmount > 0 ? (
            <div className="mt-3.5 flex items-start justify-between gap-3 border-t border-line pt-3">
              <div>
                <p className="text-sm font-medium text-body">Discount</p>
                {discountNote ? (
                  <p className="text-xs font-medium text-success">{discountNote}</p>
                ) : null}
              </div>
              <span className="text-sm font-bold text-success">
                − {CURRENCY.format(discountAmount)}
              </span>
            </div>
          ) : null}

          <div className="mt-4 flex items-baseline justify-between border-t border-line pt-3.5">
            <span className="text-sm font-medium text-muted">Total</span>
            <span className="text-[26px] font-extrabold tracking-tight text-ink">
              {CURRENCY.format(total)}
            </span>
          </div>

          <button
            type="button"
            disabled={cartItems.length === 0}
            onClick={() =>
              navigate('/sales/payment', {
                state: {
                  customer,
                  items: cartItems,
                  discountAmount,
                  total,
                },
              })
            }
            className="mt-4 inline-flex h-11 w-full items-center justify-center rounded-full bg-primary px-5 text-sm font-bold text-white shadow-[0_6px_16px_rgba(91,75,255,0.3)] transition hover:opacity-95 disabled:opacity-50"
          >
            Next · Payment
          </button>

          {showDiscountInput ? (
            <form onSubmit={handleApplyDiscount} className="mt-2.5 flex items-center gap-2">
              <input
                type="text"
                value={discountDraft}
                onChange={(e) => setDiscountDraft(e.target.value)}
                placeholder="Discount ₹"
                className="h-9 min-w-0 flex-1 rounded-full border border-line px-3.5 text-xs text-ink focus:border-primary focus:outline-none"
              />
              <button
                type="submit"
                className="h-9 rounded-full bg-ink px-3.5 text-xs font-bold text-white"
              >
                Apply
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setShowDiscountInput(true)}
              className="mt-2.5 inline-flex h-10 w-full items-center justify-center gap-2 rounded-full bg-white px-4 text-xs font-bold text-ink ring-1 ring-line transition hover:bg-[#f8f8fb]"
            >
              <Tag size={14} aria-hidden="true" />
              Ask more discount
            </button>
          )}
        </aside>
      </div>
    </div>
  )
}
