import { useMemo, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { Banknote, Check, CreditCard, MessageCircle, Printer, QrCode } from 'lucide-react'

import BillCreated from '@/Bills/BillCreated'
import { ApiError, api } from '@/lib/api'

type PaymentMethod = 'CASH' | 'UPI' | 'CARD'
type ItemCategory = 'new' | 'old' | 'accessory'

interface SelectedCustomer {
  id: number
  name: string
  phoneNumber: string
  subtitle?: string
}

interface BillItem {
  key: string
  id: number
  variantId?: number
  category: ItemCategory
  title: string
  spec: string
  meta?: string
  price: number
  stock?: number
}

const CURRENCY = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
})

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

function paymentLabel(method: PaymentMethod): string {
  switch (method) {
    case 'CASH':
      return 'Cash'
    case 'UPI':
      return 'UPI'
    case 'CARD':
      return 'Card'
  }
}

export default function Newbill3Payment() {
  const navigate = useNavigate()
  const location = useLocation()
  const locationState = (location.state ?? {}) as {
    customer?: SelectedCustomer
    items?: BillItem[]
    discountAmount?: number
    total?: number
  }

  const customer: SelectedCustomer = locationState.customer ?? {
    id: 0,
    name: 'Walk-in customer',
    phoneNumber: '',
    subtitle: 'Walk-in bill',
  }

  const items = useMemo(() => locationState.items ?? [], [locationState.items])
  const discountAmount = locationState.discountAmount ?? 0

  const subtotal = useMemo(() => items.reduce((sum, item) => sum + item.price, 0), [items])
  const total = locationState.total ?? Math.max(0, subtotal - discountAmount)

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('UPI')
  const [upiId, setUpiId] = useState('')
  const [cardLast4, setCardLast4] = useState('')
  const [amountReceived, setAmountReceived] = useState(() =>
    total > 0 ? total.toLocaleString('en-IN') : '',
  )
  const [sendWhatsApp, setSendWhatsApp] = useState(true)
  const [printAfterSave, setPrintAfterSave] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [createdBillNumber, setCreatedBillNumber] = useState<string | null>(null)
  const [createdSaleId, setCreatedSaleId] = useState<number | undefined>(undefined)

  const getNextSequentialNumber = () => {
    const year = new Date().getFullYear()
    const prefix = `BL-${year}-`
    try {
      const existingRaw = window.localStorage.getItem('talktime.createdBills')
      const existing = existingRaw ? (JSON.parse(existingRaw) as Array<{ billNo?: string }>) : []
      let maxSeq = 0
      if (Array.isArray(existing)) {
        for (const row of existing) {
          if (typeof row?.billNo === 'string' && row.billNo.startsWith(prefix)) {
            const num = Number.parseInt(row.billNo.slice(prefix.length), 10)
            if (Number.isFinite(num) && num > maxSeq) maxSeq = num
          }
        }
      }
      return `${prefix}${String(maxSeq + 1).padStart(4, '0')}`
    } catch {
      return `${prefix}0001`
    }
  }

  const persistCreatedBill = (billNo: string, realSaleId?: number) => {
    try {
      const existingRaw = window.localStorage.getItem('talktime.createdBills')
      const existing = existingRaw ? (JSON.parse(existingRaw) as unknown[]) : []
      const firstItem = items[0]
      const itemCategory =
        firstItem?.category === 'old'
          ? 'OLD_PHONE'
          : firstItem?.category === 'accessory'
            ? 'OTHER_INVENTORY'
            : 'NEW_PHONE'
      const newEntry = {
        id: realSaleId ?? Date.now(),
        billNo,
        customerName: customer.name || 'Walk-in',
        customerPhone: customer.phoneNumber || 'No number',
        isWalkIn: !customer.phoneNumber,
        itemName:
          items.length === 0
            ? 'Walk-in bill'
            : items.length === 1
              ? items[0].title.split(' · ')[0]
              : `${items[0].title.split(' · ')[0]} + ${items.length - 1} more`,
        itemCategory,
        paymentMethod,
        soldBy: 'Ravi',
        timeLabel: new Date().toLocaleTimeString('en-IN', {
          hour: 'numeric',
          minute: '2-digit',
        }),
        dateGroup: 'today',
        status: 'COMPLETED',
        amount: total,
        discountAmount,
      }
      const next = Array.isArray(existing) ? [newEntry, ...existing] : [newEntry]
      window.localStorage.setItem('talktime.createdBills', JSON.stringify(next))
    } catch {
      // ignore storage errors
    }
  }

  const handleCompletePayment = async () => {
    setError(null)

    const token = readToken()
    if (
      !token ||
      items.length === 0 ||
      !customer.id ||
      items.some((i) => i.key.startsWith('dummy-'))
    ) {
      if (printAfterSave) {
        window.print()
      }
      const billNo = getNextSequentialNumber()
      persistCreatedBill(billNo)
      setCreatedSaleId(undefined)
      setCreatedBillNumber(billNo)
      return
    }

    setSubmitting(true)
    try {
      let lastSaleId: number | undefined
      for (const item of items) {
        const endpoint =
          item.category === 'old'
            ? '/sales/old-phone'
            : item.category === 'accessory'
              ? '/sales/other-inventory'
              : '/sales/new-phone'

        const created = await api<{ sale?: { id?: number }; data?: { id?: number } }>(endpoint, {
          method: 'POST',
          token,
          body: {
            customerId: customer.id,
            inventoryId: item.id,
            phoneVariantId: item.variantId,
            quantity: 1,
            paymentMethod,
            upiId: paymentMethod === 'UPI' && upiId.trim() ? upiId.trim() : undefined,
          },
        })
        lastSaleId = created.sale?.id ?? created.data?.id ?? lastSaleId
      }

      if (printAfterSave) {
        window.print()
      }
      const year = new Date().getFullYear()
      const billNo = lastSaleId
        ? `BL-${year}-${String(lastSaleId).padStart(4, '0')}`
        : getNextSequentialNumber()
      persistCreatedBill(billNo, lastSaleId)
      setCreatedSaleId(lastSaleId)
      setCreatedBillNumber(billNo)
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message)
      } else {
        setError('Could not complete payment. Please try again.')
      }
    } finally {
      setSubmitting(false)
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

        <button
          type="button"
          onClick={() => navigate('/sales/items', { state: { customer } })}
          className="inline-flex h-10 items-center justify-center rounded-full bg-white px-5 text-sm font-bold text-ink shadow-sm ring-1 ring-line transition hover:bg-[#f8f8fb]"
        >
          Back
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
        <div className="border-t-[2.5px] border-primary pt-2.5 text-sm font-bold text-primary">
          3 · Payment
        </div>
      </div>

      {error ? (
        <div className="rounded-xl bg-danger-soft px-4 py-3 text-sm font-semibold text-danger">
          {error}
        </div>
      ) : null}

      {/* Main 2-Column Content */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        {/* Left Column */}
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

          {/* Payment Card */}
          <section className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-line">
            <h2 className="text-[17px] font-extrabold text-ink">Payment</h2>
            <p className="mt-3 text-[13px] font-medium text-muted">How did they pay?</p>

            {/* Payment Method Selector */}
            <div className="mt-2.5 grid grid-cols-3 gap-3">
              {(
                [
                  { id: 'CASH', label: 'Cash', Icon: Banknote },
                  { id: 'UPI', label: 'UPI', Icon: QrCode },
                  { id: 'CARD', label: 'Card', Icon: CreditCard },
                ] as const
              ).map(({ id, label, Icon }) => {
                const isActive = paymentMethod === id
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setPaymentMethod(id)}
                    className={`flex h-20 flex-col items-center justify-center gap-1.5 rounded-xl transition ${
                      isActive
                        ? 'border-2 border-primary bg-[#F6F5FF] text-primary shadow-sm'
                        : 'border border-line bg-white text-ink hover:bg-[#f8f8fb]'
                    }`}
                  >
                    <Icon size={20} strokeWidth={2} aria-hidden="true" />
                    <span className="text-sm font-bold">{label}</span>
                  </button>
                )
              })}
            </div>

            {/* Payment Input Fields */}
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              {paymentMethod === 'UPI' ? (
                <div>
                  <label
                    htmlFor="payment-upi-id"
                    className="block text-[13px] font-medium text-muted"
                  >
                    UPI ID or mobile (optional)
                  </label>
                  <input
                    id="payment-upi-id"
                    type="text"
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    placeholder="rahul@okaxis"
                    className="mt-1.5 h-11 w-full rounded-xl border border-line bg-white px-3.5 text-sm text-ink placeholder:text-muted/70 focus:border-primary focus:outline-none"
                  />
                </div>
              ) : paymentMethod === 'CARD' ? (
                <div>
                  <label
                    htmlFor="payment-card-last4"
                    className="block text-[13px] font-medium text-muted"
                  >
                    Card last 4 digits (optional)
                  </label>
                  <input
                    id="payment-card-last4"
                    type="text"
                    maxLength={4}
                    value={cardLast4}
                    onChange={(e) => setCardLast4(e.target.value)}
                    placeholder="4242"
                    className="mt-1.5 h-11 w-full rounded-xl border border-line bg-white px-3.5 text-sm text-ink placeholder:text-muted/70 focus:border-primary focus:outline-none"
                  />
                </div>
              ) : null}

              <div className={paymentMethod === 'CASH' ? 'sm:col-span-2' : ''}>
                <label
                  htmlFor="payment-amount-received"
                  className="block text-[13px] font-medium text-muted"
                >
                  Amount received
                </label>
                <div className="relative mt-1.5">
                  <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-sm text-muted">
                    ₹
                  </span>
                  <input
                    id="payment-amount-received"
                    type="text"
                    value={amountReceived}
                    onChange={(e) => setAmountReceived(e.target.value)}
                    placeholder={total > 0 ? total.toLocaleString('en-IN') : '0'}
                    className="h-11 w-full rounded-xl border border-line bg-white pr-3.5 pl-8 text-sm text-ink placeholder:text-muted/70 focus:border-primary focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Post-payment Toggles */}
            <div className="mt-5 flex flex-col gap-4 border-t border-line pt-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-success-soft text-success">
                    <MessageCircle size={18} aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-[13.5px] font-bold text-ink">Send bill on WhatsApp</p>
                    <p className="text-xs text-muted">
                      {customer.phoneNumber ? `To ${customer.phoneNumber}` : 'To customer number'}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={sendWhatsApp}
                  aria-label="Send bill on WhatsApp"
                  onClick={() => setSendWhatsApp((prev) => !prev)}
                  className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                    sendWhatsApp ? 'bg-[#0F8A4B]' : 'bg-[#D5D3E0]'
                  }`}
                >
                  <span
                    className={`inline-block size-5.5 rounded-full bg-white shadow-sm transition-transform ${
                      sendWhatsApp ? 'translate-x-5.5' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#F5F4FA] text-body">
                    <Printer size={18} aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-[13.5px] font-bold text-ink">Print bill after saving</p>
                    <p className="text-xs text-muted">Counter printer</p>
                  </div>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={printAfterSave}
                  aria-label="Print bill after saving"
                  onClick={() => setPrintAfterSave((prev) => !prev)}
                  className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                    printAfterSave ? 'bg-[#0F8A4B]' : 'bg-[#D5D3E0]'
                  }`}
                >
                  <span
                    className={`inline-block size-5.5 rounded-full bg-white shadow-sm transition-transform ${
                      printAfterSave ? 'translate-x-5.5' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            </div>
          </section>
        </div>

        {/* Right Column: This Bill Summary */}
        <aside className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-line">
          <h2 className="text-[17px] font-extrabold text-ink">This bill</h2>

          {items.length === 0 ? (
            <p className="mt-3 text-sm text-muted">No items selected.</p>
          ) : (
            <ul className="mt-3.5 flex flex-col gap-3">
              {items.map((item) => (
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
                <p className="text-xs font-medium text-success">Approved by manager</p>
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
            disabled={submitting}
            onClick={handleCompletePayment}
            className="mt-4 inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-primary px-5 text-sm font-bold text-white shadow-[0_6px_16px_rgba(91,75,255,0.3)] transition hover:opacity-95 disabled:opacity-60"
          >
            <Check size={16} strokeWidth={2.5} aria-hidden="true" />
            {submitting
              ? 'Saving...'
              : `Received ${CURRENCY.format(total)} by ${paymentLabel(paymentMethod)}`}
          </button>
        </aside>
      </div>

      {createdBillNumber ? (
        <BillCreated
          saleId={createdSaleId}
          billNumber={createdBillNumber}
          customerName={customer.name}
          customerPhone={customer.phoneNumber}
          itemSummary={
            items.length === 0
              ? 'Walk-in bill'
              : items.length === 1
                ? items[0].title
                : `${items[0].title} + ${items.length - 1} more`
          }
          stockSummary={
            items[0]?.stock !== undefined
              ? `${items[0].stock} → ${Math.max(0, items[0].stock - 1)} left`
              : undefined
          }
          total={total}
          discountAmount={discountAmount}
          paymentMethod={paymentMethod}
          paymentMethodLabel={paymentLabel(paymentMethod)}
        />
      ) : null}
    </div>
  )
}
