import { useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router'
import { ChevronLeft, Download, Printer } from 'lucide-react'

type PaperSize = 'a4' | 'roll'
type PaymentMethod = 'CASH' | 'UPI' | 'CARD'

interface PrintableBillData {
  id: number
  billNo: string
  customerName: string
  customerPhone: string
  itemName: string
  paymentMethod: PaymentMethod
  soldBy: string
  timeLabel: string
  amount: number
  discountAmount?: number
}

const CURRENCY_DEC = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

function readLocalBillById(idParam: string | undefined): PrintableBillData | null {
  if (!idParam) return null
  try {
    const raw = window.localStorage.getItem('talktime.createdBills')
    if (!raw) return null
    const parsed = JSON.parse(raw) as PrintableBillData[]
    if (!Array.isArray(parsed)) return null
    return parsed.find((b) => String(b.id) === idParam || b.billNo === idParam) ?? null
  } catch {
    return null
  }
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

const ONES = [
  '',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  'eleven',
  'twelve',
  'thirteen',
  'fourteen',
  'fifteen',
  'sixteen',
  'seventeen',
  'eighteen',
  'nineteen',
]
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety']

function twoDigitWords(n: number): string {
  if (n < 20) return ONES[n] ?? ''
  const t = Math.floor(n / 10)
  const o = n % 10
  return o > 0 ? `${TENS[t]}-${ONES[o]}` : (TENS[t] ?? '')
}

function numberToIndianWords(num: number): string {
  const n = Math.round(num)
  if (n <= 0) return 'Rupees zero only'

  const parts: string[] = []
  const crore = Math.floor(n / 10000000)
  const lakh = Math.floor((n % 10000000) / 100000)
  const thousand = Math.floor((n % 100000) / 1000)
  const hundred = Math.floor((n % 1000) / 100)
  const rest = n % 100

  if (crore > 0) parts.push(`${twoDigitWords(crore)} crore`)
  if (lakh > 0) parts.push(`${twoDigitWords(lakh)} lakh`)
  if (thousand > 0) parts.push(`${twoDigitWords(thousand)} thousand`)
  if (hundred > 0) parts.push(`${ONES[hundred]} hundred`)
  if (rest > 0) parts.push(twoDigitWords(rest))

  return `Rupees ${parts.join(' ')} only`
}

export default function PrintableBill() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const location = useLocation()
  const locationState = (location.state ?? {}) as { bill?: PrintableBillData }

  const [paperSize, setPaperSize] = useState<PaperSize>('a4')

  const bill: PrintableBillData = locationState.bill ??
    readLocalBillById(id) ?? {
      id: 91,
      billNo: 'TT-2412-0091',
      customerName: 'Rahul Sharma',
      customerPhone: '98XXX XX210',
      itemName: 'Galaxy A35 5G · 8/128 · Navy',
      paymentMethod: 'UPI',
      soldBy: 'Ravi Patel',
      timeLabel: '17 Dec 2026',
      amount: 28499,
      discountAmount: 2500,
    }

  const discount = bill.discountAmount ?? 0
  const itemRate = bill.amount + discount
  const beforeTax = Number((bill.amount / 1.18).toFixed(2))
  const totalTax = Number((bill.amount - beforeTax).toFixed(2))
  const cgst = Number((totalTax / 2).toFixed(2))
  const sgst = Number((totalTax - cgst).toFixed(2))
  const cleanBillNo = bill.billNo.replace(/^#/, '')

  return (
    <div className="min-h-screen bg-surface py-6 px-4 print:bg-white print:p-0">
      {/* Top Toolbar */}
      <div
        className={`mx-auto mb-5 flex flex-wrap items-center justify-between gap-3 print:hidden ${
          paperSize === 'roll' ? 'max-w-[380px]' : 'max-w-[780px]'
        }`}
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => navigate(id ? `/sales/${id}` : '/sales', { state: { bill } })}
            className="inline-flex h-9 items-center gap-1 rounded-full bg-white px-4 text-xs font-bold text-ink shadow-sm ring-1 ring-line transition hover:bg-[#f8f8fb]"
          >
            <ChevronLeft size={14} aria-hidden="true" />
            Back to bill
          </button>

          <div className="inline-flex items-center rounded-full bg-[#EFEFF5] p-0.5 ring-1 ring-line">
            <button
              type="button"
              onClick={() => setPaperSize('a4')}
              className={`rounded-full px-3 py-1 text-xs transition ${
                paperSize === 'a4'
                  ? 'bg-white font-bold text-ink shadow-sm'
                  : 'font-semibold text-muted hover:text-ink'
              }`}
            >
              A4
            </button>
            <button
              type="button"
              onClick={() => setPaperSize('roll')}
              className={`rounded-full px-3 py-1 text-xs transition ${
                paperSize === 'roll'
                  ? 'bg-white font-bold text-ink shadow-sm'
                  : 'font-semibold text-muted hover:text-ink'
              }`}
            >
              80 mm roll
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white px-4 text-xs font-bold text-ink shadow-sm ring-1 ring-line transition hover:bg-[#f8f8fb]"
          >
            <Download size={14} aria-hidden="true" />
            Save PDF
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-4.5 text-xs font-bold text-white shadow-[0_6px_16px_rgba(91,75,255,0.3)] transition hover:opacity-95"
          >
            <Printer size={14} aria-hidden="true" />
            Print
          </button>
        </div>
      </div>

      {/* Printable Invoice Sheet */}
      <article
        className={`mx-auto rounded-2xl bg-white shadow-sm ring-1 ring-line print:max-w-none print:rounded-none print:shadow-none print:ring-0 ${
          paperSize === 'roll' ? 'max-w-[340px] p-5 text-xs' : 'max-w-[780px] p-8 md:p-10'
        }`}
      >
        {/* Brand & Invoice Title */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="flex size-9 items-center justify-center rounded-xl bg-[#4B368C] text-base font-black text-[#F5C531]">
                Q
              </span>
              <div className="leading-tight">
                <p className="text-sm font-black tracking-wide text-[#4B368C]">TALK TIME</p>
                <p className="text-xs font-bold tracking-wider text-[#4B368C]">MOBILE</p>
              </div>
            </div>
            <p className="mt-1.5 text-xs font-semibold text-[#4B368C]">બધુ શક્ય છે</p>
          </div>

          <div className="text-right">
            <h1 className="text-2xl font-extrabold tracking-tight text-ink">Tax invoice</h1>
            <p className="mt-0.5 text-xs text-muted">Sample layout</p>
          </div>
        </div>

        {/* Store, Customer & Bill Metadata */}
        <div
          className={`mt-7 grid gap-5 text-xs ${
            paperSize === 'roll' ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-3'
          }`}
        >
          <div className="space-y-0.5 text-muted">
            <p className="font-bold text-ink">Main Store</p>
            <p>Kalawad Road, Rajkot, Gujarat</p>
            <p>Phone [STORE PHONE]</p>
            <p>GSTIN [STORE GST NO.]</p>
          </div>

          <div className="space-y-0.5 text-muted">
            <p className="font-bold text-ink">Bill to</p>
            <p>{bill.customerName}</p>
            <p>{bill.customerPhone}</p>
            <p>Rajkot, Gujarat</p>
          </div>

          <dl className="space-y-1.5">
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted">Bill no.</dt>
              <dd className="font-bold text-ink">{cleanBillNo}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted">Date</dt>
              <dd className="font-bold text-ink">{bill.timeLabel}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted">Sold by</dt>
              <dd className="font-bold text-ink">{bill.soldBy}</dd>
            </div>
          </dl>
        </div>

        {/* Line Items Table */}
        <div className="mt-7 overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="bg-[#F7F6FB] text-xs font-semibold text-muted">
                <th className="rounded-l-lg px-3 py-2.5">Item</th>
                {paperSize === 'a4' ? <th className="px-3 py-2.5 text-center">HSN</th> : null}
                <th className="px-3 py-2.5 text-center">Qty</th>
                {paperSize === 'a4' ? <th className="px-3 py-2.5 text-right">Rate</th> : null}
                <th className="rounded-r-lg px-3 py-2.5 text-right">Amount</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-line text-xs">
              <tr>
                <td className="px-3 py-3.5">
                  <p className="font-bold text-ink">{bill.itemName}</p>
                  <p className="mt-0.5 text-[11px] text-muted">IMEI 35 XXXXXX XX4471</p>
                </td>
                {paperSize === 'a4' ? (
                  <td className="px-3 py-3.5 text-center text-body">[HSN]</td>
                ) : null}
                <td className="px-3 py-3.5 text-center text-body">1</td>
                {paperSize === 'a4' ? (
                  <td className="px-3 py-3.5 text-right font-semibold text-ink">
                    {CURRENCY_DEC.format(itemRate)}
                  </td>
                ) : null}
                <td className="px-3 py-3.5 text-right font-semibold text-ink">
                  {CURRENCY_DEC.format(itemRate)}
                </td>
              </tr>

              {discount > 0 ? (
                <tr>
                  <td className="px-3 py-3 font-bold text-ink" colSpan={paperSize === 'a4' ? 4 : 2}>
                    Discount
                  </td>
                  <td className="px-3 py-3 text-right font-semibold text-ink">
                    − {CURRENCY_DEC.format(discount)}
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>

        {/* Tax Breakdown */}
        <div className="mt-5 flex justify-end">
          <dl className="w-full max-w-[300px] space-y-2 text-xs">
            <div className="flex items-center justify-between text-muted">
              <dt>Amount before tax</dt>
              <dd className="font-semibold text-ink">{CURRENCY_DEC.format(beforeTax)}</dd>
            </div>
            <div className="flex items-center justify-between text-muted">
              <dt>CGST 9%</dt>
              <dd className="font-semibold text-ink">{CURRENCY_DEC.format(cgst)}</dd>
            </div>
            <div className="flex items-center justify-between text-muted">
              <dt>SGST 9%</dt>
              <dd className="font-semibold text-ink">{CURRENCY_DEC.format(sgst)}</dd>
            </div>
            <div className="flex items-baseline justify-between border-t border-line pt-2.5">
              <dt className="font-bold text-ink">
                Total paid by {paymentLabel(bill.paymentMethod)}
              </dt>
              <dd className="text-lg font-extrabold text-ink">
                {CURRENCY_DEC.format(bill.amount)}
              </dd>
            </div>
          </dl>
        </div>

        {/* Amount in Words */}
        <p className="mt-6 text-xs text-body">{numberToIndianWords(bill.amount)}</p>

        {/* Warranty & Signature Footer */}
        <footer className="mt-14 flex flex-wrap items-end justify-between gap-4 border-t border-line pt-5 text-[11px] text-muted">
          <p className="max-w-sm leading-relaxed">
            Warranty: 1 year company + 6 months shop. [YOUR RETURN AND WARRANTY TERMS]
          </p>

          <div className="text-center">
            <div className="mb-1.5 h-8 w-36 border-b border-muted/40" />
            <p>For Talk Time Mobile</p>
          </div>
        </footer>
      </article>
    </div>
  )
}
