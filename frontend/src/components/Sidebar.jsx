const NAV_BY_ROLE = {
  EMPLOYEE: [
    { id: 'start', label: 'Süreç Başlat', hint: 'yeni talep' },
    { id: 'myInstances', label: 'Kendi Süreçlerim', hint: 'başlattıklarım' },
  ],
  MANAGER: [
    { id: 'start', label: 'Süreç Başlat', hint: 'yeni talep' },
    { id: 'myInstances', label: 'Kendi Süreçlerim', hint: 'başlattıklarım' },
    { id: 'approvals', label: 'Onay Bekleyen İşler', hint: 'departmanım' },
  ],
  HR: [{ id: 'hrPool', label: 'İK Havuzu', hint: 'claim / complete' }],
  CFO: [{ id: 'approvals', label: 'Onay Bekleyen İşler', hint: 'masraf onayları' }],
  ADMIN: [
    { id: 'definitions', label: 'Süreç Tanımları', hint: 'deploy & versiyon' },
    { id: 'instances', label: 'Tüm Süreçler', hint: 'durum & tarihçe' },
  ],
}

export default function Sidebar({ user, active, onNavigate, onLogout }) {
  const items = NAV_BY_ROLE[user.role] || []

  return (
    <aside className="sidebar">
      <div className="sidebar__brand">
        <span className="sidebar__brand-mark">◆</span>
        <div>
          <div className="sidebar__brand-title">Süreç Motoru</div>
          <div className="sidebar__brand-sub">konsol</div>
        </div>
      </div>

      <nav className="sidebar__nav">
        {items.map((item) => (
          <button
            key={item.id}
            className={`sidebar__item ${active === item.id ? 'sidebar__item--active' : ''}`}
            onClick={() => onNavigate(item.id)}
          >
            <span className="sidebar__item-label">{item.label}</span>
            <span className="sidebar__item-hint">{item.hint}</span>
          </button>
        ))}
      </nav>

      <div className="sidebar__user">
        <div className="sidebar__user-name">{user.username}</div>
        <div className="sidebar__user-role">
          {user.role}
          {user.department ? ` · ${user.department}` : ''}
        </div>
        <button className="btn btn--ghost btn--small" onClick={onLogout} style={{ marginTop: '0.5rem', width: '100%' }}>
          Çıkış Yap
        </button>
      </div>
    </aside>
  )
}