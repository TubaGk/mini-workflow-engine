const STATUS_STYLES = {
  ACTIVE: { bg: 'var(--c-green-dim)', fg: 'var(--c-green)', label: 'AKTİF' },
  SUSPENDED: { bg: 'var(--c-amber-dim)', fg: 'var(--c-amber)', label: 'ASKIDA' },
  TERMINATED: { bg: 'var(--c-red-dim)', fg: 'var(--c-red)', label: 'SONLANDIRILDI' },
  COMPLETED: { bg: 'var(--c-blue-dim)', fg: 'var(--c-blue)', label: 'TAMAMLANDI' },
}

export default function StatusPill({ status }) {
  const style = STATUS_STYLES[status] || { bg: 'var(--c-border)', fg: 'var(--c-text-muted)', label: status || '—' }
  return (
    <span className="pill" style={{ background: style.bg, color: style.fg }}>
      {style.label}
    </span>
  )
}
