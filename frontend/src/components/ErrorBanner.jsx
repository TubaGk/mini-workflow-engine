export default function ErrorBanner({ error }) {
  if (!error) return null
  return (
    <div className="error-banner">
      <span className="error-banner__code">{error.errorCode || 'HATA'}</span>
      <span>{error.message}</span>
    </div>
  )
}
