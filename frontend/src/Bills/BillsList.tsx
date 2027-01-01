import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import {
  Banknote,
  CreditCard,
  Download,
  Plus,
  QrCode,
  Search,
  Upload,
  UserRound,
} from 'lucide-react'

import { downloadBillsPdf } from '@/Bills/PrintableBill'
import { api } from '@/lib/api'

type PaymentMethod = 'CASH' | 'UPI' | 'CARD'
type BillStatus = 'COMPLETED' | 'EDITED' | 'CANCELLED'
type DateFilter = 'today' | 'yesterday' | 'week' | 'custom'
type ItemCategory = 'NEW_PHONE' | 'OLD_PHONE' | 'OTHER_INVENTORY'

interface BillRow {
  id: number
  billNo: string
  customerName: string
  customerPhone: string
  isWalkIn?: boolean
  itemName: string
  itemCategory: ItemCategory
  paymentMethod: PaymentMethod
  soldBy: string
  timeLabel: string
  dateGroup: 'today' | 'yesterday' | 'week'
  status: BillStatus
  amount: number
  discountAmount?: number
}

interface SalesApiResponse {
  sales?: Array<{
    id: number
    createdAt: string
    paymentMethod: PaymentMethod
    totalPrice: number
    status: 'COMPLETED' | 'PENDING' | 'CANCELLED'
    inventoryType: ItemCategory
    customer?: { name: string; phoneNumber: string } | null
    employee?: { name: string } | null
  }>
  data?: Array<{
    id: number
    createdAt: string
    paymentMethod: PaymentMethod
    totalPrice: number
    status: 'COMPLETED' | 'PENDING' | 'CANCELLED'
    inventoryType: ItemCategory
    customer?: { name: string; phoneNumber: string } | null
    employee?: { name: string } | null
  }>
}

const CURRENCY = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
})

const CREATED_BILLS_KEY = 'talktime.createdBills'

function readCreatedBills(): BillRow[] {
  try {
    const raw = window.localStorage.getItem(CREATED_BILLS_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as BillRow[]) : []
  } catch {
    return []
  }
}

const PAGE_SIZE = 5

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

function formatCompactInr(amount: number): string {
  if (amount >= 100000) {
    return `₹${(amount / 100000).toFixed(2)} L`
  }
  if (amount >= 10000) {
    return `₹${(amount / 1000).toFixed(1)}K`
  }
  return CURRENCY.format(amount)
}

function formatTimeLabel(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })
}

