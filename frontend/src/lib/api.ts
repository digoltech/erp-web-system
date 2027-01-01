const BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api/v1'

export class ApiError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

type RequestOptions = Omit<RequestInit, 'body'> & { body?: unknown; token?: string }

/** Single entry point for calls to the Express API (JSON in, JSON out, Bearer JWT). */
export async function api<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { body, token, headers, ...init } = options
  const requestHeaders = new Headers(headers)

  if (body !== undefined) requestHeaders.set('Content-Type', 'application/json')
  if (token) requestHeaders.set('Authorization', `Bearer ${token}`)

  const response = await fetch(`${BASE_URL}${path}`, {
    ...init,
    headers: requestHeaders,
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const data = await response.json().catch(() => null)

  if (!response.ok) {
    const detail = Array.isArray(data?.errors)
      ? data.errors
          .map((item: { path?: unknown; message?: unknown }) =>
            typeof item === 'string'
              ? item
              : [Array.isArray(item?.path) ? item.path.join('.') : item?.path, item?.message]
                  .filter(Boolean)
                  .join(': '),
          )
          .filter(Boolean)
          .join(', ')
      : ''
    const baseMessage = data?.message ?? response.statusText
    throw new ApiError(response.status, detail ? `${baseMessage} (${detail})` : baseMessage)
  }

  return data as T
}
