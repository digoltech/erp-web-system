import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'

import { ApiError, api } from '@/lib/api'

interface LoginResponse {
  success: boolean
  message: string
  data: {
    accessToken: string
    refreshToken: string
    user: {
      id: string
      role: string
      storeId: string | null
    }
  }
}

interface LoginLocationState {
  email?: string
  verifiedMessage?: string
}

const STORAGE_KEYS = {
  accessToken: 'talktime.accessToken',
  refreshToken: 'talktime.refreshToken',
  user: 'talktime.user',
}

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

export function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const state = (location.state as LoginLocationState | null) ?? null

  const [identifier, setIdentifier] = useState(state?.email ?? '')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [keepLoggedIn, setKeepLoggedIn] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(state?.verifiedMessage ?? null)
  const [needsVerification, setNeedsVerification] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setInfo(null)
    setNeedsVerification(false)

    const trimmedIdentifier = identifier.trim()
    if (!trimmedIdentifier) {
      setError('Email or phone number is required.')
      return
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.')
      return
    }

    setSubmitting(true)
    try {
      const response = await api<LoginResponse>('/auth/login', {
        method: 'POST',
        body: { identifier: trimmedIdentifier, password },
      })

      const targetStore = keepLoggedIn ? window.localStorage : window.sessionStorage
      const otherStore = keepLoggedIn ? window.sessionStorage : window.localStorage

      Object.values(STORAGE_KEYS).forEach((key) => otherStore.removeItem(key))
      targetStore.setItem(STORAGE_KEYS.accessToken, response.data.accessToken)
      targetStore.setItem(STORAGE_KEYS.refreshToken, response.data.refreshToken)
      targetStore.setItem(STORAGE_KEYS.user, JSON.stringify(response.data.user))

      navigate('/', { replace: true })
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message || 'Unable to log in. Please try again.')
        if (err.status === 401 && /not verified/i.test(err.message)) {
          setNeedsVerification(true)
        }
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
        <h1 className="text-[32px] leading-[1.2] font-extrabold tracking-[-0.03em] text-ink">
          Welcome back
        </h1>
        <p className="mt-[3px] text-[15px] text-muted">Log in to TalkTime</p>
      </div>

      {info && (
        <div
          role="status"
          className="rounded-[14px] bg-success-soft px-[14px] py-[10px] text-[13px] font-medium text-success"
        >
          {info}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-[14px] bg-danger-soft px-[14px] py-[10px] text-[13px] font-medium text-danger"
        >
          <p>{error}</p>
          {needsVerification && identifier.includes('@') && (
            <Link
              to="/enter-code"
              state={{ email: identifier.trim() }}
              className="mt-1 inline-block font-semibold text-primary hover:underline"
            >
              Enter verification code
            </Link>
          )}
        </div>
      )}

      <div className="flex flex-col gap-[6px]">
        <label htmlFor="login-identifier" className="text-[13px] font-semibold text-[#5F5C74]">
          Email or phone
        </label>
        <div className="flex min-h-[44px] items-center gap-[9px] rounded-[14px] bg-white px-[14px] shadow-[inset_0_0_0_1px_#DDDAE8] transition-shadow focus-within:shadow-[inset_0_0_0_2px_#5B4BFF,0_0_0_4px_color-mix(in_srgb,#5B4BFF_10%,white)]">
          <input
            id="login-identifier"
            name="identifier"
            type="text"
            autoComplete="username"
            placeholder="ravi@talktime.in"
            value={identifier}
            onChange={(event) => setIdentifier(event.target.value)}
            className="w-full min-w-0 bg-transparent text-[14px] leading-normal text-ink outline-none placeholder:text-[#77748B]"
          />
        </div>
      </div>

      <div className="flex flex-col gap-[6px]">
        <label htmlFor="login-password" className="text-[13px] font-semibold text-[#5F5C74]">
          Password
        </label>
        <div className="flex min-h-[44px] items-center gap-[9px] rounded-[14px] bg-white px-[14px] shadow-[inset_0_0_0_1px_#DDDAE8] transition-shadow focus-within:shadow-[inset_0_0_0_2px_#5B4BFF,0_0_0_4px_color-mix(in_srgb,#5B4BFF_10%,white)]">
          <input
            id="login-password"
            name="password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="current-password"
            placeholder="••••••••"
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

      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="flex cursor-pointer items-center gap-2 text-[14px] font-medium text-ink">
          <input
            type="checkbox"
            checked={keepLoggedIn}
            onChange={(event) => setKeepLoggedIn(event.target.checked)}
            className="h-[18px] w-[18px] cursor-pointer accent-[#5B4BFF]"
          />
          Keep me logged in
        </label>
        <button
          type="button"
          onClick={() =>
            setInfo(
              'Password reset screens are coming next. Use your registered email to reset once added.',
            )
          }
          className="cursor-pointer text-[14px] font-semibold whitespace-nowrap text-primary hover:underline"
        >
          Forgot password?
        </button>
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="inline-flex h-12 w-full cursor-pointer items-center justify-center rounded-[24px] bg-primary px-[18px] text-[15px] font-bold whitespace-nowrap text-white shadow-[0_6px_16px_color-mix(in_srgb,#5B4BFF_30%,transparent)] transition active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60"
      >
        {submitting ? 'Logging in…' : 'Log in'}
      </button>

      <p className="text-center text-[14px] text-muted">
        New here?{' '}
        <Link to="/create-account" className="font-semibold text-primary hover:underline">
          Create account
        </Link>
      </p>
    </form>
  )
}
