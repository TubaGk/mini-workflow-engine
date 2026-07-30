import { useState } from 'react'
import { loginUser } from '../api/client'
import ErrorBanner from '../components/ErrorBanner'

const QUICK_USERS = [
  { username: 'emp_a', label: 'emp_a (Employee · A)' },
  { username: 'mgr_a', label: 'mgr_a (Manager · A)' },
  { username: 'emp_b', label: 'emp_b (Employee · B)' },
  { username: 'mgr_b', label: 'mgr_b (Manager · B)' },
  { username: 'hr1', label: 'hr1 (HR)' },
  { username: 'cfo1', label: 'cfo1 (CFO)' },
  { username: 'admin1', label: 'admin1 (Admin)' },
]

export default function LoginPage({ onLoggedIn }) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState(null)

  async function handleSubmit(e) {
    e.preventDefault()
    setError(null)
    setSubmitting(true)
    try {
      const user = await loginUser(username, password)
      onLoggedIn(user)
    } catch (err) {
      setError(err)
    } finally {
      setSubmitting(false)
    }
  }

  function quickFill(u) {
    setUsername(u)
    setPassword('123456')
  }

  return (
    <div className="login-screen">
      <div className="card login-card">
        <div className="page__header" style={{ marginBottom: '1.25rem' }}>
          <h1>Süreç Motoru</h1>
          <p>Devam etmek için giriş yap.</p>
        </div>

        <ErrorBanner error={error} />

        <form className="form" onSubmit={handleSubmit}>
          <label>
            Kullanıcı Adı
            <input
              autoFocus
              placeholder="ör. emp_a"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
          </label>
          <label>
            Şifre
            <input
              type="password"
              placeholder="123456"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          <button className="btn btn--primary" type="submit" disabled={submitting}>
            {submitting ? 'Giriş yapılıyor…' : 'Giriş Yap'}
          </button>
        </form>

        <div className="muted-small" style={{ margin: '1.1rem 0 0.5rem' }}>
          Hızlı test girişi (şifre otomatik "123456" doldurulur):
        </div>
        <div className="quick-users">
          {QUICK_USERS.map((u) => (
            <button key={u.username} type="button" className="btn btn--ghost btn--small" onClick={() => quickFill(u.username)}>
              {u.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
