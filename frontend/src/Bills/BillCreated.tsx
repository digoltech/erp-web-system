import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Check, Home, MessageCircle, Plus, Printer } from 'lucide-react'

interface BillCreatedProps {
  billNumber: string
  customerName: string
  customerPhone?: string
  itemSummary: string
  stockSummary?: string
  total: number
  paymentMethodLabel: string
  onNewBill?: () => void
  onGoHome?: () => void
}

const CURRENCY = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
})

export default function BillCreated({
  billNumber,
  customerName,
  customerPhone,
  itemSummary,
  stockSummary,
  total,
  paymentMethodLabel,
  onNewBill,
  onGoHome,
}: BillCreatedProps) {
  const navigate = useNavigate()
  const [whatsAppSent, setWhatsAppSent] = useState(false)

  const handleSendWhatsApp = () => {
    const cleanPhone = (customerPhone ?? '').replace(/\D/g, '')
    const message = encodeURIComponent(
      `Hi ${customerName}, thank you for shopping at Talk Time Mobile! Bill ${billNumber} for ${itemSummary} (${CURRENCY.format(total)} via ${paymentMethodLabel}) has been generated.`,
    )
    if (cleanPhone.length >= 10) {
      window.open(`https://wa.me/${cleanPhone}?text=${message}`, '_blank', 'noopener,noreferrer')
    }
    setWhatsAppSent(true)
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#15131F]/35 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bill-created-title"
    >
      <div className="w-full max-w-[420px] rounded-3xl bg-white p-7 shadow-2xl ring-1 ring-line">
        {/* Success Icon */}
        <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-success-soft text-success">
          <Check size={22} strokeWidth={2.5} aria-hidden="true" />
        </div>

        {/* Title & Subtitle */}
        <h2
          id="bill-created-title"
          className="mt-4 text-center text-xl font-extrabold tracking-tight text-ink"
        >
          Bill created
        </h2>
        <p className="mt-1 text-center text-sm text-muted">
          {CURRENCY.format(total)} received by {paymentMethodLabel}
        </p>

        {/* Bill Summary Rows */}
        <dl className="mt-5 divide-y divide-line border-t border-b border-line">
          <div className="flex items-center justify-between gap-3 py-3">
            <dt className="text-[13px] text-muted">Bill no.</dt>
            <dd className="text-[13.5px] font-bold text-ink">{billNumber}</dd>
          </div>

          <div className="flex items-center justify-between gap-3 py-3">
            <dt className="text-[13px] text-muted">Customer</dt>
            <dd className="truncate text-[13.5px] font-bold text-ink">{customerName}</dd>
          </div>

          <div className="flex items-center justify-between gap-3 py-3">
            <dt className="text-[13px] text-muted">Phone</dt>
            <dd className="truncate text-[13.5px] font-bold text-ink">{itemSummary}</dd>
          </div>

          {stockSummary ? (
            <div className="flex items-center justify-between gap-3 py-3">
              <dt className="text-[13px] text-muted">Stock</dt>
              <dd className="text-[13.5px] font-bold text-ink">{stockSummary}</dd>
            </div>
          ) : null}
        </dl>

        {/* Primary CTA: Send bill on WhatsApp */}
        <button
          type="button"
          onClick={handleSendWhatsApp}
          className="mt-5 inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-primary px-5 text-sm font-bold text-white shadow-[0_6px_16px_rgba(91,75,255,0.3)] transition hover:opacity-95"
        >
          <MessageCircle size={17} aria-hidden="true" />
          {whatsAppSent ? 'Bill sent on WhatsApp' : 'Send bill on WhatsApp'}
        </button>

        {/* Secondary Actions */}
        <div className="mt-3 grid grid-cols-3 gap-2.5">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-white px-3 text-xs font-bold text-ink ring-1 ring-line transition hover:bg-[#f8f8fb]"
          >
            <Printer size={14} aria-hidden="true" />
            Print
          </button>

          <button
            type="button"
            onClick={() => (onNewBill ? onNewBill() : navigate('/sales/new'))}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-white px-3 text-xs font-bold text-ink ring-1 ring-line transition hover:bg-[#f8f8fb]"
          >
            <Plus size={14} strokeWidth={2.4} aria-hidden="true" />
            New bill
          </button>

          <button
            type="button"
            onClick={() => (onGoHome ? onGoHome() : navigate('/'))}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-white px-3 text-xs font-bold text-ink ring-1 ring-line transition hover:bg-[#f8f8fb]"
          >
            <Home size={14} aria-hidden="true" />
            Go home
          </button>
        </div>
      </div>
    </div>
  )
}
