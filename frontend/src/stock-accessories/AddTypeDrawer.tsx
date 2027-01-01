import { Plus, X } from 'lucide-react'
import { useState, type FormEvent } from 'react'

const RAM_OPTIONS = ['4 GB', '6 GB', '8 GB', '12 GB']
const STORAGE_OPTIONS = ['64 GB', '128 GB', '256 GB', '512 GB']

export interface VariantDraft {
  id?: number
  ram: string
  storage: string
  color: string
  price: number
  stock: number
  stockThreshold: number
}

interface AddTypeDrawerProps {
  open: boolean
  brand: string
  model: string
  initialVariant?: {
    id: number
    ram: string
    storage: string
    color: string
    price: number | string
    stock: number
    stockThreshold: number
  } | null
  saving: boolean
  error: string | null
  onClose: () => void
  onSave: (draft: VariantDraft) => void
}

export function AddTypeDrawer({
  open,
  brand,
  model,
  initialVariant,
  saving,
  error,
  onClose,
  onSave,
}: AddTypeDrawerProps) {
  const [ram, setRam] = useState(initialVariant?.ram || '8 GB')
  const [storage, setStorage] = useState(initialVariant?.storage || '256 GB')
  const [color, setColor] = useState(initialVariant?.color || '')
  const [price, setPrice] = useState(initialVariant ? String(initialVariant.price ?? '') : '')
  const [stock, setStock] = useState(initialVariant ? String(initialVariant.stock ?? 0) : '')
  const [threshold, setThreshold] = useState(
    initialVariant ? String(initialVariant.stockThreshold ?? 2) : '2',
  )
  const [localError, setLocalError] = useState<string | null>(null)

  if (!open) return null

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setLocalError(null)

    const trimmedColor = color.trim()
    const numericPrice = Number(price)
    const numericStock = Number(stock)
    const numericThreshold = Number(threshold)

    if (!trimmedColor) {
      setLocalError('Colour is required.')
      return
    }
    if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
      setLocalError('Please enter a valid price.')
      return
    }
    if (!Number.isFinite(numericStock) || numericStock < 0) {
      setLocalError('Stock count must be 0 or more.')
      return
    }

    onSave({
      ...(initialVariant?.id ? { id: initialVariant.id } : {}),
      ram,
      storage,
      color: trimmedColor,
      price: numericPrice,
      stock: Math.floor(numericStock),
      stockThreshold:
        Number.isFinite(numericThreshold) && numericThreshold >= 0
          ? Math.floor(numericThreshold)
          : 2,
    })
  }

  const displayError = localError ?? error

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end bg-[#14102D]/40 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drawer-title"
    >
      <div className="flex h-full w-full max-w-105 flex-col bg-white p-6 shadow-[-12px_0_40px_rgba(30,20,90,0.18)]">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="drawer-title" className="text-xl font-extrabold tracking-[-0.02em] text-ink">
              {initialVariant ? 'Edit type' : 'Add a new type'}
            </h2>
            <p className="mt-0.5 text-sm text-muted">
              {brand} · {model}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="inline-flex size-9 cursor-pointer items-center justify-center rounded-full bg-[#F3F2F8] text-ink hover:bg-[#E9E7F2]"
          >
            <X size={17} aria-hidden="true" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          noValidate
          className="mt-5 flex flex-1 flex-col gap-4 overflow-y-auto"
        >
          {displayError && (
            <div
              role="alert"
              className="rounded-xl bg-danger-soft px-3.5 py-2.5 text-[13px] font-medium text-danger"
            >
              {displayError}
            </div>
          )}

          <div>
            <span className="text-[13px] font-semibold text-[#5F5C74]">RAM</span>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {RAM_OPTIONS.map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setRam(option)}
                  className={`inline-flex h-9 cursor-pointer items-center rounded-full px-4 text-sm font-semibold transition-colors ${
                    ram === option
                      ? 'bg-primary text-white shadow-[0_4px_12px_color-mix(in_srgb,#5B4BFF_28%,transparent)]'
                      : 'bg-white text-ink shadow-[inset_0_0_0_1px_#DDDAE8] hover:bg-surface'
                  }`}
                >
                  {option}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="text-[13px] font-semibold text-[#5F5C74]">Storage</span>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {STORAGE_OPTIONS.map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setStorage(option)}
                  className={`inline-flex h-9 cursor-pointer items-center rounded-full px-4 text-sm font-semibold transition-colors ${
                    storage === option
                      ? 'bg-primary text-white shadow-[0_4px_12px_color-mix(in_srgb,#5B4BFF_28%,transparent)]'
                      : 'bg-white text-ink shadow-[inset_0_0_0_1px_#DDDAE8] hover:bg-surface'
                  }`}
                >
                  {option}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="variant-color" className="text-[13px] font-semibold text-[#5F5C74]">
              Colour
            </label>
            <input
              id="variant-color"
              type="text"
              placeholder="e.g. Navy"
              value={color}
              onChange={(event) => setColor(event.target.value)}
              className="h-11 rounded-xl bg-white px-3.5 text-sm text-ink shadow-[inset_0_0_0_1px_#DDDAE8] outline-none focus:shadow-[inset_0_0_0_2px_#5B4BFF]"
            />
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="variant-price" className="text-[13px] font-semibold text-[#5F5C74]">
                Price
              </label>
              <div className="flex h-11 items-center gap-1.5 rounded-xl bg-white px-3 shadow-[inset_0_0_0_1px_#DDDAE8] focus-within:shadow-[inset_0_0_0_2px_#5B4BFF]">
                <span className="text-sm font-semibold text-muted">₹</span>
                <input
                  id="variant-price"
                  type="number"
                  min="1"
                  placeholder="33999"
                  value={price}
                  onChange={(event) => setPrice(event.target.value)}
                  className="w-full min-w-0 bg-transparent text-sm text-ink outline-none"
                />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="variant-stock" className="text-[13px] font-semibold text-[#5F5C74]">
                How many?
              </label>
              <input
                id="variant-stock"
                type="number"
                min="0"
                placeholder="0"
                value={stock}
                onChange={(event) => setStock(event.target.value)}
                className="h-11 rounded-xl bg-white px-3 text-sm text-ink shadow-[inset_0_0_0_1px_#DDDAE8] outline-none focus:shadow-[inset_0_0_0_2px_#5B4BFF]"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="variant-threshold"
                className="text-[13px] font-semibold text-[#5F5C74]"
              >
                Alert below
              </label>
              <input
                id="variant-threshold"
                type="number"
                min="0"
                placeholder="2"
                value={threshold}
                onChange={(event) => setThreshold(event.target.value)}
                className="h-11 rounded-xl bg-white px-3 text-sm text-ink shadow-[inset_0_0_0_1px_#DDDAE8] outline-none focus:shadow-[inset_0_0_0_2px_#5B4BFF]"
              />
            </div>
          </div>

          <div className="mt-auto flex items-center justify-end gap-2.5 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-10 cursor-pointer items-center justify-center rounded-full bg-white px-4.5 text-sm font-bold text-ink shadow-[inset_0_0_0_1px_#DDDAE8] hover:bg-surface"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-primary px-4.5 text-sm font-bold text-white shadow-[0_6px_16px_color-mix(in_srgb,#5B4BFF_30%,transparent)] disabled:opacity-60"
            >
              <Plus size={16} strokeWidth={2.4} aria-hidden="true" />
              <span>{saving ? 'Saving…' : initialVariant ? 'Save type' : 'Add type'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
