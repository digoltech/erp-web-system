import { ChevronLeft, Download, Image as ImageIcon, Printer } from 'lucide-react'
import { useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router'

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

export interface InvoicePdfBill {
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

function formatRsPdf(value: number): string {
  return `Rs. ${new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(value) ? value : 0)}`
}

function escapePdfText(input: string): string {
  return input
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
}

function pdfText(
  ops: string[],
  text: string,
  x: number,
  y: number,
  font: 'F1' | 'F2',
  size: number,
  rgb = '0.08 0.07 0.12',
) {
  ops.push(
    `BT /${font} ${size} Tf ${rgb} rg 1 0 0 1 ${x.toFixed(1)} ${y.toFixed(1)} Tm (${escapePdfText(text)}) Tj ET`,
  )
}

function pdfRightText(
  ops: string[],
  text: string,
  rightX: number,
  y: number,
  font: 'F1' | 'F2',
  size: number,
  rgb = '0.08 0.07 0.12',
) {
  const approxWidth = text.length * size * (font === 'F2' ? 0.54 : 0.5)
  pdfText(ops, text, Math.max(40, rightX - approxWidth), y, font, size, rgb)
}

function buildInvoicePageStream(bill: InvoicePdfBill): string {
  const ops: string[] = []
  const cleanNo = bill.billNo.replace(/^#/, '')
  const discount = bill.discountAmount ?? 0
  const itemRate = bill.amount + discount
  const beforeTax = Number((bill.amount / 1.18).toFixed(2))
  const totalTax = Number((bill.amount - beforeTax).toFixed(2))
  const cgst = Number((totalTax / 2).toFixed(2))
  const sgst = Number((totalTax - cgst).toFixed(2))

  pdfText(ops, 'ERP SYS', 48, 770, 'F2', 20)
  pdfRightText(ops, 'Tax invoice', 547, 772, 'F2', 18)
  ops.push('0.92 0.91 0.96 RG 1 w 48 750 m 547 750 l S')

  pdfText(ops, 'Main Store', 48, 725, 'F2', 10)
  pdfText(ops, 'Kalawad Road, Rajkot, Gujarat', 48, 710, 'F1', 9.5, '0.42 0.41 0.50')
  pdfText(ops, 'Phone [STORE PHONE]', 48, 696, 'F1', 9.5, '0.42 0.41 0.50')
  pdfText(ops, 'GSTIN [STORE GST NO.]', 48, 682, 'F1', 9.5, '0.42 0.41 0.50')

  pdfText(ops, 'Bill to', 235, 725, 'F2', 10)
  pdfText(ops, bill.customerName || 'Walk-in', 235, 710, 'F1', 9.5, '0.42 0.41 0.50')
  pdfText(ops, bill.customerPhone || 'No number', 235, 696, 'F1', 9.5, '0.42 0.41 0.50')
  pdfText(ops, 'Rajkot, Gujarat', 235, 682, 'F1', 9.5, '0.42 0.41 0.50')

  pdfText(ops, 'Bill no.', 405, 725, 'F1', 9.5, '0.42 0.41 0.50')
  pdfRightText(ops, cleanNo, 547, 725, 'F2', 9.5)
  pdfText(ops, 'Date', 405, 710, 'F1', 9.5, '0.42 0.41 0.50')
  pdfRightText(ops, bill.timeLabel, 547, 710, 'F2', 9.5)
  pdfText(ops, 'Sold by', 405, 695, 'F1', 9.5, '0.42 0.41 0.50')
  pdfRightText(ops, bill.soldBy, 547, 695, 'F2', 9.5)

  ops.push('0.97 0.96 0.98 rg 48 636 499 24 re f')
  pdfText(ops, 'Item', 58, 644, 'F2', 9.5, '0.42 0.41 0.50')
  pdfText(ops, 'HSN', 300, 644, 'F2', 9.5, '0.42 0.41 0.50')
  pdfText(ops, 'Qty', 360, 644, 'F2', 9.5, '0.42 0.41 0.50')
  pdfRightText(ops, 'Rate', 455, 644, 'F2', 9.5, '0.42 0.41 0.50')
  pdfRightText(ops, 'Amount', 537, 644, 'F2', 9.5, '0.42 0.41 0.50')

  pdfText(ops, bill.itemName, 58, 612, 'F2', 10)
  pdfText(ops, '[HSN]', 300, 612, 'F1', 9.5, '0.24 0.23 0.29')
  pdfText(ops, '1', 365, 612, 'F1', 9.5, '0.24 0.23 0.29')
  pdfRightText(ops, formatRsPdf(itemRate), 455, 612, 'F2', 9.5)
  pdfRightText(ops, formatRsPdf(itemRate), 537, 612, 'F2', 9.5)
  ops.push('0.92 0.91 0.96 RG 0.75 w 48 594 m 547 594 l S')

  let yCursor = 576
  if (discount > 0) {
    pdfText(ops, 'Discount', 58, yCursor, 'F2', 9.5)
    pdfRightText(ops, `- ${formatRsPdf(discount)}`, 537, yCursor, 'F2', 9.5)
    ops.push(`0.92 0.91 0.96 RG 0.75 w 48 ${yCursor - 14} m 547 ${yCursor - 14} l S`)
    yCursor -= 32
  }

  const summaryTop = yCursor - 12
  pdfText(ops, 'Amount before tax', 350, summaryTop, 'F1', 9.5, '0.42 0.41 0.50')
  pdfRightText(ops, formatRsPdf(beforeTax), 537, summaryTop, 'F2', 9.5)
  pdfText(ops, 'CGST 9%', 350, summaryTop - 18, 'F1', 9.5, '0.42 0.41 0.50')
  pdfRightText(ops, formatRsPdf(cgst), 537, summaryTop - 18, 'F2', 9.5)
  pdfText(ops, 'SGST 9%', 350, summaryTop - 36, 'F1', 9.5, '0.42 0.41 0.50')
  pdfRightText(ops, formatRsPdf(sgst), 537, summaryTop - 36, 'F2', 9.5)
  ops.push(`0.92 0.91 0.96 RG 0.75 w 350 ${summaryTop - 48} m 547 ${summaryTop - 48} l S`)
  pdfText(ops, `Total paid by ${paymentLabel(bill.paymentMethod)}`, 350, summaryTop - 66, 'F2', 10)
  pdfRightText(ops, formatRsPdf(bill.amount), 537, summaryTop - 66, 'F2', 12)

  pdfText(ops, numberToIndianWords(bill.amount), 48, summaryTop - 102, 'F1', 9.5, '0.24 0.23 0.29')

  ops.push('0.92 0.91 0.96 RG 0.75 w 48 120 m 547 120 l S')
  pdfText(ops, 'Warranty: 1 year company + 6 months shop.', 48, 98, 'F1', 9, '0.42 0.41 0.50')
  ops.push('0.92 0.91 0.96 RG 0.75 w 430 96 m 547 96 l S')
  pdfRightText(ops, 'For ERP SYS', 547, 80, 'F2', 9.5, '0.42 0.41 0.50')

  return ops.join('\n')
}

export function downloadBillsPdf(bills: InvoicePdfBill[], filename: string): void {
  if (bills.length === 0) return
  const objects: string[] = ['1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n']
  const pageIds: number[] = []
  const pageAndStreamObjects: string[] = []

  bills.forEach((bill, idx) => {
    const pageObjId = 5 + idx * 2
    const streamObjId = 6 + idx * 2
    pageIds.push(pageObjId)
    const stream = buildInvoicePageStream(bill)
    pageAndStreamObjects.push(
      `${pageObjId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${streamObjId} 0 R >>\nendobj\n`,
    )
    pageAndStreamObjects.push(
      `${streamObjId} 0 obj\n<< /Length ${stream.length} >>\nstream\n${stream}\nendstream\nendobj\n`,
    )
  })

  objects.push(
    `2 0 obj\n<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>\nendobj\n`,
  )
  objects.push('3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n')
  objects.push('4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n')
  objects.push(...pageAndStreamObjects)

  let pdf = '%PDF-1.4\n'
  const offsets: number[] = [0]
  for (const obj of objects) {
    offsets.push(pdf.length)
    pdf += obj
  }
  const xrefOffset = pdf.length
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
  for (let i = 1; i < offsets.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`

  const blob = new Blob([pdf], { type: 'application/pdf' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

export function downloadBillPdf(bill: InvoicePdfBill): void {
  downloadBillsPdf([bill], `${bill.billNo.replace(/^#/, '')}.pdf`)
}

const DEFAULT_BILL_YEAR = new Date().getFullYear()

export default function PrintableBill() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const location = useLocation()
  const locationState = (location.state ?? {}) as { bill?: PrintableBillData }

  const [paperSize, setPaperSize] = useState<PaperSize>('a4')

  const bill: PrintableBillData = locationState.bill ??
    readLocalBillById(id) ?? {
      id: 91,
      billNo: `BL-${DEFAULT_BILL_YEAR}-0091`,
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

  const handleDownloadPicture = (format: 'png' | 'jpeg') => {
    const scale = 2
    const width = paperSize === 'roll' ? 420 : 760
    const height = 560
    const canvas = document.createElement('canvas')
    canvas.width = width * scale
    canvas.height = height * scale
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    ctx.scale(scale, scale)
    ctx.fillStyle = '#FFFFFF'
    ctx.fillRect(0, 0, width, height)

    ctx.strokeStyle = '#ECEAF4'
    ctx.lineWidth = 1.5
    ctx.strokeRect(16, 16, width - 32, height - 32)

    ctx.fillStyle = '#15131F'
    ctx.font = '800 22px system-ui, -apple-system, sans-serif'
    ctx.fillText('ERP SYS', 36, 56)

    ctx.textAlign = 'right'
    ctx.font = '800 20px system-ui, -apple-system, sans-serif'
    ctx.fillText('Tax invoice', width - 36, 54)

    ctx.textAlign = 'left'
    ctx.fillStyle = '#6B6880'
    ctx.font = '600 12px system-ui, -apple-system, sans-serif'
    ctx.fillText('Main Store · Kalawad Road, Rajkot, Gujarat', 36, 82)

    const rows: Array<[string, string]> = [
      ['Bill no.', cleanBillNo],
      ['Date', bill.timeLabel],
      ['Customer', `${bill.customerName} (${bill.customerPhone})`],
      ['Sold by', bill.soldBy],
      ['Item', bill.itemName],
      ['Before tax', CURRENCY_DEC.format(beforeTax)],
      ['CGST (9%)', CURRENCY_DEC.format(cgst)],
      ['SGST (9%)', CURRENCY_DEC.format(sgst)],
      [`Total (${paymentLabel(bill.paymentMethod)})`, CURRENCY_DEC.format(bill.amount)],
    ]

    let y = 126
    ctx.strokeStyle = '#ECEAF4'
    ctx.beginPath()
    ctx.moveTo(36, 102)
    ctx.lineTo(width - 36, 102)
    ctx.stroke()

    for (const [label, value] of rows) {
      const isTotal = label.startsWith('Total')
      ctx.fillStyle = isTotal ? '#15131F' : '#6B6880'
      ctx.font = isTotal
        ? '700 14px system-ui, -apple-system, sans-serif'
        : '500 13px system-ui, -apple-system, sans-serif'
      ctx.textAlign = 'left'
      ctx.fillText(label, 36, y)

      ctx.fillStyle = '#15131F'
      ctx.font = isTotal
        ? '800 15px system-ui, -apple-system, sans-serif'
        : '700 13px system-ui, -apple-system, sans-serif'
      ctx.textAlign = 'right'
      ctx.fillText(value, width - 36, y)
      y += 34
    }

    ctx.textAlign = 'left'
    ctx.fillStyle = '#3C3A4A'
    ctx.font = '500 12px system-ui, -apple-system, sans-serif'
    ctx.fillText(numberToIndianWords(bill.amount), 36, y + 14)

    ctx.textAlign = 'right'
    ctx.fillStyle = '#6B6880'
    ctx.fillText('For ERP SYS', width - 36, height - 42)

    const mime = format === 'png' ? 'image/png' : 'image/jpeg'
    const ext = format === 'png' ? 'png' : 'jpg'
    const link = document.createElement('a')
    link.href = canvas.toDataURL(mime, 0.95)
    link.download = `${cleanBillNo}.${ext}`
    link.click()
  }

  return (
    <div className="min-h-screen bg-surface px-4 py-6 print:bg-white print:p-0">
      {/* Top Toolbar */}
      <div
        className={`mx-auto mb-5 flex flex-wrap items-center justify-between gap-3 print:hidden ${
          paperSize === 'roll' ? 'max-w-95' : 'max-w-195'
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

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleDownloadPicture('png')}
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-white px-3.5 text-xs font-bold text-ink shadow-sm ring-1 ring-line transition hover:bg-surface"
          >
            <ImageIcon size={14} aria-hidden="true" />
            PNG
          </button>

          <button
            type="button"
            onClick={() => handleDownloadPicture('jpeg')}
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-white px-3.5 text-xs font-bold text-ink shadow-sm ring-1 ring-line transition hover:bg-surface"
          >
            <ImageIcon size={14} aria-hidden="true" />
            JPG
          </button>

          <button
            type="button"
            onClick={() => downloadBillPdf(bill)}
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-white px-4 text-xs font-bold text-ink shadow-sm ring-1 ring-line transition hover:bg-surface"
          >
            <Download size={14} aria-hidden="true" />
            Download PDF
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-primary px-4.5 text-xs font-bold text-white shadow-[0_6px_16px_rgba(91,75,255,0.3)] transition hover:opacity-95"
          >
            <Printer size={14} aria-hidden="true" />
            Print
          </button>
        </div>
      </div>

      {/* Printable Invoice Sheet */}
      <article
        className={`mx-auto rounded-2xl bg-white shadow-sm ring-1 ring-line print:max-w-none print:rounded-none print:shadow-none print:ring-0 ${
          paperSize === 'roll' ? 'max-w-85 p-5 text-xs' : 'max-w-195 p-8 md:p-10'
        }`}
      >
        {/* Brand & Invoice Title */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xl font-extrabold tracking-tight text-ink">ERP SYS</p>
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
          <dl className="w-full max-w-75 space-y-2 text-xs">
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
            <p>For ERP SYS</p>
          </div>
        </footer>
      </article>
    </div>
  )
}
