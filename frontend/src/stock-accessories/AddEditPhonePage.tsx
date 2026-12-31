import { Camera, Check, ChevronRight, Plus, Smartphone, Trash2 } from 'lucide-react'
import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'

import { ApiError, api } from '@/lib/api'

const BRAND_PRESETS = ['Samsung', 'Apple', 'Xiaomi', 'Vivo', 'Oppo']
const RAM_OPTIONS = ['4 GB', '6 GB', '8 GB', '12 GB']
const STORAGE_OPTIONS = ['64 GB', '128 GB', '256 GB', '512 GB']

interface StoreOption {
  id: number
  name: string
}

interface StoresListResponse {
  data?: StoreOption[]
}

interface ExtraVariantRow {
  ram: string
  storage: string
  color: string
  price: string
  stock: string
  stockThreshold: string
}

interface NewPhoneDetailResponse {
  data?: {
    brand: string
    model: string
    baseColor: string
    baseRam: string
    baseStorage: string
    basePrice: number | string
    basePhoto?: string | null
    totalStock: number
    spec?: {
      screenType?: string | null
      screenSize?: string | null
      refreshRate?: string | null
      battery?: string | null
      rearCamera?: string | null
      companyWarrantyPeriod?: string | null
      shopWarrantyPeriod?: string | null
    } | null
  }
}

function readAccessToken(): string | null {
  try {
    return (
      window.localStorage.getItem('talktime.accessToken') ??
      window.sessionStorage.getItem('talktime.accessToken')
    )
  } catch {
    return null
  }
}

function readStoredUser(): { role?: string; storeId?: number | string | null } | null {
  try {
    const raw =
      window.localStorage.getItem('talktime.user') ?? window.sessionStorage.getItem('talktime.user')
    return raw ? (JSON.parse(raw) as { role?: string; storeId?: number | string | null }) : null
  } catch {
    return null
  }
}

function formatINR(value: number | string | null | undefined): string {
  const num = Number(value ?? 0)
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Number.isFinite(num) ? num : 0)
}

function compressImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(objectUrl)
      const maxSize = 480
      const scale = Math.min(1, maxSize / Math.max(img.width, img.height))
      const width = Math.max(1, Math.round(img.width * scale))
      const height = Math.max(1, Math.round(img.height * scale))

      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        reject(new Error('Could not process image.'))
        return
      }
      ctx.drawImage(img, 0, 0, width, height)
      resolve(canvas.toDataURL('image/jpeg', 0.75))
    }
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      reject(new Error('Could not read selected image.'))
    }
    img.src = objectUrl
  })
}

