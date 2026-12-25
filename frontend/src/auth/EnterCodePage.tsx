import {
  useEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type FormEvent,
  type KeyboardEvent,
} from 'react'
import { Link, useLocation, useNavigate } from 'react-router'

import { ApiError, api } from '@/lib/api'

const PENDING_SIGNUP_EMAIL_KEY = 'talktime.pendingSignupEmail'
const OTP_LENGTH = 6
const RESEND_COOLDOWN_SECONDS = 30

interface EnterCodeLocationState {
  email?: string
}

interface ApiMessageResponse {
  success: boolean
  message: string
}

function formatTimer(seconds: number): string {
  const mins = Math.floor(seconds / 60)
  const secs = seconds % 60
  return `${mins}:${secs.toString().padStart(2, '0')}`
}

export function EnterCodePage() {
  const navigate = useNavigate()
  const location = useLocation()
  const state = (location.state as EnterCodeLocationState | null) ?? null

  const initialEmail = state?.email ?? window.sessionStorage.getItem(PENDING_SIGNUP_EMAIL_KEY) ?? ''

  const [email, setEmail] = useState(initialEmail)
  const [hasPresetEmail] = useState(Boolean(initialEmail))
  const [digits, setDigits] = useState<string[]>(() => Array<string>(OTP_LENGTH).fill(''))
  const [secondsLeft, setSecondsLeft] = useState(RESEND_COOLDOWN_SECONDS)
  const [submitting, setSubmitting] = useState(false)
  const [resending, setResending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)

  const inputRefs = useRef<Array<HTMLInputElement | null>>([])

  useEffect(() => {
    if (secondsLeft <= 0) return
    const timer = window.setTimeout(() => setSecondsLeft((prev) => Math.max(0, prev - 1)), 1000)
    return () => window.clearTimeout(timer)
  }, [secondsLeft])

  function focusBox(index: number) {
    inputRefs.current[index]?.focus()
    inputRefs.current[index]?.select()
  }

  function handleDigitChange(index: number, rawValue: string) {
    const cleaned = rawValue.replace(/\D/g, '')
    setError(null)

    if (!cleaned) {
      setDigits((prev) => {
        const next = [...prev]
        next[index] = ''
        return next
      })
      return
    }

    const digit = cleaned.slice(-1)
    setDigits((prev) => {
      const next = [...prev]
      next[index] = digit
      return next
    })

    if (index < OTP_LENGTH - 1) {
      focusBox(index + 1)
    }
  }

  function handleKeyDown(index: number, event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Backspace' && !digits[index] && index > 0) {
      event.preventDefault()
      focusBox(index - 1)
    } else if (event.key === 'ArrowLeft' && index > 0) {
      event.preventDefault()
      focusBox(index - 1)
    } else if (event.key === 'ArrowRight' && index < OTP_LENGTH - 1) {
      event.preventDefault()
      focusBox(index + 1)
    }
  }

  function handlePaste(event: ClipboardEvent<HTMLInputElement>) {
    const pasted = event.clipboardData.getData('text').replace(/\D/g, '').slice(0, OTP_LENGTH)
    if (!pasted) return
    event.preventDefault()
    setError(null)

    setDigits(() => {
      const next = Array<string>(OTP_LENGTH).fill('')
      for (let i = 0; i < pasted.length; i += 1) {
        next[i] = pasted[i] ?? ''
      }
      return next
    })

    focusBox(Math.min(pasted.length, OTP_LENGTH - 1))
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setInfo(null)

    const trimmedEmail = email.trim().toLowerCase()
    const otp = digits.join('')

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Please enter the email address you signed up with.')
      return
    }
    if (otp.length !== OTP_LENGTH) {
      setError('Please enter the 6-digit code sent to your email.')
      return
    }

    setSubmitting(true)
    try {
      const response = await api<ApiMessageResponse>('/auth/confirm-registration', {
        method: 'POST',
        body: { email: trimmedEmail, otp },
      })

      window.sessionStorage.removeItem(PENDING_SIGNUP_EMAIL_KEY)
      navigate('/login', {
        replace: true,
        state: {
          email: trimmedEmail,
          verifiedMessage: response.message || 'Account verified successfully. Please log in.',
        },
      })
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message || 'Invalid or expired code. Please try again.')
      } else {
        setError('Unable to reach the server. Please try again.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  async function handleResend() {
    setError(null)
    setInfo(null)

    const trimmedEmail = email.trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Please enter your email address before resending.')
      return
    }

    setResending(true)
    try {
      const response = await api<ApiMessageResponse>('/auth/resend-signup-otp', {
        method: 'POST',
        body: { email: trimmedEmail },
      })
      setInfo(response.message || 'New OTP sent to your email.')
      setDigits(Array<string>(OTP_LENGTH).fill(''))
      setSecondsLeft(RESEND_COOLDOWN_SECONDS)
      focusBox(0)
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message || 'Could not resend code. Please try again.')
      } else {
        setError('Unable to reach the server. Please try again.')
      }
    } finally {
      setResending(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-[18px]">
      <div>
        <span className="text-[14px] font-semibold text-muted">Step 2 of 2</span>
        <h1 className="text-[32px] leading-[1.2] font-extrabold tracking-[-0.03em] text-ink">
          Enter the code
        </h1>
        <p className="mt-[3px] text-[15px] text-muted">
          {hasPresetEmail ? (
            <>
              We sent a 6-digit code to <strong className="font-bold text-ink">{email}</strong>
            </>
          ) : (
            'Enter your email and the 6-digit code we sent.'
          )}
        </p>
      </div>

      {!hasPresetEmail && (
        <div className="flex flex-col gap-[6px]">
          <label htmlFor="otp-email" className="text-[13px] font-semibold text-[#5F5C74]">
            Email
          </label>
          <div className="flex min-h-[44px] items-center gap-[9px] rounded-[14px] bg-white px-[14px] shadow-[inset_0_0_0_1px_#DDDAE8] transition-shadow focus-within:shadow-[inset_0_0_0_2px_#5B4BFF,0_0_0_4px_color-mix(in_srgb,#5B4BFF_10%,white)]">
            <input
              id="otp-email"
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
      )}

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
          {error}
        </div>
      )}

      <div className="flex gap-[10px]">
        {digits.map((digit, index) => (
          <div key={index} className="min-w-0 flex-1">
            <label htmlFor={`otp-${index}`} className="sr-only">
              Digit {index + 1}
            </label>
            <input
              ref={(element) => {
                inputRefs.current[index] = element
              }}
              id={`otp-${index}`}
              type="text"
              inputMode="numeric"
              autoComplete={index === 0 ? 'one-time-code' : 'off'}
              maxLength={1}
              value={digit}
              onChange={(event) => handleDigitChange(index, event.target.value)}
              onKeyDown={(event) => handleKeyDown(index, event)}
              onPaste={handlePaste}
              className="h-[60px] w-full rounded-[16px] bg-white text-center text-[24px] font-bold text-ink tabular-nums shadow-[inset_0_0_0_1px_#DDDAE8] transition-shadow outline-none focus:shadow-[inset_0_0_0_2px_#5B4BFF,0_0_0_4px_color-mix(in_srgb,#5B4BFF_10%,white)]"
            />
          </div>
        ))}
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="inline-flex h-12 w-full cursor-pointer items-center justify-center rounded-[24px] bg-primary px-[18px] text-[15px] font-bold whitespace-nowrap text-white shadow-[0_6px_16px_color-mix(in_srgb,#5B4BFF_30%,transparent)] transition active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60"
      >
        {submitting ? 'Verifying…' : 'Verify'}
      </button>

      <p className="text-center text-[14px] text-muted">
        {secondsLeft > 0 ? (
          <>Didn’t get it? Send again in {formatTimer(secondsLeft)}</>
        ) : (
          <>
            Didn’t get it?{' '}
            <button
              type="button"
              disabled={resending}
              onClick={handleResend}
              className="cursor-pointer font-semibold text-primary hover:underline disabled:opacity-60"
            >
              {resending ? 'Sending…' : 'Send again'}
            </button>
          </>
        )}
      </p>

      {!hasPresetEmail && (
        <p className="text-center text-[13px] text-muted">
          <Link to="/create-account" className="font-semibold text-primary hover:underline">
            Back to create account
          </Link>
        </p>
      )}
    </form>
  )
}
