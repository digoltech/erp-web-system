import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import {
  ChevronRight,
  Download,
  Info,
  Pencil,
  Printer,
  Smartphone,
  Tag,
  UserRound,
  X,
} from 'lucide-react'

import EditBill from '@/Bills/EditBill'
import { downloadBillPdf } from '@/Bills/PrintableBill'
import { api } from '@/lib/api'

type PaymentMethod = 'CASH' | 'UPI' | 'CARD'
type BillStatus = 'COMPLETED' | 'EDITED' | 'CANCELLED'

interface BillDetailData {
  id: number
  billNo: string
  customerName: string
  customerPhone: string
  isWalkIn?: boolean
  itemName: string
  paymentMethod: PaymentMethod
  upiId?: string
  soldBy: string
  timeLabel: string
  status: BillStatus
  amount: number
  discountAmount?: number
}

interface SaleByIdApiResponse {
  sale?: {
    id: number
    createdAt: string
    paymentMethod: PaymentMethod
    totalPrice: number
    status: 'COMPLETED' | 'PENDING' | 'CANCELLED'
    inventoryType: 'NEW_PHONE' | 'OLD_PHONE' | 'OTHER_INVENTORY'
    customer?: { name: string; phoneNumber: string } | null
    employee?: { name: string } | null
  }
  data?: {
    id: number
    createdAt: string
    paymentMethod: PaymentMethod
    totalPrice: number
    status: 'COMPLETED' | 'PENDING' | 'CANCELLED'
    inventoryType: 'NEW_PHONE' | 'OLD_PHONE' | 'OTHER_INVENTORY'
    customer?: { name: string; phoneNumber: string } | null
    employee?: { name: string } | null
  }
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

function readLocalBillById(idParam: string | undefined): BillDetailData | null {
  if (!idParam) return null
  try {
    const raw = window.localStorage.getItem('talktime.createdBills')
    if (!raw) return null
    const parsed = JSON.parse(raw) as BillDetailData[]
    if (!Array.isArray(parsed)) return null
    return parsed.find((b) => String(b.id) === idParam || b.billNo === idParam) ?? null
  } catch {
    return null
  }
}

function updateLocalBill(id: number, patch: Partial<BillDetailData>) {
  try {
    const raw = window.localStorage.getItem('talktime.createdBills')
    if (!raw) return
    const parsed = JSON.parse(raw) as BillDetailData[]
    if (!Array.isArray(parsed)) return
    const next = parsed.map((b) => (b.id === id ? { ...b, ...patch } : b))
    window.localStorage.setItem('talktime.createdBills', JSON.stringify(next))
  } catch {
    // ignore storage errors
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

function statusMeta(status: BillStatus) {
  switch (status) {
    case 'CANCELLED':
      return { label: 'Cancelled', className: 'bg-danger-soft text-danger' }
    case 'EDITED':
      return { label: 'Edited', className: 'bg-[#ECE9FF] text-primary' }
    default:
      return { label: 'Paid', className: 'bg-success-soft text-success' }
  }
}

function readUserRole(): string | null {
  try {
    const raw =
      window.localStorage.getItem('talktime.user') ?? window.sessionStorage.getItem('talktime.user')
    if (!raw) return null
    const parsed = JSON.parse(raw) as { role?: unknown }
    return typeof parsed?.role === 'string' ? parsed.role : null
  } catch {
    return null
  }
}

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

export default function BillDetails() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const location = useLocation()
  const locationState = (location.state ?? {}) as { bill?: BillDetailData }

  const [bill, setBill] = useState<BillDetailData | null>(
    () => locationState.bill ?? readLocalBillById(id),
  )
  const [notice, setNotice] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)
  const [editReason, setEditReason] = useState<string | null>(null)
  const [showCancelModal, setShowCancelModal] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const userRole = readUserRole()
  const canCancelBill = userRole === 'ADMIN' || userRole === 'STORE_MANAGER'

  useEffect(() => {
    if (bill || !id) return
    const token = readToken()
    if (!token) return

    let active = true
    api<SaleByIdApiResponse>(`/sales/${id}`, { token })
      .then((res) => {
        if (!active) return
        const sale = res.sale ?? res.data
        if (!sale) return
        setBill({
          id: sale.id,
          billNo: `BL-${new Date(sale.createdAt).getFullYear()}-${String(sale.id).padStart(4, '0')}`,
          customerName: sale.customer?.name ?? 'Walk-in',
          customerPhone: sale.customer?.phoneNumber ?? 'No number',
          isWalkIn: !sale.customer?.name,
          itemName:
            sale.inventoryType === 'OLD_PHONE'
              ? 'Old phone'
              : sale.inventoryType === 'OTHER_INVENTORY'
                ? 'Accessory'
                : 'New phone',
          paymentMethod: sale.paymentMethod,
          soldBy: sale.employee?.name ?? 'Ravi Patel',
          timeLabel: new Date(sale.createdAt).toLocaleTimeString('en-IN', {
            hour: 'numeric',
            minute: '2-digit',
          }),
          status: sale.status === 'CANCELLED' ? 'CANCELLED' : 'COMPLETED',
          amount: sale.totalPrice,
        })
      })
      .catch(() => {
        // ignore missing remote sale
      })

    return () => {
      active = false
    }
  }, [bill, id])

  if (!bill) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl bg-white p-12 text-center shadow-sm ring-1 ring-line">
        <h1 className="text-xl font-extrabold text-ink">Bill not found</h1>
        <p className="mt-1.5 text-sm text-muted">
          This bill may have been removed or is not available yet.
        </p>
        <Link
          to="/sales"
          className="mt-5 inline-flex h-10 items-center justify-center rounded-full bg-primary px-5 text-sm font-bold text-white"
        >
          Back to Bills
        </Link>
      </div>
    )
  }

  const discountAmount = bill.discountAmount ?? 0
  const itemPrice = bill.amount + discountAmount
  const badge = statusMeta(bill.status)

  const handleWhatsApp = async () => {
    const token = readToken()
    if (token) {
      try {
        const res = await api<{ data?: { whatsappUrl?: string } }>(
          `/sales/${bill.id}/whatsapp-link`,
          {
            method: 'POST',
            token,
            body: {
              billNo: bill.billNo,
              customerName: bill.customerName,
              customerPhone: bill.customerPhone,
              itemName: bill.itemName,
              amount: bill.amount,
              paymentMethod: bill.paymentMethod,
              soldBy: bill.soldBy,
              timeLabel: bill.timeLabel,
            },
          },
        )
        if (res.data?.whatsappUrl) {
          window.open(res.data.whatsappUrl, '_blank', 'noopener,noreferrer')
          setNotice('24-hour WhatsApp bill link opened.')
          return
        }
      } catch {
        // Fallback to direct WhatsApp link below
      }
    }

    const cleanPhone = bill.customerPhone.replace(/\D/g, '')
    const text = encodeURIComponent(
      `Hi ${bill.customerName}, your bill ${bill.billNo} for ${bill.itemName} (${CURRENCY.format(bill.amount)} via ${paymentLabel(bill.paymentMethod)}) from ERP SYS.`,
    )
    const waUrl =
      cleanPhone.length >= 10
        ? `https://wa.me/${cleanPhone}?text=${text}`
        : `https://wa.me/?text=${text}`
    window.open(waUrl, '_blank', 'noopener,noreferrer')
    setNotice('Bill shared on WhatsApp.')
  }

  const handleConfirmCancelBill = async () => {
    if (bill.status === 'CANCELLED' || !canCancelBill || cancelling) return
    setCancelling(true)
    const nextBill: BillDetailData = { ...bill, status: 'CANCELLED' }
    setBill(nextBill)
    updateLocalBill(bill.id, { status: 'CANCELLED' })
    setNotice('Bill marked as cancelled.')

    const token = readToken()
    if (token) {
      await api(`/sales/${bill.id}`, { method: 'DELETE', token }).catch(() => {
        // Local status already updated
      })
    }
    setCancelling(false)
    setShowCancelModal(false)
  }

  const handleDownloadBill = () => {
    downloadBillPdf(bill)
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
            <Link to="/sales" className="hover:text-ink">
              Bills
            </Link>
            <span aria-hidden="true">&gt;</span>
            <span className="text-body">{bill.billNo}</span>
          </nav>

          <div className="mt-1 flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-extrabold tracking-tight text-ink md:text-[28px]">
              {bill.billNo}
            </h1>
            <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${badge.className}`}>
              {badge.label}
            </span>
          </div>

          <p className="mt-0.5 text-sm text-muted">{bill.timeLabel} · Main Store</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleWhatsApp}
            className="inline-flex h-10 items-center gap-1.5 rounded-full bg-white px-4 text-xs font-bold text-ink shadow-sm ring-1 ring-line transition hover:bg-[#f8f8fb]"
          >
            <WhatsAppIcon />
            WhatsApp
          </button>

          <button
            type="button"
            onClick={() => navigate(`/sales/${bill.id}/print`, { state: { bill } })}
            className="inline-flex h-10 items-center gap-1.5 rounded-full bg-white px-4 text-xs font-bold text-ink shadow-sm ring-1 ring-line transition hover:bg-[#f8f8fb]"
          >
            <Printer size={15} aria-hidden="true" />
            Print
          </button>

          <button
            type="button"
            onClick={handleDownloadBill}
            className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full bg-white px-4 text-xs font-bold text-ink shadow-sm ring-1 ring-line transition hover:bg-surface"
          >
            <Download size={15} aria-hidden="true" />
            Download
          </button>

          <button
            type="button"
            onClick={() => setEditing(true)}
            className="inline-flex h-10 items-center gap-1.5 rounded-full bg-white px-4 text-xs font-bold text-ink shadow-sm ring-1 ring-line transition hover:bg-[#f8f8fb]"
          >
            <Pencil size={14} aria-hidden="true" />
            Edit
          </button>

          {canCancelBill && (
            <button
              type="button"
              disabled={bill.status === 'CANCELLED'}
              onClick={() => setShowCancelModal(true)}
              className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full bg-danger-soft px-4 text-xs font-bold text-danger transition hover:opacity-90 disabled:opacity-50"
            >
              <X size={15} aria-hidden="true" />
              {bill.status === 'CANCELLED' ? 'Cancelled' : 'Cancel bill'}
            </button>
          )}
        </div>
      </header>

      {showCancelModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cancel-bill-title"
        >
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl ring-1 ring-line">
            <h2 id="cancel-bill-title" className="text-lg font-extrabold text-ink">
              Cancel bill?
            </h2>
            <p className="mt-2 text-sm text-muted">
              Are you sure you want to cancel bill{' '}
              <strong className="text-ink">{bill.billNo}</strong>? This will mark the bill as
              cancelled and restore stock.
            </p>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCancelModal(false)}
                className="inline-flex h-10 cursor-pointer items-center justify-center rounded-full bg-white px-4 text-xs font-bold text-ink ring-1 ring-line hover:bg-surface"
              >
                Keep bill
              </button>
              <button
                type="button"
                disabled={cancelling}
                onClick={handleConfirmCancelBill}
                className="inline-flex h-10 cursor-pointer items-center justify-center rounded-full bg-danger px-4 text-xs font-bold text-white transition hover:opacity-90 disabled:opacity-60"
              >
                {cancelling ? 'Cancelling…' : 'Yes, cancel bill'}
              </button>
            </div>
          </div>
        </div>
      )}

      {notice ? (
        <div className="rounded-xl bg-[#F4F2FF] px-4 py-2.5 text-sm font-semibold text-primary">
          {notice}
        </div>
      ) : null}

      {/* Main 2-Column Content */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
        {/* Left Column */}
        <div className="flex flex-col gap-4">
          {/* Items Card */}
          <section className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-line">
            <h2 className="text-[17px] font-extrabold text-ink">Items</h2>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-line text-xs font-medium text-muted">
                    <th className="pb-2.5">Item</th>
                    <th className="pb-2.5 text-center">Qty</th>
                    <th className="pb-2.5 text-right">Price</th>
                    <th className="pb-2.5 text-right">Amount</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-line text-sm">
                  <tr>
                    <td className="py-3.5 pr-4">
                      <div className="flex items-center gap-3">
                        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#F5F4FA] text-body">
                          <Smartphone size={18} aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <p className="font-bold text-ink">{bill.itemName}</p>
                          <p className="text-xs text-muted">{bill.billNo}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 text-center font-medium text-body">1</td>
                    <td className="py-3.5 text-right font-bold text-ink">
                      {CURRENCY.format(itemPrice)}
                    </td>
                    <td className="py-3.5 text-right font-bold text-ink">
                      {CURRENCY.format(itemPrice)}
                    </td>
                  </tr>

                  {discountAmount > 0 ? (
                    <tr>
                      <td className="py-3.5 pr-4" colSpan={3}>
                        <div className="flex items-center gap-3">
                          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-success-soft text-success">
                            <Tag size={15} aria-hidden="true" />
                          </span>
                          <div>
                            <p className="font-semibold text-ink">Discount</p>
                            <p className="text-xs text-muted">Approved by manager</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 text-right font-bold text-success">
                        − {CURRENCY.format(discountAmount)}
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>

            <div className="mt-2 flex items-center justify-between border-t border-line pt-3.5">
              <span className="text-sm font-bold text-ink">Total</span>
              <span className="text-base font-extrabold text-ink">
                {CURRENCY.format(bill.amount)}
              </span>
            </div>
          </section>

          {/* What happened Timeline Card */}
          <section className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-line">
            <h2 className="text-[17px] font-extrabold text-ink">What happened</h2>

            <ul className="mt-4 flex flex-col gap-4">
              <li className="flex items-start gap-3">
                <span className="mt-1.5 size-2.5 shrink-0 rounded-full bg-primary" />
                <div>
                  <p className="text-sm font-bold text-ink">Bill created</p>
                  <p className="text-xs text-muted">
                    {bill.soldBy} · {bill.timeLabel}
                  </p>
                </div>
              </li>

              <li className="flex items-start gap-3">
                <span className="mt-1.5 size-2.5 shrink-0 rounded-full bg-primary" />
                <div>
                  <p className="text-sm font-bold text-ink">Sent on WhatsApp</p>
                  <p className="text-xs text-muted">Delivered {bill.timeLabel}</p>
                </div>
              </li>

              {discountAmount > 0 ? (
                <li className="flex items-start gap-3">
                  <span className="mt-1.5 size-2.5 shrink-0 rounded-full bg-primary" />
                  <div>
                    <p className="text-sm font-bold text-ink">Discount approved</p>
                    <p className="text-xs text-muted">
                      Manager · {CURRENCY.format(discountAmount)} off
                    </p>
                  </div>
                </li>
              ) : null}

              {bill.status === 'EDITED' ? (
                <li className="flex items-start gap-3">
                  <span className="mt-1.5 size-2.5 shrink-0 rounded-full bg-primary" />
                  <div>
                    <p className="text-sm font-bold text-ink">Bill edited</p>
                    <p className="text-xs text-muted">{editReason || 'Updated bill details'}</p>
                  </div>
                </li>
              ) : null}

              {bill.status === 'CANCELLED' ? (
                <li className="flex items-start gap-3">
                  <span className="mt-1.5 size-2.5 shrink-0 rounded-full bg-danger" />
                  <div>
                    <p className="text-sm font-bold text-danger">Bill cancelled</p>
                    <p className="text-xs text-muted">Marked cancelled</p>
                  </div>
                </li>
              ) : null}
            </ul>
          </section>
        </div>

        {/* Right Column */}
        <aside className="flex flex-col gap-4">
          {/* Customer Card */}
          <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-line">
            <h2 className="text-[17px] font-extrabold text-ink">Customer</h2>

            <div className="mt-3.5 flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <span
                  className={`flex size-10 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                    bill.isWalkIn ? 'bg-[#F5F4FA] text-muted' : 'bg-[#ECE9FF] text-primary'
                  }`}
                >
                  {bill.isWalkIn ? (
                    <UserRound size={16} aria-hidden="true" />
                  ) : (
                    getInitials(bill.customerName)
                  )}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-ink">{bill.customerName}</p>
                  <p className="truncate text-xs text-muted">{bill.customerPhone}</p>
                </div>
              </div>
              <ChevronRight size={16} className="shrink-0 text-muted" aria-hidden="true" />
            </div>

            <dl className="mt-4 space-y-2.5 border-t border-line pt-3.5 text-sm">
              <div className="flex items-center justify-between">
                <dt className="text-muted">Bills</dt>
                <dd className="font-bold text-ink">1</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-muted">Spent</dt>
                <dd className="font-bold text-ink">{CURRENCY.format(bill.amount)}</dd>
              </div>
            </dl>
          </div>

          {/* Payment Card */}
          <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-line">
            <h2 className="text-[17px] font-extrabold text-ink">Payment</h2>

            <dl className="mt-3.5 space-y-2.5 text-sm">
              <div className="flex items-center justify-between">
                <dt className="text-muted">Paid by</dt>
                <dd className="font-bold text-ink">{paymentLabel(bill.paymentMethod)}</dd>
              </div>
              {bill.paymentMethod === 'UPI' && bill.upiId ? (
                <div className="flex items-center justify-between">
                  <dt className="text-muted">UPI ID</dt>
                  <dd className="font-bold text-ink">{bill.upiId}</dd>
                </div>
              ) : null}
              <div className="flex items-center justify-between">
                <dt className="text-muted">Sold by</dt>
                <dd className="font-bold text-ink">{bill.soldBy}</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-muted">Store</dt>
                <dd className="font-bold text-ink">Main Store</dd>
              </div>
            </dl>
          </div>

          {/* Info Note */}
          <div className="flex items-start gap-2.5 rounded-2xl bg-[#F3F2F8] p-4 text-xs leading-relaxed text-muted">
            <Info size={15} className="mt-0.5 shrink-0 text-muted" aria-hidden="true" />
            <p>Only the owner can delete a bill forever. Owner and manager can cancel a bill.</p>
          </div>
        </aside>
      </div>

      {editing ? (
        <EditBill
          bill={{
            id: bill.id,
            billNo: bill.billNo,
            customerName: bill.customerName,
            amount: bill.amount,
            paymentMethod: bill.paymentMethod,
          }}
          onClose={() => setEditing(false)}
          onSave={(updated) => {
            const patch: Partial<BillDetailData> = {
              customerName: updated.customerName,
              amount: updated.amount,
              paymentMethod: updated.paymentMethod,
              status: 'EDITED',
            }
            setBill((prev) => (prev ? { ...prev, ...patch } : prev))
            updateLocalBill(bill.id, patch)
            setEditReason(updated.reason || null)
            setEditing(false)
            setNotice('Bill updated.')
          }}
        />
      ) : null}
    </div>
  )
}