export function AddEditPhonePage() {
  const { id } = useParams<{ id: string }>()
  const isEditing = Boolean(id)
  const navigate = useNavigate()

  const [brand, setBrand] = useState('Samsung')
  const [customBrand, setCustomBrand] = useState('')
  const [showMoreBrand, setShowMoreBrand] = useState(false)
  const [model, setModel] = useState('')
  const [stores, setStores] = useState<StoreOption[]>([])
  const [storeId, setStoreId] = useState<string>(() => {
    const user = readStoredUser()
    return user?.storeId ? String(user.storeId) : ''
  })

  const [ram, setRam] = useState('8 GB')
  const [storage, setStorage] = useState('128 GB')
  const [color, setColor] = useState('')
  const [price, setPrice] = useState('')
  const [stock, setStock] = useState('')
  const [stockThreshold, setStockThreshold] = useState('2')
  const [extraVariants, setExtraVariants] = useState<ExtraVariantRow[]>([])

  const [screen, setScreen] = useState('')
  const [battery, setBattery] = useState('')
  const [camera, setCamera] = useState('')
  const [warranty, setWarranty] = useState('')

  const [photoPreview, setPhotoPreview] = useState<string | null>(null)
  const [loading, setLoading] = useState(() => isEditing && Boolean(id && readAccessToken()))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const token = readAccessToken()
    if (!token) return
    api<StoresListResponse>('/stores?page=1&limit=50', { token })
      .then((res) => {
        const list = res.data ?? []
        setStores(list)
        setStoreId((prev) => prev || (list[0]?.id ? String(list[0].id) : ''))
      })
      .catch(() => {
        // ignore store fetch failure; user.storeId may still be set
      })
  }, [])

  useEffect(() => {
    if (!isEditing || !id) return
    const token = readAccessToken()
    if (!token) return

    api<NewPhoneDetailResponse>(`/newPhones/${id}`, { token })
      .then((res) => {
        const data = res.data
        if (!data) return
        if (BRAND_PRESETS.includes(data.brand)) {
          setBrand(data.brand)
          setShowMoreBrand(false)
        } else {
          setShowMoreBrand(true)
          setCustomBrand(data.brand)
        }
        setModel(data.model ?? '')
        setRam(data.baseRam || '8 GB')
        setStorage(data.baseStorage || '128 GB')
        setColor(data.baseColor || '')
        setPrice(data.basePrice !== undefined ? String(data.basePrice) : '')
        setStock(data.totalStock !== undefined ? String(data.totalStock) : '')
        setPhotoPreview(data.basePhoto ?? null)

        const spec = data.spec
        if (spec) {
          setScreen(
            [spec.screenSize, spec.screenType, spec.refreshRate].filter(Boolean).join(' · '),
          )
          setBattery(spec.battery ?? '')
          setCamera(spec.rearCamera ?? '')
          setWarranty(
            [spec.companyWarrantyPeriod, spec.shopWarrantyPeriod].filter(Boolean).join(' + '),
          )
        }
      })
      .catch((err) => {
        setError(err instanceof ApiError ? err.message : 'Could not load phone for editing.')
      })
      .finally(() => {
        setLoading(false)
      })
  }, [id, isEditing])

  function handlePhotoChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
    setError(null)
    compressImageFile(file)
      .then((compressed) => {
        setPhotoPreview(compressed)
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Could not process selected photo.')
      })
  }

  function handleAddExtraVariant() {
    setExtraVariants((prev) => [
      ...prev,
      { ram, storage, color: '', price, stock: '0', stockThreshold: stockThreshold || '2' },
    ])
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)

    const token = readAccessToken()
    if (!token) {
      setError('Please log in first to save a phone.')
      return
    }

    const finalBrand = (showMoreBrand ? customBrand : brand).trim()
    const finalModel = model.trim()
    const finalColor = color.trim()
    const numericStoreId = Number(storeId)
    const numericPrice = Number(price)
    const numericStock = Number(stock || 0)
    const numericThreshold = Number(stockThreshold || 2)

    if (!Number.isInteger(numericStoreId) || numericStoreId <= 0) {
      setError('Please select a store (create a store first if none exist).')
      return
    }
    if (!finalBrand) {
      setError('Please choose or enter a brand.')
      return
    }
    if (!finalModel) {
      setError('Model name is required.')
      return
    }
    if (!finalColor) {
      setError('Colour is required.')
      return
    }
    if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
      setError('Please enter a valid price.')
      return
    }
    if (!Number.isFinite(numericStock) || numericStock < 0) {
      setError('Stock count must be 0 or more.')
      return
    }

    const baseVariant = {
      ram,
      storage,
      color: finalColor,
      price: numericPrice,
      stock: Math.floor(numericStock),
      stockThreshold: Number.isFinite(numericThreshold) ? Math.floor(numericThreshold) : 2,
      isBase: true,
    }

    const additionalVariants = extraVariants
      .filter((v) => v.color.trim() && Number(v.price) > 0)
      .map((v) => ({
        ram: v.ram,
        storage: v.storage,
        color: v.color.trim(),
        price: Number(v.price),
        stock: Math.max(0, Math.floor(Number(v.stock || 0))),
        stockThreshold: Math.max(0, Math.floor(Number(v.stockThreshold || 2))),
        isBase: false,
      }))

    const specPayload: Record<string, unknown> = {}
    if (screen.trim()) specPayload.screenType = screen.trim()
    if (battery.trim()) specPayload.battery = battery.trim()
    if (camera.trim()) specPayload.rearCamera = camera.trim()
    if (warranty.trim()) {
      const numericWarranty = Number(warranty.trim())
      if (Number.isInteger(numericWarranty) && numericWarranty >= 0) {
        specPayload.companyWarrantyPeriod = numericWarranty
      } else {
        specPayload.extraDetails = { warranty: warranty.trim() }
      }
    }

    const payload = {
      brand: finalBrand,
      model: finalModel,
      baseColor: finalColor,
      baseRam: ram,
      baseStorage: storage,
      basePrice: numericPrice,
      storeId: numericStoreId,
      ...(photoPreview ? { basePhoto: photoPreview } : {}),
      variants: [baseVariant, ...additionalVariants],
      ...(Object.keys(specPayload).length > 0 ? { spec: specPayload } : {}),
    }

    setSaving(true)
    try {
      if (isEditing && id) {
        await api(`/newPhones/${id}`, { method: 'PATCH', token, body: payload })
        navigate(`/stock/${id}`, { replace: true })
      } else {
        await api('/newPhones/add', { method: 'POST', token, body: payload })
        navigate('/stock', { replace: true })
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save phone.')
    } finally {
      setSaving(false)
    }
  }

  const effectiveBrand = (showMoreBrand ? customBrand : brand).trim() || 'Brand'
  const effectiveModel = model.trim() || 'New phone'
  const effectiveSpec = `${ram} / ${storage}${color.trim() ? ` · ${color.trim()}` : ''}`

  if (loading) {
    return (
      <section className="rounded-[20px] bg-white px-6 py-12 text-center text-sm text-muted shadow-[0_1px_2px_rgba(30,20,90,0.05)]">
        Loading phone…
      </section>
    )
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4.5">
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="min-w-0">
          <nav
            aria-label="Breadcrumb"
            className="mb-1 flex items-center gap-1.5 text-xs text-muted"
          >
            <Link to="/stock" className="hover:text-ink hover:underline">
              Stock
            </Link>
            <ChevronRight size={13} aria-hidden="true" />
            <span className="font-semibold text-body">
              {isEditing ? 'Edit phone' : 'Add phone'}
            </span>
          </nav>

          <h1 className="text-[26px] leading-tight font-extrabold tracking-[-0.03em] text-ink md:text-[28px]">
            {isEditing ? 'Edit phone' : 'Add phone'}
          </h1>
          <p className="mt-0.75 text-sm text-muted">
            It shows in stock and in new bill after saving
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            to={isEditing && id ? `/stock/${id}` : '/stock'}
            className="inline-flex h-10 items-center justify-center rounded-full bg-white px-4.5 font-bold text-ink shadow-[0_1px_2px_rgba(30,20,90,0.08),0_0_0_1px_#E9E7F1] hover:bg-[#F8F8FB]"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex h-10 cursor-pointer items-center justify-center gap-1.75 rounded-full bg-primary px-5 font-bold text-white shadow-[0_6px_16px_color-mix(in_srgb,#5B4BFF_30%,transparent)] transition active:scale-97 disabled:opacity-60"
          >
            <Check size={16} strokeWidth={2.5} aria-hidden="true" />
            <span>{saving ? 'Saving…' : 'Save'}</span>
          </button>
        </div>
      </header>

      {error && (
        <div
          role="alert"
          className="rounded-2xl bg-danger-soft px-4 py-3 text-[13px] font-medium text-danger"
        >
          {error}
        </div>
      )}

      <div className="flex flex-wrap items-start gap-4.5">
        <div className="flex min-w-0 flex-[999_1_580px] flex-col gap-4">
          <section className="rounded-[20px] bg-white p-5 shadow-[0_1px_2px_rgba(30,20,90,0.05),0_8px_24px_rgba(30,20,90,0.045)]">
            <h2 className="mb-3.5 text-base font-bold tracking-[-0.015em] text-ink">Phone</h2>

            <div className="flex flex-col gap-4">
              <div>
                <span className="text-[13px] font-semibold text-[#5F5C74]">Brand</span>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  {BRAND_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        setShowMoreBrand(false)
                        setBrand(preset)
                      }}
                      className={`inline-flex h-9 cursor-pointer items-center rounded-full px-4 text-sm font-semibold transition-colors ${
                        !showMoreBrand && brand === preset
                          ? 'bg-primary text-white shadow-[0_4px_12px_color-mix(in_srgb,#5B4BFF_28%,transparent)]'
                          : 'bg-white text-ink shadow-[inset_0_0_0_1px_#DDDAE8] hover:bg-surface'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setShowMoreBrand(true)}
                    className={`inline-flex h-9 cursor-pointer items-center rounded-full px-4 text-sm font-semibold transition-colors ${
                      showMoreBrand
                        ? 'bg-primary text-white shadow-[0_4px_12px_color-mix(in_srgb,#5B4BFF_28%,transparent)]'
                        : 'bg-white text-ink shadow-[inset_0_0_0_1px_#DDDAE8] hover:bg-surface'
                    }`}
                  >
                    More
                  </button>
                </div>

                {showMoreBrand && (
                  <input
                    type="text"
                    placeholder="Enter brand name"
                    value={customBrand}
                    onChange={(event) => setCustomBrand(event.target.value)}
                    className="mt-2.5 h-11 w-full rounded-xl bg-white px-3.5 text-sm text-ink shadow-[inset_0_0_0_1px_#DDDAE8] outline-none focus:shadow-[inset_0_0_0_2px_#5B4BFF]"
                  />
                )}
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="phone-model" className="text-[13px] font-semibold text-[#5F5C74]">
                  Model name
                </label>
                <input
                  id="phone-model"
                  type="text"
                  placeholder="e.g. Galaxy A35 5G"
                  value={model}
                  onChange={(event) => setModel(event.target.value)}
                  className="h-11 rounded-xl bg-white px-3.5 text-sm text-ink shadow-[inset_0_0_0_1px_#DDDAE8] outline-none placeholder:text-[#77748B] focus:shadow-[inset_0_0_0_2px_#5B4BFF]"
                />
              </div>

              {stores.length > 0 && (
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="phone-store" className="text-[13px] font-semibold text-[#5F5C74]">
                    Store
                  </label>
                  <select
                    id="phone-store"
                    value={storeId}
                    onChange={(event) => setStoreId(event.target.value)}
                    className="h-11 rounded-xl bg-white px-3.5 text-sm text-ink shadow-[inset_0_0_0_1px_#DDDAE8] outline-none focus:shadow-[inset_0_0_0_2px_#5B4BFF]"
                  >
                    {stores.map((s) => (
                      <option key={s.id} value={String(s.id)}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          </section>

          <section className="rounded-[20px] bg-white p-5 shadow-[0_1px_2px_rgba(30,20,90,0.05),0_8px_24px_rgba(30,20,90,0.045)]">
            <h2 className="mb-3.5 text-base font-bold tracking-[-0.015em] text-ink">First type</h2>

            <div className="flex flex-col gap-4">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div>
                  <span className="text-[13px] font-semibold text-[#5F5C74]">RAM</span>
                  <div className="mt-1.5 flex flex-wrap gap-2">
                    {RAM_OPTIONS.map((option) => (
                      <button
                        key={option}
                        type="button"
                        onClick={() => setRam(option)}
                        className={`inline-flex h-9 cursor-pointer items-center rounded-full px-3.5 text-sm font-semibold transition-colors ${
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
                        className={`inline-flex h-9 cursor-pointer items-center rounded-full px-3.5 text-sm font-semibold transition-colors ${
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
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="base-color" className="text-[13px] font-semibold text-[#5F5C74]">
                    Colour
                  </label>
                  <input
                    id="base-color"
                    type="text"
                    placeholder="Navy"
                    value={color}
                    onChange={(event) => setColor(event.target.value)}
                    className="h-11 rounded-xl bg-white px-3.5 text-sm text-ink shadow-[inset_0_0_0_1px_#DDDAE8] outline-none placeholder:text-[#77748B] focus:shadow-[inset_0_0_0_2px_#5B4BFF]"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="base-price" className="text-[13px] font-semibold text-[#5F5C74]">
                    Price (₹)
                  </label>
                  <div className="flex h-11 items-center gap-1.5 rounded-xl bg-white px-3.5 shadow-[inset_0_0_0_1px_#DDDAE8] focus-within:shadow-[inset_0_0_0_2px_#5B4BFF]">
                    <span className="text-sm font-semibold text-muted">₹</span>
                    <input
                      id="base-price"
                      type="number"
                      min="1"
                      placeholder="30999"
                      value={price}
                      onChange={(event) => setPrice(event.target.value)}
                      className="w-full min-w-0 bg-transparent text-sm text-ink outline-none placeholder:text-[#77748B]"
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="base-stock" className="text-[13px] font-semibold text-[#5F5C74]">
                    How many?
                  </label>
                  <input
                    id="base-stock"
                    type="number"
                    min="0"
                    placeholder="0"
                    value={stock}
                    onChange={(event) => setStock(event.target.value)}
                    className="h-11 rounded-xl bg-white px-3.5 text-sm text-ink shadow-[inset_0_0_0_1px_#DDDAE8] outline-none placeholder:text-[#77748B] focus:shadow-[inset_0_0_0_2px_#5B4BFF]"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="base-threshold"
                    className="text-[13px] font-semibold text-[#5F5C74]"
                  >
                    Alert when below
                  </label>
                  <input
                    id="base-threshold"
                    type="number"
                    min="0"
                    placeholder="2"
                    value={stockThreshold}
                    onChange={(event) => setStockThreshold(event.target.value)}
                    className="h-11 rounded-xl bg-white px-3.5 text-sm text-ink shadow-[inset_0_0_0_1px_#DDDAE8] outline-none placeholder:text-[#77748B] focus:shadow-[inset_0_0_0_2px_#5B4BFF]"
                  />
                </div>
              </div>

              {extraVariants.map((variant, index) => (
                <div
                  key={index}
                  className="grid grid-cols-1 gap-2.5 rounded-2xl bg-surface p-3 sm:grid-cols-6"
                >
                  <input
                    type="text"
                    placeholder="RAM"
                    value={variant.ram}
                    onChange={(event) =>
                      setExtraVariants((prev) =>
                        prev.map((row, idx) =>
                          idx === index ? { ...row, ram: event.target.value } : row,
                        ),
                      )
                    }
                    className="h-10 rounded-xl bg-white px-3 text-sm text-ink shadow-[inset_0_0_0_1px_#DDDAE8]"
                  />
                  <input
                    type="text"
                    placeholder="Storage"
                    value={variant.storage}
                    onChange={(event) =>
                      setExtraVariants((prev) =>
                        prev.map((row, idx) =>
                          idx === index ? { ...row, storage: event.target.value } : row,
                        ),
                      )
                    }
                    className="h-10 rounded-xl bg-white px-3 text-sm text-ink shadow-[inset_0_0_0_1px_#DDDAE8]"
                  />
                  <input
                    type="text"
                    placeholder="Colour"
                    value={variant.color}
                    onChange={(event) =>
                      setExtraVariants((prev) =>
                        prev.map((row, idx) =>
                          idx === index ? { ...row, color: event.target.value } : row,
                        ),
                      )
                    }
                    className="h-10 rounded-xl bg-white px-3 text-sm text-ink shadow-[inset_0_0_0_1px_#DDDAE8]"
                  />
                  <input
                    type="number"
                    placeholder="Price"
                    value={variant.price}
                    onChange={(event) =>
                      setExtraVariants((prev) =>
                        prev.map((row, idx) =>
                          idx === index ? { ...row, price: event.target.value } : row,
                        ),
                      )
                    }
                    className="h-10 rounded-xl bg-white px-3 text-sm text-ink shadow-[inset_0_0_0_1px_#DDDAE8]"
                  />
                  <input
                    type="number"
                    placeholder="Qty"
                    value={variant.stock}
                    onChange={(event) =>
                      setExtraVariants((prev) =>
                        prev.map((row, idx) =>
                          idx === index ? { ...row, stock: event.target.value } : row,
                        ),
                      )
                    }
                    className="h-10 rounded-xl bg-white px-3 text-sm text-ink shadow-[inset_0_0_0_1px_#DDDAE8]"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setExtraVariants((prev) => prev.filter((_, idx) => idx !== index))
                    }
                    aria-label="Remove extra type"
                    className="inline-flex h-10 cursor-pointer items-center justify-center rounded-xl bg-danger-soft text-danger"
                  >
                    <Trash2 size={15} aria-hidden="true" />
                  </button>
                </div>
              ))}

              <div>
                <button
                  type="button"
                  onClick={handleAddExtraVariant}
                  className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-primary/10 px-4 text-xs font-bold text-primary hover:bg-primary/15"
                >
                  <Plus size={14} strokeWidth={2.5} aria-hidden="true" />
                  <span>Add more colours / sizes</span>
                </button>
              </div>
            </div>
          </section>

          <section className="rounded-[20px] bg-white p-5 shadow-[0_1px_2px_rgba(30,20,90,0.05),0_8px_24px_rgba(30,20,90,0.045)]">
            <div className="mb-3.5 flex items-center justify-between gap-2">
              <h2 className="text-base font-bold tracking-[-0.015em] text-ink">Details</h2>
              <span className="text-xs font-medium text-muted">Optional</span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="spec-screen" className="text-[13px] font-semibold text-[#5F5C74]">
                  Screen
                </label>
                <input
                  id="spec-screen"
                  type="text"
                  placeholder='e.g. 6.6" AMOLED · 120 Hz'
                  value={screen}
                  onChange={(event) => setScreen(event.target.value)}
                  className="h-11 rounded-xl bg-white px-3.5 text-sm text-ink shadow-[inset_0_0_0_1px_#DDDAE8] outline-none placeholder:text-[#77748B] focus:shadow-[inset_0_0_0_2px_#5B4BFF]"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="spec-battery" className="text-[13px] font-semibold text-[#5F5C74]">
                  Battery
                </label>
                <input
                  id="spec-battery"
                  type="text"
                  placeholder="e.g. 5000 mAh"
                  value={battery}
                  onChange={(event) => setBattery(event.target.value)}
                  className="h-11 rounded-xl bg-white px-3.5 text-sm text-ink shadow-[inset_0_0_0_1px_#DDDAE8] outline-none placeholder:text-[#77748B] focus:shadow-[inset_0_0_0_2px_#5B4BFF]"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="spec-camera" className="text-[13px] font-semibold text-[#5F5C74]">
                  Camera
                </label>
                <input
                  id="spec-camera"
                  type="text"
                  placeholder="e.g. 50 MP + 13 MP front"
                  value={camera}
                  onChange={(event) => setCamera(event.target.value)}
                  className="h-11 rounded-xl bg-white px-3.5 text-sm text-ink shadow-[inset_0_0_0_1px_#DDDAE8] outline-none placeholder:text-[#77748B] focus:shadow-[inset_0_0_0_2px_#5B4BFF]"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="spec-warranty" className="text-[13px] font-semibold text-[#5F5C74]">
                  Warranty
                </label>
                <input
                  id="spec-warranty"
                  type="text"
                  placeholder="e.g. 1 yr company + 6 m shop"
                  value={warranty}
                  onChange={(event) => setWarranty(event.target.value)}
                  className="h-11 rounded-xl bg-white px-3.5 text-sm text-ink shadow-[inset_0_0_0_1px_#DDDAE8] outline-none placeholder:text-[#77748B] focus:shadow-[inset_0_0_0_2px_#5B4BFF]"
                />
              </div>
            </div>
          </section>
        </div>

        <aside className="flex max-w-full min-w-0 flex-[1_1_320px] flex-col gap-4">
          <section className="rounded-[20px] bg-white p-5 shadow-[0_1px_2px_rgba(30,20,90,0.05),0_8px_24px_rgba(30,20,90,0.045)]">
            <h2 className="mb-3 text-base font-bold tracking-[-0.015em] text-ink">Photo</h2>

            <label className="flex h-48 cursor-pointer flex-col items-center justify-center gap-2 overflow-hidden rounded-2xl border border-dashed border-[#D5D2E2] bg-[#FAF9FD] p-4 text-center transition-colors hover:bg-[#F3F2F8]">
              {photoPreview ? (
                <img
                  src={photoPreview}
                  alt="Phone preview"
                  className="h-full w-full object-contain"
                />
              ) : (
                <>
                  <Camera size={24} className="text-muted" aria-hidden="true" />
                  <span className="text-sm font-semibold text-ink">Add photo</span>
                </>
              )}
              <input
                type="file"
                accept="image/*"
                onChange={handlePhotoChange}
                className="sr-only"
              />
            </label>

            <p className="mt-2.5 text-xs text-muted">
              Add one clear photo. It shows in stock list and bill.
            </p>
          </section>

          <section className="rounded-[20px] bg-white p-5 shadow-[0_1px_2px_rgba(30,20,90,0.05),0_8px_24px_rgba(30,20,90,0.045)]">
            <h2 className="mb-3 text-base font-bold tracking-[-0.015em] text-ink">
              How it will look
            </h2>

            <div className="flex items-center justify-between gap-3 rounded-2xl bg-surface p-3">
              <div className="flex min-w-0 items-center gap-3">
                <span className="inline-flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white text-muted shadow-[0_1px_2px_rgba(30,20,90,0.06)]">
                  {photoPreview ? (
                    <img src={photoPreview} alt="" className="size-full object-contain p-1" />
                  ) : (
                    <Smartphone size={18} aria-hidden="true" />
                  )}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-ink">{effectiveModel}</p>
                  <p className="truncate text-xs text-muted">
                    {effectiveBrand} · {effectiveSpec}
                  </p>
                </div>
              </div>
              <span className="shrink-0 text-sm font-extrabold text-ink tabular-nums">
                {price ? formatINR(price) : '₹0'}
              </span>
            </div>
          </section>
        </aside>
      </div>
    </form>
  )
}