function itemTypeLabel(category: ItemCategory): string {
  switch (category) {
    case 'NEW_PHONE':
      return 'New phone'
    case 'OLD_PHONE':
      return 'Old phone'
    case 'OTHER_INVENTORY':
      return 'Accessory'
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

function PaymentIcon({ method }: { method: PaymentMethod }) {
  switch (method) {
    case 'UPI':
      return <QrCode size={15} className="text-muted" aria-hidden="true" />
    case 'CARD':
      return <CreditCard size={15} className="text-muted" aria-hidden="true" />
    case 'CASH':
      return <Banknote size={15} className="text-muted" aria-hidden="true" />
  }
}

export default function BillsList() {
  const navigate = useNavigate()
  const [bills, setBills] = useState<BillRow[]>(() => readCreatedBills())
  const [search, setSearch] = useState('')
  const [dateFilter, setDateFilter] = useState<DateFilter>('today')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [paymentFilter, setPaymentFilter] = useState<string>('')
  const [staffFilter, setStaffFilter] = useState<string>('')
  const [itemFilter, setItemFilter] = useState<string>('')
  const [page, setPage] = useState(1)
  const [selectedIds, setSelectedIds] = useState<number[]>([])

  useEffect(() => {
    const token = readToken()
    if (!token) return

    let active = true
    api<SalesApiResponse>('/sales?limit=50', { token })
      .then((res) => {
        if (!active) return
        const rows = res.sales ?? res.data ?? []
        if (rows.length === 0) return
        const apiBills: BillRow[] = rows.map((sale) => ({
          id: sale.id,
          billNo: `BL-${new Date(sale.createdAt).getFullYear()}-${String(sale.id).padStart(4, '0')}`,
          customerName: sale.customer?.name ?? 'Walk-in',
          customerPhone: sale.customer?.phoneNumber ?? 'No number',
          isWalkIn: !sale.customer?.name,
          itemName: itemTypeLabel(sale.inventoryType),
          itemCategory: sale.inventoryType,
          paymentMethod: sale.paymentMethod,
          soldBy: sale.employee?.name?.split(' ')[0] ?? 'Staff',
          timeLabel: formatTimeLabel(sale.createdAt),
          dateGroup: 'today',
          status: sale.status === 'CANCELLED' ? 'CANCELLED' : 'COMPLETED',
          amount: sale.totalPrice,
        }))
        const localBills = readCreatedBills()
        const seenBillNos = new Set(apiBills.map((b) => b.billNo))
        const merged = [...localBills.filter((b) => !seenBillNos.has(b.billNo)), ...apiBills]
        setBills(merged)
      })
      .catch(() => {
        // Keep fallback bills when offline or unauthenticated
      })

    return () => {
      active = false
    }
  }, [])

  const staffOptions = useMemo(
    () => Array.from(new Set(bills.map((b) => b.soldBy).filter(Boolean))),
    [bills],
  )

  const filteredBills = useMemo(() => {
    const query = search.trim().toLowerCase()
    return bills.filter((bill) => {
      if (dateFilter === 'yesterday' && bill.dateGroup !== 'yesterday') return false
      if (paymentFilter && bill.paymentMethod !== paymentFilter) return false
      if (staffFilter && bill.soldBy !== staffFilter) return false
      if (itemFilter && bill.itemCategory !== itemFilter) return false
      if (!query) return true
      return (
        bill.billNo.toLowerCase().includes(query) ||
        bill.customerName.toLowerCase().includes(query) ||
        bill.customerPhone.toLowerCase().includes(query) ||
        bill.itemName.toLowerCase().includes(query)
      )
    })
  }, [bills, search, dateFilter, paymentFilter, staffFilter, itemFilter])

  const totalPages = Math.max(1, Math.ceil(filteredBills.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const visibleBills = filteredBills.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)

  const stats = useMemo(() => {
    const activeBills = filteredBills.filter((b) => b.status !== 'CANCELLED')
    const sum = activeBills.reduce((acc, b) => acc + b.amount, 0)
    const cancelled = filteredBills.filter((b) => b.status === 'CANCELLED').length
    const avg = activeBills.length > 0 ? Math.round(sum / activeBills.length) : 0
    const discountSum = filteredBills.reduce((acc, b) => acc + (b.discountAmount ?? 0), 0)
    const discountBills = filteredBills.filter((b) => (b.discountAmount ?? 0) > 0).length
    return {
      totalToday: formatCompactInr(sum),
      billCount: filteredBills.length,
      cancelledCount: cancelled,
      average: formatCompactInr(avg),
      discountTotal: CURRENCY.format(discountSum),
      discountBills,
    }
  }, [filteredBills])

  const handleDownloadBills = () => {
    if (selectedIds.length > 0) {
      const selected = filteredBills.filter((b) => selectedIds.includes(b.id))
      downloadBillsPdf(selected, 'selected-bills.pdf')
      return
    }
    const header = [
      'Bill no.',
      'Customer',
      'Phone',
      'Item',
      'Paid by',
      'Sold by',
      'Time',
      'Status',
      'Amount',
    ]
    const rows = filteredBills.map((b) => [
      b.billNo,
      b.customerName,
      b.customerPhone,
      b.itemName,
      paymentLabel(b.paymentMethod),
      b.soldBy,
      b.timeLabel,
      b.status,
      String(b.amount),
    ])
    const csv = [header, ...rows]
      .map((line) => line.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(','))
      .join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'bills.csv'
    link.click()
    URL.revokeObjectURL(url)
  }

  const allVisibleSelected =
    visibleBills.length > 0 && visibleBills.every((b) => selectedIds.includes(b.id))

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      const visibleSet = new Set(visibleBills.map((b) => b.id))
      setSelectedIds((prev) => prev.filter((id) => !visibleSet.has(id)))
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...visibleBills.map((b) => b.id)])))
    }
  }

  const toggleSelectOne = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    )
  }

  return (
    <div className="flex flex-col gap-5">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-ink md:text-[28px]">Bills</h1>
          <p className="mt-0.5 text-sm text-muted">Main Store</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            to="/sales/bulk"
            className="inline-flex h-10 items-center gap-2 rounded-full bg-white px-4 text-sm font-bold text-ink shadow-sm ring-1 ring-line transition hover:bg-[#f8f8fb]"
          >
            <Upload size={16} aria-hidden="true" />
            Add many bills
          </Link>

          <button
            type="button"
            onClick={handleDownloadBills}
            className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-full bg-white px-4 text-sm font-bold text-ink shadow-sm ring-1 ring-line transition hover:bg-surface"
          >
            <Download size={16} aria-hidden="true" />
            {selectedIds.length > 0 ? `Download PDF (${selectedIds.length})` : 'Download'}
          </button>

          <Link
            to="/sales/new"
            className="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-4.5 text-sm font-bold text-white shadow-[0_6px_16px_rgba(91,75,255,0.3)] transition hover:opacity-95"
          >
            <Plus size={17} strokeWidth={2.4} aria-hidden="true" />
            New bill
          </Link>
        </div>
      </header>

      {/* 4 KPI Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="flex flex-col gap-1 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-line">
          <span className="text-[13px] font-medium text-muted">Total today</span>
          <span className="text-[26px] font-extrabold tracking-tight text-ink">
            {stats.totalToday}
          </span>
          <span className="text-xs font-medium text-muted">Main Store</span>
        </div>

        <div className="flex flex-col gap-1 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-line">
          <span className="text-[13px] font-medium text-muted">Bills</span>
          <span className="text-[26px] font-extrabold tracking-tight text-ink">
            {stats.billCount}
          </span>
          <span className="text-xs font-medium text-muted">{stats.cancelledCount} cancelled</span>
        </div>

        <div className="flex flex-col gap-1 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-line">
          <span className="text-[13px] font-medium text-muted">Average</span>
          <span className="text-[26px] font-extrabold tracking-tight text-ink">
            {stats.average}
          </span>
          <span className="text-xs font-semibold text-success">+4% vs yesterday</span>
        </div>

        <div className="flex flex-col gap-1 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-line">
          <span className="text-[13px] font-medium text-muted">Discount given</span>
          <span className="text-[26px] font-extrabold tracking-tight text-ink">
            {stats.discountTotal}
          </span>
          <span className="text-xs font-medium text-muted">
            {stats.discountBills} {stats.discountBills === 1 ? 'bill' : 'bills'}
          </span>
        </div>
      </section>

      {/* Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-full sm:w-64">
            <Search
              size={16}
              className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted"
              aria-hidden="true"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
              placeholder="Search bill no., name or phone"
              className="h-10 w-full rounded-full border border-line bg-white pr-4 pl-10 text-sm text-ink placeholder:text-muted focus:border-primary focus:outline-none"
            />
          </div>

          <div className="inline-flex flex-wrap items-center rounded-full bg-[#F5F4FA] p-1 ring-1 ring-line">
            {(
              [
                { id: 'today', label: 'Today', count: stats.billCount },
                { id: 'yesterday', label: 'Yesterday' },
                { id: 'week', label: 'This week' },
                { id: 'custom', label: 'Pick dates' },
              ] as Array<{ id: DateFilter; label: string; count?: number }>
            ).map((tab) => {
              const isActive = dateFilter === tab.id
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setDateFilter(tab.id)
                    setPage(1)
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs transition ${
                    isActive
                      ? 'bg-white font-bold text-ink shadow-sm'
                      : 'font-semibold text-muted hover:text-ink'
                  }`}
                >
                  <span>{tab.label}</span>
                  {tab.count !== undefined ? (
                    <span className="font-bold text-primary">{tab.count}</span>
                  ) : null}
                </button>
              )
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by payment method"
            value={paymentFilter}
            onChange={(e) => {
              setPaymentFilter(e.target.value)
              setPage(1)
            }}
            className="h-10 rounded-full border border-line bg-white px-4 text-xs font-bold text-ink focus:border-primary focus:outline-none"
          >
            <option value="">All payments</option>
            <option value="UPI">UPI</option>
            <option value="CARD">Card</option>
            <option value="CASH">Cash</option>
          </select>

          <select
            aria-label="Filter by staff"
            value={staffFilter}
            onChange={(e) => {
              setStaffFilter(e.target.value)
              setPage(1)
            }}
            className="h-10 rounded-full border border-line bg-white px-4 text-xs font-bold text-ink focus:border-primary focus:outline-none"
          >
            <option value="">All staff</option>
            {staffOptions.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by item category"
            value={itemFilter}
            onChange={(e) => {
              setItemFilter(e.target.value)
              setPage(1)
            }}
            className="h-10 rounded-full border border-line bg-white px-4 text-xs font-bold text-ink focus:border-primary focus:outline-none"
          >
            <option value="">All items</option>
            <option value="NEW_PHONE">New phone</option>
            <option value="OLD_PHONE">Old phone</option>
            <option value="OTHER_INVENTORY">Accessory</option>
          </select>
        </div>
      </div>

      {dateFilter === 'custom' ? (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-white p-3.5 shadow-sm ring-1 ring-line">
          <label className="flex items-center gap-2 text-xs font-semibold text-muted">
            From
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="h-9 rounded-lg border border-line px-2.5 text-xs text-ink"
            />
          </label>
          <label className="flex items-center gap-2 text-xs font-semibold text-muted">
            To
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="h-9 rounded-lg border border-line px-2.5 text-xs text-ink"
            />
          </label>
        </div>
      ) : null}

      {/* Bills Table */}
      <section className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-line">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] border-collapse text-left">
            <thead>
              <tr className="border-b border-line bg-[#FAF9FD] text-xs font-semibold text-muted">
                <th className="w-10 py-3.5 pl-5">
                  <input
                    type="checkbox"
                    checked={allVisibleSelected}
                    onChange={toggleSelectAllVisible}
                    aria-label="Select all visible bills"
                    className="size-4 cursor-pointer accent-primary"
                  />
                </th>
                <th className="px-4 py-3.5">Bill no.</th>
                <th className="px-4 py-3.5">Customer</th>
                <th className="px-4 py-3.5">Item</th>
                <th className="px-4 py-3.5">Paid by</th>
                <th className="px-4 py-3.5">Sold by</th>
                <th className="px-4 py-3.5">Time</th>
                <th className="px-5 py-3.5 text-right">Amount</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-line text-sm">
              {visibleBills.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-5 py-12 text-center text-sm text-muted">
                    {bills.length === 0
                      ? 'No bills yet. Click "+ New bill" to create your first bill.'
                      : 'No bills match the current filters.'}
                  </td>
                </tr>
              ) : (
                visibleBills.map((bill) => (
                  <tr
                    key={bill.id}
                    onClick={() => navigate(`/sales/${bill.id}`, { state: { bill } })}
                    className="cursor-pointer transition hover:bg-surface/70"
                  >
                    <td className="py-4 pl-5" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(bill.id)}
                        onChange={() => toggleSelectOne(bill.id)}
                        aria-label={`Select bill ${bill.billNo}`}
                        className="size-4 cursor-pointer accent-primary"
                      />
                    </td>

                    <td className="px-4 py-4 font-bold text-ink">{bill.billNo}</td>

                    <td className="px-4 py-4">
                      <div className="flex items-center gap-3">
                        <span
                          className={`flex size-9 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                            bill.isWalkIn ? 'bg-[#F5F4FA] text-muted' : 'bg-[#ECE9FF] text-primary'
                          }`}
                        >
                          {bill.isWalkIn ? (
                            <UserRound size={15} aria-hidden="true" />
                          ) : (
                            getInitials(bill.customerName)
                          )}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate font-bold text-ink">{bill.customerName}</p>
                          <p className="truncate text-xs text-muted">{bill.customerPhone}</p>
                        </div>
                      </div>
                    </td>

                    <td className="px-4 py-4 font-medium text-ink">{bill.itemName}</td>

                    <td className="px-4 py-4">
                      <span className="inline-flex items-center gap-1.5 font-medium text-body">
                        <PaymentIcon method={bill.paymentMethod} />
                        {paymentLabel(bill.paymentMethod)}
                      </span>
                    </td>

                    <td className="px-4 py-4 font-medium text-body">{bill.soldBy}</td>

                    <td className="px-4 py-4 text-body">{bill.timeLabel}</td>

                    <td className="px-5 py-4 text-right">
                      <div className="inline-flex items-center justify-end gap-2.5">
                        {bill.status === 'EDITED' ? (
                          <span className="rounded-full bg-[#ECE9FF] px-2.5 py-0.5 text-xs font-bold text-primary">
                            Edited
                          </span>
                        ) : null}

                        {bill.status === 'CANCELLED' ? (
                          <span className="rounded-full bg-danger-soft px-2.5 py-0.5 text-xs font-bold text-danger">
                            Cancelled
                          </span>
                        ) : null}

                        <span
                          className={`font-extrabold ${
                            bill.status === 'CANCELLED' ? 'text-muted line-through' : 'text-ink'
                          }`}
                        >
                          {CURRENCY.format(bill.amount)}
                        </span>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-3.5">
          <p className="text-xs font-medium text-muted">
            Showing {visibleBills.length} of {stats.billCount} bills
          </p>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex h-8 items-center justify-center rounded-full bg-white px-3.5 text-xs font-bold text-ink ring-1 ring-line transition hover:bg-[#f8f8fb] disabled:opacity-50"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={currentPage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex h-8 items-center justify-center rounded-full bg-white px-3.5 text-xs font-bold text-ink ring-1 ring-line transition hover:bg-[#f8f8fb] disabled:opacity-50"
            >
              Next
            </button>
          </div>
        </div>
      </section>
    </div>
  )
}
