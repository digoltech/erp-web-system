import { Link } from 'react-router'

export function NotFoundPage() {
  return (
    <section className="text-center">
      <h1 className="text-2xl font-semibold text-ink">Page not found</h1>
      <Link to="/" className="mt-2 inline-block text-primary">
        Go home
      </Link>
    </section>
  )
}
