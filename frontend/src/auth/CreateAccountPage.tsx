import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'

import { ApiError, api } from '@/lib/api'

const PENDING_SIGNUP_EMAIL_KEY = 'talktime.pendingSignupEmail'

function EyeIcon({ visible }: { visible: boolean }) {
  if (visible) {
    return (
      <svg
        width="17"
        height="17"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M17.94 17.94A10.94 10.94 0 0 1 12 19c-6 0-10-7-10-7a21.77 21.77 0 0 1 5.06-5.94" />
        <path d="M9.9 4.24A10.94 10.94 0 0 1 12 4c6 0 10 7 10 7a21.8 21.8 0 0 1-2.16 3.19" />
        <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
        <path d="M1 1l22 22" />
      </svg>
    )
  }

  return (
    <svg
      width="17"
      height="17"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  )
}

function normalizeIndianPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '')
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2)
  }
  return digits
}

export function CreateAccountPage() {
  const navigate = useNavigate()

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)

    const trimmedName = name.trim()
    const trimmedEmail = email.trim().toLowerCase()
    const normalizedPhone = normalizeIndianPhone(phone)

    if (trimmedName.length < 2) {
      setError('Name must be at least 2 characters.')
      return
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Please enter a valid email address.')
      return
    }
    if (!/^[6-9]\d{9}$/.test(normalizedPhone)) {
      setError('Please enter a valid 10-digit Indian phone number.')
      return
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.')
      return
    }

    setSubmitting(true)
    try {
      await api('/auth/signup', {
        method: 'POST',
        body: {
          name: trimmedName,
          email: trimmedEmail,
          phoneNumber: normalizedPhone,
          password,
          role: 'EMPLOYEE',
        },
      })

      window.sessionStorage.setItem(PENDING_SIGNUP_EMAIL_KEY, trimmedEmail)
      navigate('/enter-code', { state: { email: trimmedEmail } })
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message || 'Unable to create account. Please try again.')
      } else {
        setError('Unable to reach the server. Please try again.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-[18px]">
      <div>
        <span className="text-[14px] font-semibold text-muted">Step 1 of 2</span>
        <h1 className="text-[32px] leading-[1.2] font-extrabold tracking-[-0.03em] text-ink">
          Create account
        </h1>
        <p className="mt-[3px] text-[15px] text-muted">We will send a code to your email.</p>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-[14px] bg-danger-soft px-[14px] py-[10px] text-[13px] font-medium text-danger"
        >
          {error}
        </div>
      )}

      <div className="flex flex-col gap-[6px]">
        <label htmlFor="signup-name" className="text-[13px] font-semibold text-[#5F5C74]">
          Full name
        </label>
        <div className="flex min-h-[44px] items-center gap-[9px] rounded-[14px] bg-white px-[14px] shadow-[inset_0_0_0_1px_#DDDAE8] transition-shadow focus-within:shadow-[inset_0_0_0_2px_#5B4BFF,0_0_0_4px_color-mix(in_srgb,#5B4BFF_10%,white)]">
          <input
            id="signup-name"
            name="name"
            type="text"
            autoComplete="name"
            placeholder="Ravi Patel"
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="w-full min-w-0 bg-transparent text-[14px] leading-normal text-ink outline-none placeholder:text-[#77748B]"
          />
        </div>
      </div>

      <div className="flex flex-col gap-[6px]">
        <label htmlFor="signup-email" className="text-[13px] font-semibold text-[#5F5C74]">
          Email
        </label>
        <div className="flex min-h-[44px] items-center gap-[9px] rounded-[14px] bg-white px-[14px] shadow-[inset_0_0_0_1px_#DDDAE8] transition-shadow focus-within:shadow-[inset_0_0_0_2px_#5B4BFF,0_0_0_4px_color-mix(in_srgb,#5B4BFF_10%,white)]">
          <input
            id="signup-email"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="ravi@talktime.in"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className="w-full min-w-0 bg-transparent text-[14px] leading-normal text-ink outline-none placeholder:text-[#77748B]"
          />
        </div>
      </div>

      <div className="flex flex-col gap-[6px]">
        <label htmlFor="signup-phone" className="text-[13px] font-semibold text-[#5F5C74]">
          Phone
        </label>
        <div className="flex min-h-[44px] items-center gap-[9px] rounded-[14px] bg-white px-[14px] shadow-[inset_0_0_0_1px_#DDDAE8] transition-shadow focus-within:shadow-[inset_0_0_0_2px_#5B4BFF,0_0_0_4px_color-mix(in_srgb,#5B4BFF_10%,white)]">
          <span className="shrink-0 text-[14px] font-semibold text-muted">+91</span>
          <input
            id="signup-phone"
            name="phoneNumber"
            type="tel"
            autoComplete="tel-national"
            inputMode="numeric"
            placeholder="98765 43210"
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            className="w-full min-w-0 bg-transparent text-[14px] leading-normal text-ink outline-none placeholder:text-[#77748B]"
          />
        </div>
      </div>

      <div className="flex flex-col gap-[6px]">
        <label htmlFor="signup-password" className="text-[13px] font-semibold text-[#5F5C74]">
          Password
        </label>
        <div className="flex min-h-[44px] items-center gap-[9px] rounded-[14px] bg-white px-[14px] shadow-[inset_0_0_0_1px_#DDDAE8] transition-shadow focus-within:shadow-[inset_0_0_0_2px_#5B4BFF,0_0_0_4px_color-mix(in_srgb,#5B4BFF_10%,white)]">
          <input
            id="signup-password"
            name="password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            placeholder="Make a strong password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="w-full min-w-0 bg-transparent text-[14px] leading-normal text-ink outline-none placeholder:text-[#77748B]"
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            className="flex shrink-0 cursor-pointer items-center text-primary"
          >
            <EyeIcon visible={showPassword} />
          </button>
        </div>
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="inline-flex h-12 w-full cursor-pointer items-center justify-center rounded-[24px] bg-primary px-[18px] text-[15px] font-bold whitespace-nowrap text-white shadow-[0_6px_16px_color-mix(in_srgb,#5B4BFF_30%,transparent)] transition active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60"
      >
        {submitting ? 'Sending code…' : 'Send code to email'}
      </button>

      <p className="text-center text-[14px] text-muted">
        Have an account?{' '}
        <Link to="/login" className="font-semibold text-primary hover:underline">
          Log in
        </Link>
      </p>
    </form>
  )
}
