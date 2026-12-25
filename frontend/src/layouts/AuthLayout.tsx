import { Outlet } from 'react-router'

export function AuthLayout() {
  return (
    <div className="flex min-h-screen flex-col bg-[#F3F2F8] font-sans text-ink md:flex-row">
      <section className="flex min-w-0 flex-none flex-col justify-between gap-6 bg-primary p-6 text-white md:flex-[1_1_46%] md:gap-10 md:p-14">
        <span className="self-start rounded-[20px] bg-white px-[18px] py-3">
          <img src="/logo-full.png" alt="Talk Time Mobile" className="block h-16 w-auto md:h-24" />
        </span>

        <div>
          <h2 className="max-w-[11em] text-[26px] leading-[1.08] font-extrabold tracking-[-0.04em] text-balance md:text-[46px]">
            Bills, stock and customers of every store, in one place.
          </h2>
          <p className="mt-4 max-w-[30em] text-[17px] leading-[1.45] text-white/95">
            Same login as the TalkTime app. What you do here shows in the app right away.
          </p>
        </div>
      </section>

      <section className="flex min-w-0 flex-1 items-start justify-center px-6 py-10 md:flex-[1_1_54%] md:items-center">
        <div className="flex w-[400px] max-w-full flex-col gap-[18px]">
          <Outlet />
        </div>
      </section>
    </div>
  )
}
