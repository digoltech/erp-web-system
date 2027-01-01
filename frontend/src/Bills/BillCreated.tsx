import { Check, Download, Home, Plus, Printer } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'

import { downloadBillPdf } from '@/Bills/PrintableBill'
import { api } from '@/lib/api'

interface BillCreatedProps {
  saleId?: number
  billNumber: string
  customerName: string
  customerPhone?: string
  itemSummary: string
  stockSummary?: string
  total: number
  discountAmount?: number
  paymentMethod?: 'CASH' | 'UPI' | 'CARD'
  paymentMethodLabel: string
  soldBy?: string
  onNewBill?: () => void
  onGoHome?: () => void
}

const CURRENCY = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
})

function WhatsAppIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" className="shrink-0">
      <circle cx="12" cy="12" r="11" fill="#25D366" />
      <path
        fill="#fff"
        d="M16.8 14.3c-.3-.1-1.6-.8-1.9-.9-.2-.1-.4-.1-.6.1-.2.3-.7.9-.8 1-.2.2-.3.2-.6.1-.3-.1-1.1-.4-2.2-1.4-.8-.7-1.4-1.6-1.5-1.9-.2-.3 0-.4.1-.6.1-.1.3-.3.4-.5.1-.1.2-.3.3-.4.1-.2 0-.3 0-.5-.1-.1-.6-1.5-.8-2-.2-.5-.4-.4-.6-.4h-.5c-.2 0-.5.1-.7.3-.2.3-1 1-1 2.4s1 2.8 1.2 3c.1.2 2 3.1 4.9 4.3.7.3 1.2.5 1.7.6.7.2 1.3.2 1.8.1.6-.1 1.6-.7 1.9-1.3.2-.6.2-1.2.2-1.3-.1-.1-.3-.2-.6-.3Z"
      />
    </svg>
  )
}

export default function BillCreated({
  saleId,
  billNumber,
  customerName,
  customerPhone,
  itemSummary,
  stockSummary,
  total,
  discountAmount = 0,
  paymentMethod = 'UPI',
  paymentMethodLabel,
  soldBy = 'Staff',
  onNewBill,
  onGoHome,
}: BillCreatedProps) {
  const navigate = useNavigate()
  const [whatsAppSent, setWhatsAppSent] = useState(false)

  const handleSendWhatsApp = async () => {
    const token =
      window.localStorage.getItem('talktime.accessToken') ??
      window.sessionStorage.getItem('talktime.accessToken')

    if (token) {
      try {
        const res = await api<{ data?: { whatsappUrl?: string } }>(
          `/sales/${saleId ?? 0}/whatsapp-link`,
          {
            method: 'POST',
            token,
            body: {
              billNo: billNumber,
              customerName,
              customerPhone: customerPhone || '',
              itemName: itemSummary,
              amount: total,
              paymentMethod,
              soldBy,
              timeLabel: new Date().toLocaleDateString('en-IN', {
                day: 'numeric',
                month: 'short',
                year: 'numeric',
              }),
            },
          },
        )
        if (res.data?.whatsappUrl) {
          window.open(res.data.whatsappUrl, '_blank', 'noopener,noreferrer')
          setWhatsAppSent(true)
          return
        }
      } catch {
        // Fallback to direct WhatsApp link below
      }
    }

    const cleanPhone = (customerPhone ?? '').replace(/\D/g, '')
    const message = encodeURIComponent(
      `Hi ${customerName}, thank you for shopping at ERP SYS! Bill ${billNumber} for ${itemSummary} (${CURRENCY.format(total)} via ${paymentMethodLabel}) has been generated.`,
    )
    const waUrl =
      cleanPhone.length >= 10
        ? `https://wa.me/${cleanPhone}?text=${message}`
        : `https://wa.me/?text=${message}`
    window.open(waUrl, '_blank', 'noopener,noreferrer')
    setWhatsAppSent(true)
  }

  const handleDownload = () => {
    downloadBillPdf({
      id: saleId ?? 0,
      billNo: billNumber,
      customerName,
      customerPhone: customerPhone || 'No number',
      itemName: itemSummary,
      paymentMethod,
      soldBy,
      timeLabel: new Date().toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      }),
      amount: total,
      discountAmount,
    })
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
          <WhatsAppIcon />
          {whatsAppSent ? 'Bill sent on WhatsApp' : 'Send bill on WhatsApp'}
        </button>

        {/* Secondary Actions */}
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-white px-3 text-xs font-bold text-ink ring-1 ring-line transition hover:bg-surface"
          >
            <Download size={14} aria-hidden="true" />
            Download
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-white px-3 text-xs font-bold text-ink ring-1 ring-line transition hover:bg-surface"
          >
            <Printer size={14} aria-hidden="true" />
            Print
          </button>

          <button
            type="button"
            onClick={() => (onNewBill ? onNewBill() : navigate('/sales/new'))}
            className="inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-white px-3 text-xs font-bold text-ink ring-1 ring-line transition hover:bg-surface"
          >
            <Plus size={14} strokeWidth={2.4} aria-hidden="true" />
            New bill
          </button>

          <button
            type="button"
            onClick={() => (onGoHome ? onGoHome() : navigate('/'))}
            className="inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-white px-3 text-xs font-bold text-ink ring-1 ring-line transition hover:bg-surface"
          >
            <Home size={14} aria-hidden="true" />
            Go home
          </button>
        </div>
      </div>
    </div>
  )
}
