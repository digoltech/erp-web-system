import { Check } from 'lucide-react'
import { Link, useLocation } from 'react-router'

interface AccountReadyLocationState {
  email?: string
}

export function AccoutReadypage() {
  const location = useLocation()
  const state = (location.state as AccountReadyLocationState | null) ?? null

  return (
    <div className="mx-auto flex w-[320px] max-w-full flex-col items-center">
      <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#ECF9F1]">
        <Check size={22} strokeWidth={2.5} className="text-[#22C55E]" aria-hidden="true" />
      </div>

      <div className="mt-5 w-full text-left">
        <h1 className="text-[24px] leading-[1.2] font-extrabold tracking-[-0.03em] text-ink">
          You&apos;re all set
        </h1>
        <p className="mt-2 text-[13px] leading-[1.45] text-muted">
          Your manager will add you to a store. Then you can start making bills.
        </p>
      </div>

      <Link
        to="/login"
        state={{
          email: state?.email,
          verifiedMessage: 'Account verified successfully. Please log in.',
        }}
        className="mt-4.5 inline-flex h-12 w-full cursor-pointer items-center justify-center rounded-3xl bg-primary px-4.5 text-[13px] font-bold whitespace-nowrap text-white shadow-[0_6px_16px_color-mix(in_srgb,#5B4BFF_30%,transparent)] transition active:scale-97"
      >
        Go to login
      </Link>
    </div>
  )
}
