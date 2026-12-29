import { ArrowLeftRight, ChevronRight, Flame, ReceiptText, Tag } from 'lucide-react'
import { useEffect, useMemo } from 'react'
import { Link, useOutletContext } from 'react-router'

import type { DashboardOutletContext } from '@/layouts/DashboardLayout'

interface StaffUser {
  name?: string
  role?: string
  storeId?: number | string | null
  storeName?: string | null
}

function readStoredUser(): StaffUser | null {
  try {
    const raw =
      window.localStorage.getItem('talktime.user') ?? window.sessionStorage.getItem('talktime.user')
    if (!raw) return null

    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null) return null
    return parsed as StaffUser
  } catch {
    return null
  }
}

function formatToday(): string {
  return new Date().toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  })
}

export function StaffDashboard() {
  const user = useMemo(() => readStoredUser(), [])
  const outlet = useOutletContext<DashboardOutletContext | undefined>()
  const setShellMeta = outlet?.setShellMeta
  const userName = user?.name?.trim() || 'Staff'
  const storeName =
    user?.storeName?.trim() || (user?.storeId ? `Store #${user.storeId}` : 'No store assigned')

  useEffect(() => {
    setShellMeta?.({
      homePath: '/dashboard/staff',
      storeName,
      userName,
      userRole: 'Staff',
      userInitials: userName.slice(0, 2).toUpperCase(),
    })
  }, [setShellMeta, storeName, userName])

  return (
    <div className="flex flex-col gap-4.5">
      <header className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-[26px] leading-[1.2] font-extrabold tracking-[-0.03em] text-ink md:text-[28px]">
            Hello, {userName}
          </h1>
          <p className="mt-0.75 text-sm text-muted">
            {formatToday()} · {storeName}
          </p>
        </div>
      </header>

      <section aria-label="Quick actions" className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-4">
        <Link
          to="/sales/new"
          className="flex min-h-17.5 items-center gap-3 rounded-[20px] bg-white px-4 shadow-[0_1px_2px_rgba(30,20,90,0.05),0_8px_24px_rgba(30,20,90,0.045)] transition-colors hover:bg-surface"
        >
          <span className="inline-flex size-9.5 shrink-0 items-center justify-center rounded-full bg-[color-mix(in_srgb,#5B4BFF_10%,white)] text-primary">
            <ReceiptText size={18} aria-hidden="true" />
          </span>
          <span>
            <span className="block font-bold text-ink">New bill</span>
            <span className="block text-[13px] text-muted">Sell a phone or accessory</span>
          </span>
        </Link>
        <Link
          to="/old-phones/add"
          className="flex min-h-17.5 items-center gap-3 rounded-[20px] bg-white px-4 shadow-[0_1px_2px_rgba(30,20,90,0.05),0_8px_24px_rgba(30,20,90,0.045)] transition-colors hover:bg-surface"
        >
          <span className="inline-flex size-9.5 shrink-0 items-center justify-center rounded-full bg-[#FFF1DE] text-[#964C00]">
            <ArrowLeftRight size={18} aria-hidden="true" />
          </span>
          <span>
            <span className="block font-bold text-ink">Buy old phone</span>
            <span className="block text-[13px] text-muted">Take a phone from customer</span>
          </span>
        </Link>
        <Link
          to="/discounts/new"
          className="flex min-h-17.5 items-center gap-3 rounded-[20px] bg-white px-4 shadow-[0_1px_2px_rgba(30,20,90,0.05),0_8px_24px_rgba(30,20,90,0.045)] transition-colors hover:bg-surface"
        >
          <span className="inline-flex size-9.5 shrink-0 items-center justify-center rounded-full bg-[color-mix(in_srgb,#5B4BFF_10%,white)] text-primary">
            <Tag size={18} aria-hidden="true" />
          </span>
          <span>
            <span className="block font-bold text-ink">Ask discount</span>
            <span className="block text-[13px] text-muted">Send to manager</span>
          </span>
        </Link>
        <Link
          to="/leads/new"
          className="flex min-h-17.5 items-center gap-3 rounded-[20px] bg-white px-4 shadow-[0_1px_2px_rgba(30,20,90,0.05),0_8px_24px_rgba(30,20,90,0.045)] transition-colors hover:bg-surface"
        >
          <span className="inline-flex size-9.5 shrink-0 items-center justify-center rounded-full bg-danger-soft text-danger">
            <Flame size={18} aria-hidden="true" />
          </span>
          <span>
            <span className="block font-bold text-ink">Add lead</span>
            <span className="block text-[13px] text-muted">Customer may buy later</span>
          </span>
        </Link>
      </section>

      <div className="grid items-start gap-4.5 2xl:grid-cols-[minmax(0,1.8fr)_minmax(290px,0.9fr)]">
        <div className="flex min-w-0 flex-col gap-4">
          <section className="overflow-hidden rounded-[20px] bg-white shadow-[0_1px_2px_rgba(30,20,90,0.05),0_8px_24px_rgba(30,20,90,0.045)]">
            <div className="flex items-center justify-between gap-3 px-5 pt-4.5 pb-3">
              <h2 className="text-base font-bold tracking-[-0.015em] text-ink">Needs you</h2>
              <Link to="/action-center" className="font-semibold text-primary hover:underline">
                See all
              </Link>
            </div>
            <div className="flex min-h-24 items-center justify-center border-t border-[#F0EFF5] px-5 py-5 text-center text-sm text-muted">
              Nothing needs your attention right now.
            </div>
          </section>

          <section className="overflow-hidden rounded-[20px] bg-white shadow-[0_1px_2px_rgba(30,20,90,0.05),0_8px_24px_rgba(30,20,90,0.045)]">
            <div className="flex items-center justify-between gap-3 px-5 pt-4.5 pb-3">
              <h2 className="text-base font-bold tracking-[-0.015em] text-ink">My latest bills</h2>
              <Link to="/sales" className="font-semibold text-primary hover:underline">
                All bills
              </Link>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] border-separate border-spacing-0 text-sm">
                <thead>
                  <tr className="bg-[#F8F7FB] text-left text-[13px] font-semibold text-muted">
                    <th scope="col" className="px-4 py-2.5">
                      Customer
                    </th>
                    <th scope="col" className="px-4 py-2.5">
                      Phone
                    </th>
                    <th scope="col" className="px-4 py-2.5">
                      Paid by
                    </th>
                    <th scope="col" className="px-4 py-2.5">
                      Time
                    </th>
                    <th scope="col" className="px-4 py-2.5 text-right">
                      Amount
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td colSpan={5} className="border-t border-[#F0EFF5] px-4 py-8 text-center">
                      <p className="font-semibold text-ink">No bills yet</p>
                      <p className="mt-1 text-[13px] text-muted">
                        Your completed sales will appear here.
                      </p>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
        </div>

        <aside className="flex min-w-0 flex-col gap-4">
          <section className="rounded-[20px] bg-white p-5 shadow-[0_1px_2px_rgba(30,20,90,0.05),0_8px_24px_rgba(30,20,90,0.045)]">
            <h2 className="text-sm font-semibold text-muted">My sales today</h2>
            <p className="mt-1 text-[28px] leading-tight font-extrabold tracking-[-0.03em] text-ink">
              —
            </p>
            <p className="mt-1 text-[13px] font-semibold text-muted">
              No sales have been recorded today.
            </p>
            <div className="mt-4 divide-y divide-[#F0EFF5] border-t border-[#F0EFF5] text-[13px]">
              <div className="flex justify-between gap-3 py-2.5">
                <span className="text-muted">Leads won this month</span>
                <span className="font-semibold text-ink">—</span>
              </div>
              <div className="flex justify-between gap-3 py-2.5">
                <span className="text-muted">Discounts asked</span>
                <span className="font-semibold text-ink">—</span>
              </div>
              <div className="flex justify-between gap-3 pt-2.5">
                <span className="text-muted">Old phones bought</span>
                <span className="font-semibold text-ink">—</span>
              </div>
            </div>
          </section>

          <section className="overflow-hidden rounded-[20px] bg-white shadow-[0_1px_2px_rgba(30,20,90,0.05),0_8px_24px_rgba(30,20,90,0.045)]">
            <div className="px-5 pt-4.5 pb-3">
              <h2 className="text-base font-bold tracking-[-0.015em] text-ink">Follow-ups today</h2>
            </div>
            <div className="flex min-h-20 items-center justify-center border-t border-[#F0EFF5] px-5 py-4 text-center text-sm text-muted">
              No follow-ups scheduled for today.
            </div>
            <Link
              to="/follow-ups"
              className="flex items-center justify-between border-t border-[#F0EFF5] px-5 py-3 text-[13px] font-semibold text-primary hover:bg-[#F8F7FB]"
            >
              Open follow-ups
              <ChevronRight size={16} aria-hidden="true" />
            </Link>
          </section>
        </aside>
      </div>
    </div>
  )
}
