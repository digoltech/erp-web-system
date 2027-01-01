import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { ChevronRight, Search, UserRound } from 'lucide-react'

import { ApiError, api } from '@/lib/api'

type CustomerBadge = 'Ready' | 'Hot' | 'Hold'

interface CustomerRow {
  id: number
  name: string
  phoneNumber: string
  subtitle: string
  badge?: CustomerBadge
}

interface CustomersApiResponse {
  customers?: Array<{
    id: number
    name: string
    phoneNumber: string
  }>
  data?: Array<{
    id: number
    name: string
    phoneNumber: string
  }>
}

const RECENT_CUSTOMERS_KEY = 'talktime.recentCustomers'

function readRecentCustomers(): CustomerRow[] {
  try {
    const raw = window.localStorage.getItem(RECENT_CUSTOMERS_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as CustomerRow[]) : []
  } catch {
    return []
  }
}

function saveRecentCustomers(rows: CustomerRow[]) {
  try {
    window.localStorage.setItem(RECENT_CUSTOMERS_KEY, JSON.stringify(rows.slice(0, 10)))
  } catch {
    // ignore storage errors
  }
}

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

function badgeClassName(badge: CustomerBadge): string {
  switch (badge) {
    case 'Ready':
      return 'bg-success-soft text-success'
    case 'Hot':
      return 'bg-danger-soft text-danger'
    case 'Hold':
      return 'bg-[#FFF1DE] text-[#964C00]'
  }
}

