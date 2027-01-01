import { useState } from 'react'
import { Banknote, CreditCard, Info, QrCode, Search, X } from 'lucide-react'

import { ApiError, api } from '@/lib/api'

export type PaymentMethod = 'CASH' | 'UPI' | 'CARD'

export interface EditableBill {
  id: number
  billNo: string
  customerName: string
  amount: number
  paymentMethod: PaymentMethod
}

interface EditBillProps {
  bill: EditableBill
  onClose: () => void
  onSave: (updated: {
    customerName: string
    amount: number
    paymentMethod: PaymentMethod
    reason: string
  }) => void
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

function parseAmount(value: string): number {
  const cleaned = value.replace(/[^\d]/g, '')
  const parsed = Number(cleaned)
  return Number.isFinite(parsed) ? parsed : 0
}

export default function EditBill({ bill, onClose, onSave }: EditBillProps) {
  const [customerName, setCustomerName] = useState(bill.customerName)
  const [salePrice, setSalePrice] = useState(() => bill.amount.toLocaleString('en-IN'))
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(bill.paymentMethod)
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    const trimmedCustomer = customerName.trim()
    const parsedAmount = parseAmount(salePrice)

    if (!trimmedCustomer) {
      setError('Customer name is required.')
      return
    }
    if (parsedAmount <= 0) {
      setError('Sale price must be greater than 0.')
      return
    }

    const token = readToken()
    const isDatabaseId = Number.isInteger(bill.id) && bill.id > 0 && bill.id <= 2147483647
    if (token && isDatabaseId) {
      setSaving(true)
      try {
        await api(`/sales/${bill.id}`, {
          method: 'PATCH',
          token,
          body: {
            totalPrice: parsedAmount,
            paymentMethod,
          },
        })
      } catch (err) {
        if (
          err instanceof ApiError &&
          err.status >= 400 &&
          err.status < 500 &&
          err.status !== 404
        ) {
          setError(err.message)
          setSaving(false)
          return
        }
      } finally {
        setSaving(false)
      }
    }

    onSave({
      customerName: trimmedCustomer,
      amount: parsedAmount,
      paymentMethod,
      reason: reason.trim(),
    })
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#15131F]/35 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-bill-title"
    >
      <div className="flex h-full w-full max-w-[420px] flex-col justify-between overflow-y-auto bg-white p-6 shadow-2xl">
        <div>
          {/* Drawer Header */}
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 id="edit-bill-title" className="text-xl font-extrabold tracking-tight text-ink">
                Edit bill
              </h2>
              <p className="mt-0.5 text-xs font-medium text-muted">{bill.billNo}</p>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close edit bill"
              className="flex size-9 items-center justify-center rounded-full text-muted transition hover:bg-surface hover:text-ink"
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>

          {/* Audit Notice */}
          <div className="mt-4 flex items-start gap-2.5 rounded-2xl bg-[#F4F2FF] p-3.5 text-xs leading-relaxed text-body">
            <Info size={16} className="mt-0.5 shrink-0 text-primary" aria-hidden="true" />
            <p>Changes are saved in the history. Manager can see who changed what.</p>
          </div>

          {/* Edit Form */}
          <form id="edit-bill-form" onSubmit={handleSubmit} className="mt-5 flex flex-col gap-4">
            <div>
              <label
                htmlFor="edit-bill-customer"
                className="block text-[13px] font-semibold text-body"
              >
                Customer
              </label>
              <div className="relative mt-1.5">
                <input
                  id="edit-bill-customer"
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="h-11 w-full rounded-xl border border-line bg-white pr-10 pl-3.5 text-sm text-ink focus:border-primary focus:outline-none"
                />
                <Search
                  size={16}
                  className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-primary"
                  aria-hidden="true"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="edit-bill-price"
                className="block text-[13px] font-semibold text-body"
              >
                Sale price
              </label>
              <div className="relative mt-1.5">
                <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-sm text-muted">
                  ₹
                </span>
                <input
                  id="edit-bill-price"
                  type="text"
                  value={salePrice}
                  onChange={(e) => setSalePrice(e.target.value)}
                  className="h-11 w-full rounded-xl border border-line bg-white pr-3.5 pl-8 text-sm text-ink focus:border-primary focus:outline-none"
                />
              </div>
            </div>

            <div>
              <span className="block text-[13px] font-semibold text-body">Payment</span>
              <div className="mt-1.5 grid grid-cols-3 gap-2.5">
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
                      className={`flex h-16 flex-col items-center justify-center gap-1 rounded-xl transition ${
                        isActive
                          ? 'border-2 border-primary bg-[#F6F5FF] text-primary shadow-sm'
                          : 'border border-line bg-white text-ink hover:bg-[#f8f8fb]'
                      }`}
                    >
                      <Icon size={17} aria-hidden="true" />
                      <span className="text-xs font-bold">{label}</span>
                    </button>
                  )
                })}
              </div>
            </div>

            <div>
              <label
                htmlFor="edit-bill-reason"
                className="block text-[13px] font-semibold text-body"
              >
                Why are you changing it?
              </label>
              <textarea
                id="edit-bill-reason"
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Customer paid cash, not UPI"
                className="mt-1.5 w-full rounded-xl border border-line bg-white p-3.5 text-sm text-ink placeholder:text-muted/70 focus:border-primary focus:outline-none"
              />
            </div>

            {error ? <p className="text-xs font-semibold text-danger">{error}</p> : null}
          </form>
        </div>

        {/* Footer Buttons */}
        <div className="mt-6 flex items-center justify-end gap-2.5 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-10 items-center justify-center rounded-full bg-white px-5 text-sm font-bold text-ink ring-1 ring-line transition hover:bg-[#f8f8fb]"
          >
            Cancel
          </button>

          <button
            type="submit"
            form="edit-bill-form"
            disabled={saving}
            className="inline-flex h-10 items-center justify-center rounded-full bg-primary px-5 text-sm font-bold text-white shadow-[0_6px_16px_rgba(91,75,255,0.3)] transition hover:opacity-95 disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Save changes'}
          </button>
        </div>
      </div>
    </div>
  )
}
