import { Mail } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'

import { ApiError, api } from '@/lib/api'

interface ForgotPasswordLocationState {
  email?: string
}

interface ApiMessageResponse {
  success: boolean
  message: string
}

export function ForgotPasswordpage() {
  const navigate = useNavigate()
  const location = useLocation()
  const state = (location.state as ForgotPasswordLocationState | null) ?? null
  const [email, setEmail] = useState(state?.email ?? '')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)

    const trimmedEmail = email.trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Enter a valid email address.')
      return
    }

    setSubmitting(true)
    try {
      await api<ApiMessageResponse>('/auth/forgot-password', {
        method: 'POST',
        body: { email: trimmedEmail },
      })
      navigate('/reset-password', { state: { email: trimmedEmail } })
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message || 'Unable to send a reset code. Please try again.'
          : 'Unable to reach the server. Please try again.',
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="mx-auto flex w-[320px] max-w-full flex-col">
      <div>
        <h1 className="text-[24px] leading-[1.2] font-extrabold tracking-[-0.03em] text-ink">
          Forgot password?
        </h1>
        <p className="mt-1 text-[13px] leading-[1.45] text-muted">
          Enter your email. We will send a code to reset
          <br className="hidden sm:block" /> your password.
        </p>
      </div>

      <div className="mt-4 flex flex-col gap-1.5">
        <label htmlFor="forgot-email" className="text-[13px] font-semibold text-[#5F5C74]">
          Email
        </label>
        <div className="flex min-h-11 items-center gap-2.25 rounded-[14px] bg-white px-3.5 shadow-[inset_0_0_0_2px_#5B4BFF,0_0_0_4px_color-mix(in_srgb,#5B4BFF_10%,white)]">
          <input
            id="forgot-email"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="ravi@talktime.in"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className="w-full min-w-0 bg-transparent text-[13px] leading-normal text-ink outline-none placeholder:text-[#77748B]"
          />
          <Mail size={14} strokeWidth={2} className="shrink-0 text-primary" aria-hidden="true" />
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-3 rounded-[14px] bg-danger-soft px-3.5 py-2.5 text-[13px] font-medium text-danger"
        >
          {error}
        </div>
      )}

      <button
        type="submit"
        disabled={submitting}
        className="mt-3.5 inline-flex h-12 w-full cursor-pointer items-center justify-center rounded-3xl bg-primary px-4.5 text-[13px] font-bold whitespace-nowrap text-white shadow-[0_6px_16px_color-mix(in_srgb,#5B4BFF_30%,transparent)] transition active:scale-97 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {submitting ? 'Sending…' : 'Send code'}
      </button>

      <Link
        to="/login"
        className="mt-4 text-center text-[13px] font-semibold text-primary hover:underline"
      >
        Back to login
      </Link>
    </form>
  )
}
