import { useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { AlertTriangle, Check, Plus, Trash2, Upload } from 'lucide-react'

type BulkTab = 'new' | 'old' | 'accessory'
type PaymentMethod = 'CASH' | 'UPI' | 'CARD'

interface BulkBillRow {
  id: number
  mobile: string
  customer: string
  itemName: string
  qty: string
  price: string
  paymentMethod: PaymentMethod
  soldOut?: boolean
}

const CURRENCY = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
})

const STAFF_OPTIONS = ['Arjun Kumar', 'Ravi Patel', 'Meena', 'Sunil Mehta']

function parsePrice(value: string): number {
  const cleaned = value.replace(/[^\d]/g, '')
  const parsed = Number(cleaned)
  return Number.isFinite(parsed) ? parsed : 0
}

function createEmptyRow(id: number): BulkBillRow {
  return {
    id,
    mobile: '',
    customer: '',
    itemName: '',
    qty: '1',
    price: '',
    paymentMethod: 'CASH',
  }
}

export default function AddmanyBills() {
  const navigate = useNavigate()
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const [billDate, setBillDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [soldBy, setSoldBy] = useState(STAFF_OPTIONS[0])
  const [activeTab, setActiveTab] = useState<BulkTab>('new')
  const [rows, setRows] = useState<BulkBillRow[]>(() => [
    createEmptyRow(1),
    createEmptyRow(2),
    createEmptyRow(3),
  ])
  const [notice, setNotice] = useState<string | null>(null)

  const updateRow = <K extends keyof BulkBillRow>(id: number, field: K, value: BulkBillRow[K]) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, [field]: value } : r)))
  }

  const addRow = () => {
    setRows((prev) => [...prev, createEmptyRow(Date.now() + prev.length)])
  }

  const removeRow = (id: number) => {
    setRows((prev) => (prev.length > 1 ? prev.filter((r) => r.id !== id) : prev))
  }

  const isRowReady = (row: BulkBillRow): boolean => {
    if (row.soldOut) return false
    const hasMobile = row.mobile.trim().length > 0
    const hasItem = row.itemName.trim().length > 0
    const parsedQty = Number(row.qty)
    const parsedPrice = parsePrice(row.price)
    return hasMobile && hasItem && Number.isFinite(parsedQty) && parsedQty > 0 && parsedPrice > 0
  }

  const readyRows = useMemo(() => rows.filter(isRowReady), [rows])
  const soldOutRows = useMemo(() => rows.filter((r) => r.soldOut), [rows])
  const needsFixingCount = rows.length - readyRows.length

  const readyTotal = useMemo(
    () =>
      readyRows.reduce((sum, row) => {
        const qty = Math.max(1, Number(row.qty) || 1)
        return sum + parsePrice(row.price) * qty
      }, 0),
    [readyRows],
  )

  const handleUploadFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    const reader = new FileReader()
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : ''
      const lines = text
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean)

      if (lines.length === 0) return

      const parsedRows: BulkBillRow[] = []
      lines.forEach((line, idx) => {
        const cols = line.split(/[\t,]/).map((c) => c.trim().replace(/^"|"$/g, ''))
        if (idx === 0 && /mobile|phone|customer/i.test(cols[0] ?? '')) {
          return
        }
        const paymentRaw = (cols[5] ?? 'CASH').toUpperCase()
        const paymentMethod: PaymentMethod =
          paymentRaw === 'UPI' ? 'UPI' : paymentRaw === 'CARD' ? 'CARD' : 'CASH'

        parsedRows.push({
          id: Date.now() + idx,
          mobile: cols[0] ?? '',
          customer: cols[1] ?? '',
          itemName: cols[2] ?? '',
          qty: cols[3] || '1',
          price: cols[4] ?? '',
          paymentMethod,
        })
      })

      if (parsedRows.length > 0) {
        setRows(parsedRows)
        setNotice(`Loaded ${parsedRows.length} rows from ${file.name}.`)
      }
    }
    reader.readAsText(file)
    e.target.value = ''
  }

  const handleSaveBills = () => {
    if (readyRows.length === 0) return

    try {
      const existingRaw = window.localStorage.getItem('talktime.createdBills')
      const existing = existingRaw ? (JSON.parse(existingRaw) as unknown[]) : []
      const itemCategory =
        activeTab === 'old'
          ? 'OLD_PHONE'
          : activeTab === 'accessory'
            ? 'OTHER_INVENTORY'
            : 'NEW_PHONE'
      const timeLabel = new Date().toLocaleTimeString('en-IN', {
        hour: 'numeric',
        minute: '2-digit',
      })

      const year = new Date().getFullYear()
      const prefix = `BL-${year}-`
      let maxSeq = 0
      if (Array.isArray(existing)) {
        for (const row of existing as Array<{ billNo?: string }>) {
          if (typeof row?.billNo === 'string' && row.billNo.startsWith(prefix)) {
            const num = Number.parseInt(row.billNo.slice(prefix.length), 10)
            if (Number.isFinite(num) && num > maxSeq) maxSeq = num
          }
        }
      }

      const newEntries = readyRows.map((row, index) => {
        const seq = String(maxSeq + index + 1).padStart(4, '0')
        const qty = Math.max(1, Number(row.qty) || 1)
        return {
          id: Date.now() + index,
          billNo: `${prefix}${seq}`,
          customerName: row.customer.trim() || 'Walk-in',
          customerPhone: row.mobile.trim() || 'No number',
          isWalkIn: !row.customer.trim(),
          itemName: row.itemName.trim(),
          itemCategory,
          paymentMethod: row.paymentMethod,
          soldBy: soldBy.split(' ')[0] ?? soldBy,
          timeLabel,
          dateGroup: 'today',
          status: 'COMPLETED',
          amount: parsePrice(row.price) * qty,
        }
      })

      const next = Array.isArray(existing) ? [...newEntries, ...existing] : newEntries
      window.localStorage.setItem('talktime.createdBills', JSON.stringify(next))
    } catch {
      // ignore storage errors
    }

    navigate('/sales')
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
            <span className="text-body">Add many bills</span>
          </nav>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-ink md:text-[28px]">
            Add many bills
          </h1>
          <p className="mt-0.5 text-sm text-muted">
            Type the day&apos;s paper bills, or paste them from Excel
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.txt"
            onChange={handleUploadFile}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex h-10 items-center gap-2 rounded-full bg-white px-4 text-sm font-bold text-ink shadow-sm ring-1 ring-line transition hover:bg-[#f8f8fb]"
          >
            <Upload size={16} aria-hidden="true" />
            Upload Excel
          </button>

          <button
            type="button"
            disabled={readyRows.length === 0}
            onClick={handleSaveBills}
            className="inline-flex h-10 items-center gap-1.5 rounded-full bg-primary px-5 text-sm font-bold text-white shadow-[0_6px_16px_rgba(91,75,255,0.3)] transition hover:opacity-95 disabled:opacity-50"
          >
            <Check size={16} strokeWidth={2.5} aria-hidden="true" />
            Save {readyRows.length} {readyRows.length === 1 ? 'bill' : 'bills'}
          </button>
        </div>
      </header>

      {notice ? (
        <div className="rounded-xl bg-[#F4F2FF] px-4 py-2.5 text-sm font-semibold text-primary">
          {notice}
        </div>
      ) : null}

      {/* Date, Staff & Category Tabs */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label htmlFor="bulk-bill-date" className="block text-xs font-medium text-muted">
              Date
            </label>
            <input
              id="bulk-bill-date"
              type="date"
              value={billDate}
              onChange={(e) => setBillDate(e.target.value)}
              className="mt-1.5 h-10 rounded-xl border border-line bg-white px-3.5 text-sm font-medium text-ink focus:border-primary focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="bulk-sold-by" className="block text-xs font-medium text-muted">
              Sold by
            </label>
            <select
              id="bulk-sold-by"
              value={soldBy}
              onChange={(e) => setSoldBy(e.target.value)}
              className="mt-1.5 h-10 rounded-xl border border-line bg-white px-3.5 text-sm font-medium text-ink focus:border-primary focus:outline-none"
            >
              {STAFF_OPTIONS.map((staff) => (
                <option key={staff} value={staff}>
                  {staff}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="inline-flex items-center rounded-full bg-[#F5F4FA] p-1 ring-1 ring-line">
          {(
            [
              { id: 'new', label: 'New phones' },
              { id: 'old', label: 'Old phones' },
              { id: 'accessory', label: 'Accessories' },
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

      {/* Editable Grid Card */}
      <section className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-line">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] border-collapse text-left">
            <thead>
              <tr className="border-b border-line bg-[#FAF9FD] text-xs font-semibold text-muted">
                <th className="px-4 py-3">Mobile</th>
                <th className="px-3 py-3">Customer</th>
                <th className="px-3 py-3">Phone and type</th>
                <th className="px-3 py-3">Qty</th>
                <th className="px-3 py-3">Price (₹)</th>
                <th className="px-3 py-3">Paid by</th>
                <th className="px-4 py-3 text-right">Status</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-line text-sm">
              {rows.map((row) => {
                const ready = isRowReady(row)
                return (
                  <tr key={row.id}>
                    <td className="px-4 py-2.5">
                      <input
                        type="text"
                        value={row.mobile}
                        onChange={(e) => updateRow(row.id, 'mobile', e.target.value)}
                        placeholder="98XXX XXXXX"
                        className="h-9 w-full rounded-lg border border-line bg-white px-2.5 text-xs text-ink placeholder:text-muted/60 focus:border-primary focus:outline-none"
                      />
                    </td>

                    <td className="px-3 py-2.5">
                      <input
                        type="text"
                        value={row.customer}
                        onChange={(e) => updateRow(row.id, 'customer', e.target.value)}
                        placeholder="Customer name"
                        className="h-9 w-full rounded-lg border border-line bg-white px-2.5 text-xs text-ink placeholder:text-muted/60 focus:border-primary focus:outline-none"
                      />
                    </td>

                    <td className="px-3 py-2.5">
                      <input
                        type="text"
                        value={row.itemName}
                        onChange={(e) => updateRow(row.id, 'itemName', e.target.value)}
                        placeholder="Galaxy A35 · 8/128 · Navy"
                        className="h-9 w-full rounded-lg border border-line bg-white px-2.5 text-xs text-ink placeholder:text-muted/60 focus:border-primary focus:outline-none"
                      />
                    </td>

                    <td className="w-20 px-3 py-2.5">
                      <input
                        type="number"
                        min="1"
                        value={row.qty}
                        onChange={(e) => updateRow(row.id, 'qty', e.target.value)}
                        className="h-9 w-full rounded-lg border border-line bg-white px-2.5 text-xs text-ink focus:border-primary focus:outline-none"
                      />
                    </td>

                    <td className="w-32 px-3 py-2.5">
                      <input
                        type="text"
                        value={row.price}
                        onChange={(e) => updateRow(row.id, 'price', e.target.value)}
                        placeholder="30,999"
                        className="h-9 w-full rounded-lg border border-line bg-white px-2.5 text-xs text-ink placeholder:text-muted/60 focus:border-primary focus:outline-none"
                      />
                    </td>

                    <td className="w-28 px-3 py-2.5">
                      <select
                        value={row.paymentMethod}
                        onChange={(e) =>
                          updateRow(row.id, 'paymentMethod', e.target.value as PaymentMethod)
                        }
                        className="h-9 w-full rounded-lg border border-line bg-white px-2 text-xs font-medium text-ink focus:border-primary focus:outline-none"
                      >
                        <option value="CASH">Cash</option>
                        <option value="UPI">UPI</option>
                        <option value="CARD">Card</option>
                      </select>
                    </td>

                    <td className="px-4 py-2.5 text-right">
                      <div className="inline-flex items-center justify-end gap-2">
                        {row.soldOut ? (
                          <span className="rounded-full bg-danger-soft px-2.5 py-0.5 text-xs font-bold text-danger">
                            Sold out
                          </span>
                        ) : ready ? (
                          <span className="rounded-full bg-success-soft px-2.5 py-0.5 text-xs font-bold text-success">
                            Ready
                          </span>
                        ) : (
                          <span className="rounded-full bg-[#FFF1DE] px-2.5 py-0.5 text-xs font-bold text-[#964C00]">
                            Incomplete
                          </span>
                        )}

                        {rows.length > 1 ? (
                          <button
                            type="button"
                            onClick={() => removeRow(row.id)}
                            aria-label="Remove row"
                            className="rounded-md p-1 text-muted hover:bg-danger-soft hover:text-danger"
                          >
                            <Trash2 size={14} aria-hidden="true" />
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-3.5">
          <button
            type="button"
            onClick={addRow}
            className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline"
          >
            <Plus size={14} strokeWidth={2.5} aria-hidden="true" />
            Add row
          </button>

          <p className="text-xs font-medium text-muted">
            {readyRows.length} ready · {needsFixingCount} needs fixing ·{' '}
            <span className="font-bold text-ink">{CURRENCY.format(readyTotal)}</span>
          </p>
        </div>
      </section>

      {/* Warning Banner */}
      {soldOutRows.length > 0 ? (
        <div className="flex items-center gap-2.5 rounded-2xl bg-[#FFF4DC] px-4 py-3 text-xs font-semibold text-[#7A4B00]">
          <AlertTriangle size={16} className="shrink-0" aria-hidden="true" />
          <p>
            {soldOutRows[0].itemName || 'Selected item'} has no stock. Change the type or add stock
            first. The other {readyRows.length} bills can be saved now.
          </p>
        </div>
      ) : null}
    </div>
  )
}