export default function Newbill1Customer() {
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const [customers, setCustomers] = useState<CustomerRow[]>(() => readRecentCustomers())
  const [mobileNumber, setMobileNumber] = useState('')
  const [fullName, setFullName] = useState('')
  const [whatsappSame, setWhatsappSame] = useState(true)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  useEffect(() => {
    const token = readToken()
    if (!token) return

    let active = true
    api<CustomersApiResponse>('/customers?limit=10', { token })
      .then((res) => {
        if (!active) return
        const rows = res.customers ?? res.data ?? []
        if (rows.length === 0) return
        const mapped = rows.map((row) => ({
          id: row.id,
          name: row.name,
          phoneNumber: row.phoneNumber,
          subtitle: row.phoneNumber,
        }))
        setCustomers(mapped)
        saveRecentCustomers(mapped)
      })
      .catch(() => {
        // Keep recent customers fallback when offline or unauthenticated
      })

    return () => {
      active = false
    }
  }, [])

  const filteredCustomers = useMemo(() => {
    const query = search.trim().toLowerCase()
    if (!query) return customers
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(query) ||
        c.phoneNumber.toLowerCase().includes(query) ||
        c.subtitle.toLowerCase().includes(query),
    )
  }, [customers, search])

  const handleSelectCustomer = (customer: CustomerRow) => {
    navigate('/sales/items', {
      state: {
        customerId: customer.id,
        customer,
      },
    })
  }

  const handleSaveAndContinue = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormError(null)

    const trimmedPhone = mobileNumber.replace(/\s+/g, '').trim()
    const trimmedName = fullName.trim()

    if (!trimmedPhone || !trimmedName) {
      setFormError('Enter both mobile number and full name.')
      return
    }

    if (!/^\d{10}$/.test(trimmedPhone)) {
      setFormError('Mobile number must be a 10-digit number.')
      return
    }

    const token = readToken()
    if (!token) {
      const localCustomer: CustomerRow = {
        id: Date.now(),
        name: trimmedName,
        phoneNumber: trimmedPhone,
        subtitle: trimmedPhone,
      }
      setCustomers((prev) => {
        const next = [localCustomer, ...prev.filter((c) => c.phoneNumber !== trimmedPhone)]
        saveRecentCustomers(next)
        return next
      })
      setMobileNumber('')
      setFullName('')
      return
    }

    setSaving(true)
    try {
      const created = await api<{
        customer?: { id: number; name: string; phoneNumber: string }
        data?: { id: number; name: string; phoneNumber: string }
        id?: number
      }>('/customers/add', {
        method: 'POST',
        token,
        body: {
          name: trimmedName,
          phoneNumber: trimmedPhone,
        },
      })

      const record = created.data ?? created.customer
      const customerId = record?.id ?? created.id ?? Date.now()
      const savedCustomer: CustomerRow = {
        id: customerId,
        name: record?.name ?? trimmedName,
        phoneNumber: record?.phoneNumber ?? trimmedPhone,
        subtitle: record?.phoneNumber ?? trimmedPhone,
      }
      setCustomers((prev) => {
        const next = [
          savedCustomer,
          ...prev.filter((c) => c.id !== customerId && c.phoneNumber !== savedCustomer.phoneNumber),
        ]
        saveRecentCustomers(next)
        return next
      })
      setMobileNumber('')
      setFullName('')
    } catch (err) {
      if (err instanceof ApiError) {
        setFormError(err.message)
      } else {
        setFormError('Could not save customer. Please try again.')
      }
    } finally {
      setSaving(false)
    }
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

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => navigate('/bills')}
            className="inline-flex h-10 items-center justify-center rounded-full bg-white px-5 text-sm font-bold text-ink shadow-sm ring-1 ring-line transition hover:bg-[#f8f8fb]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => navigate('/sales/items', { state: { walkIn: true } })}
            className="inline-flex h-10 items-center gap-2 rounded-full bg-white px-5 text-sm font-bold text-ink shadow-sm ring-1 ring-line transition hover:bg-[#f8f8fb]"
          >
            <UserRound size={16} strokeWidth={2.2} className="text-body" aria-hidden="true" />
            Skip · Walk-in customer
          </button>
        </div>
      </header>

      {/* 3-Step Progress Bar */}
      <div className="grid grid-cols-3 gap-4" role="tablist" aria-label="New bill steps">
        <div className="border-t-[2.5px] border-primary pt-2.5 text-sm font-bold text-primary">
          1 · Customer
        </div>
        <div className="border-t-[2.5px] border-line pt-2.5 text-sm font-medium text-muted">
          2 · Items
        </div>
        <div className="border-t-[2.5px] border-line pt-2.5 text-sm font-medium text-muted">
          3 · Payment
        </div>
      </div>

      {/* Main 2-Column Content */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        {/* Left: Customer Search & Recent List */}
        <section className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-line">
          <label htmlFor="customer-search-input" className="block text-sm font-medium text-muted">
            Who is buying?
          </label>

          <div className="relative mt-2.5">
            <input
              id="customer-search-input"
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Type mobile number or name"
              className="h-12 w-full rounded-xl border-2 border-primary bg-white pr-11 pl-4 text-sm text-ink placeholder:text-muted/75 focus:outline-none"
            />
            <Search
              size={18}
              className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-primary"
              aria-hidden="true"
            />
          </div>

          <div className="mt-5">
            <h2 className="text-xs font-semibold text-muted">Recent</h2>

            {filteredCustomers.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted">
                {customers.length === 0
                  ? 'No recent customers yet. Add a new customer on the right.'
                  : 'No matching customers found.'}
              </p>
            ) : (
              <ul className="mt-2 divide-y divide-line">
                {filteredCustomers.map((customer) => (
                  <li key={customer.id}>
                    <button
                      type="button"
                      onClick={() => handleSelectCustomer(customer)}
                      className="flex w-full items-center justify-between gap-3 py-3.5 text-left transition hover:bg-surface/70"
                    >
                      <div className="flex min-w-0 items-center gap-3.5">
                        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#ECE9FF] text-sm font-bold text-primary">
                          {getInitials(customer.name)}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-[15px] font-bold text-ink">{customer.name}</p>
                          <p className="truncate text-[13px] text-muted">{customer.subtitle}</p>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-3">
                        {customer.badge ? (
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${badgeClassName(
                              customer.badge,
                            )}`}
                          >
                            {customer.badge}
                          </span>
                        ) : null}
                        <ChevronRight size={17} className="text-muted" aria-hidden="true" />
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        {/* Right: New Customer Form & Helper Note */}
        <aside className="flex flex-col gap-4">
          <form
            onSubmit={handleSaveAndContinue}
            className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-line"
          >
            <h2 className="text-[17px] font-extrabold text-ink">New customer</h2>

            <div className="mt-4 flex flex-col gap-3.5">
              <div>
                <label
                  htmlFor="new-customer-mobile"
                  className="block text-[13px] font-semibold text-body"
                >
                  Mobile number
                </label>
                <input
                  id="new-customer-mobile"
                  type="tel"
                  value={mobileNumber}
                  onChange={(e) => setMobileNumber(e.target.value)}
                  placeholder="98XXX XXXXX"
                  className="mt-1.5 h-11 w-full rounded-xl border border-line bg-white px-3.5 text-sm text-ink placeholder:text-muted/70 focus:border-primary focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="new-customer-name"
                  className="block text-[13px] font-semibold text-body"
                >
                  Full name
                </label>
                <input
                  id="new-customer-name"
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Name on the bill"
                  className="mt-1.5 h-11 w-full rounded-xl border border-line bg-white px-3.5 text-sm text-ink placeholder:text-muted/70 focus:border-primary focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-between pt-1">
                <span className="text-[13px] font-semibold text-ink">WhatsApp on same number</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={whatsappSame}
                  aria-label="WhatsApp on same number"
                  onClick={() => setWhatsappSame((prev) => !prev)}
                  className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                    whatsappSame ? 'bg-[#0F8A4B]' : 'bg-[#D5D3E0]'
                  }`}
                >
                  <span
                    className={`inline-block size-5.5 rounded-full bg-white shadow-sm transition-transform ${
                      whatsappSame ? 'translate-x-5.5' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            </div>

            {formError ? (
              <p className="mt-3 text-xs font-semibold text-danger">{formError}</p>
            ) : null}

            <button
              type="submit"
              disabled={saving}
              className="mt-5 inline-flex h-11 w-full items-center justify-center rounded-full bg-primary px-5 text-sm font-bold text-white shadow-[0_6px_16px_rgba(91,75,255,0.3)] transition hover:opacity-95 disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save and continue'}
            </button>
          </form>

          <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-line">
            <h2 className="text-[17px] font-extrabold text-ink">This bill</h2>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted">
              Pick a customer first. Their approved discounts, holds and quotes come into the bill
              by themselves.
            </p>
          </div>
        </aside>
      </div>
    </div>
  )
}
