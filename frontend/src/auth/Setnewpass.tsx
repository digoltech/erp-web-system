import { Check, Eye, EyeOff } from 'lucide-react'
import { useState, type FormEvent } from 'react'

export function Setnewpass() {
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
  }

  const hasEightLetters = password.replace(/[^a-zA-Z]/g, '').length >= 8
  const hasNumber = /\d/.test(password)
  const passwordsMatch =
    confirmPassword.length > 0 && password.length > 0 && password === confirmPassword

  return (
    <form onSubmit={handleSubmit} noValidate className="mx-auto flex w-[320px] max-w-full flex-col">
      <div>
        <h1 className="text-[24px] leading-[1.2] font-extrabold tracking-[-0.03em] text-ink">
          Set new password
        </h1>
        <p className="mt-1 text-[13px] leading-[1.45] text-muted">
          Use the code we sent to your email.
        </p>
      </div>

      <div className="mt-4 flex flex-col gap-1.5">
        <label htmlFor="reset-code" className="text-[13px] font-semibold text-[#5F5C74]">
          Code from email
        </label>
        <div className="flex min-h-11 items-center rounded-[14px] bg-white px-3.5 shadow-[inset_0_0_0_1px_#DDDAE8]">
          <input
            id="reset-code"
            name="code"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder="482 913"
            value={code}
            onChange={(event) => setCode(event.target.value)}
            className="w-full min-w-0 bg-transparent text-[13px] leading-normal text-ink outline-none placeholder:text-[#77748B]"
          />
        </div>
      </div>

      <div className="mt-3.5 flex flex-col gap-1.5">
        <label htmlFor="new-password" className="text-[13px] font-semibold text-[#5F5C74]">
          New password
        </label>
        <div
          className={`flex min-h-11 items-center rounded-[14px] bg-white px-3.5 shadow-[inset_0_0_0_1px_#DDDAE8] transition-shadow ${
            password ? 'focus-within:shadow-[inset_0_0_0_2px_#5B4BFF]' : ''
          }`}
        >
          <input
            id="new-password"
            name="password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            placeholder="••••••••••"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="w-full min-w-0 bg-transparent text-[13px] leading-normal text-ink outline-none placeholder:text-[#77748B]"
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            className="ml-2 flex shrink-0 cursor-pointer items-center text-primary"
          >
            {showPassword ? (
              <EyeOff size={15} aria-hidden="true" />
            ) : (
              <Eye size={15} aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      <div className="mt-3.5 flex flex-col gap-1.5">
        <label htmlFor="confirm-password" className="text-[13px] font-semibold text-[#5F5C74]">
          Type it again
        </label>
        <div
          className={`flex min-h-11 items-center rounded-[14px] bg-white px-3.5 shadow-[inset_0_0_0_1px_#DDDAE8] ${
            passwordsMatch ? 'shadow-[inset_0_0_0_1px_#22C55E]' : ''
          }`}
        >
          <input
            id="confirm-password"
            name="confirmPassword"
            type={showConfirmPassword ? 'text' : 'password'}
            autoComplete="new-password"
            placeholder="••••••••••"
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            className="w-full min-w-0 bg-transparent text-[13px] leading-normal text-ink outline-none placeholder:text-[#77748B]"
          />
          {passwordsMatch ? (
            <Check size={15} strokeWidth={2.5} className="ml-2 shrink-0 text-[#22C55E]" aria-hidden="true" />
          ) : (
            <button
              type="button"
              onClick={() => setShowConfirmPassword((prev) => !prev)}
              aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
              className="ml-2 flex shrink-0 cursor-pointer items-center text-primary"
            >
              {showConfirmPassword ? (
                <EyeOff size={15} aria-hidden="true" />
              ) : (
                <Eye size={15} aria-hidden="true" />
              )}
            </button>
          )}
        </div>
      </div>

      <div className="mt-3.5 flex flex-col gap-1.5 text-[13px] text-[#22C55E]">
        <p className="flex items-center gap-2">
          <Check size={14} strokeWidth={2.5} aria-hidden="true" />
          At least 8 letters
        </p>
        <p className="flex items-center gap-2">
          <Check size={14} strokeWidth={2.5} aria-hidden="true" />
          One number
        </p>
        <p className="flex items-center gap-2">
          <Check size={14} strokeWidth={2.5} aria-hidden="true" />
          Both match
        </p>
      </div>

      <button
        type="submit"
        disabled={!hasEightLetters || !hasNumber || !passwordsMatch}
        className="mt-3.5 inline-flex h-12 w-full cursor-pointer items-center justify-center rounded-3xl bg-primary px-4.5 text-[13px] font-bold whitespace-nowrap text-white shadow-[0_6px_16px_color-mix(in_srgb,#5B4BFF_30%,transparent)] transition active:scale-97 disabled:cursor-not-allowed disabled:opacity-60"
      >
        Save password
      </button>
    </form>
  )
}
