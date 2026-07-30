import { useEffect, useState } from 'react'
import { completeTask, getInstance, getTasks } from '../api/client'
import ErrorBanner from '../components/ErrorBanner'
import JsonView from '../components/JsonView'
import Modal from '../components/Modal'

export default function ManagerApprovalsPage({ user, role, title, subtitle, onViewInstance }) {
  const [tasks, setTasks] = useState([])
  const [instancesById, setInstancesById] = useState({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [selectedTask, setSelectedTask] = useState(null)
  const [busy, setBusy] = useState(false)
  const [showRejectBox, setShowRejectBox] = useState(false)
  const [rejectReason, setRejectReason] = useState('')

  async function loadTasks() {
    setLoading(true)
    setError(null)
    try {
      const data = await getTasks(role)
      const instanceIds = [...new Set(data.map((t) => t.instanceId))]
      const instances = await Promise.all(instanceIds.map((id) => getInstance(id).catch(() => null)))
      const map = {}
      instanceIds.forEach((id, i) => (map[id] = instances[i]))
      setTasks(data)
      setInstancesById(map)
    } catch (err) {
      setError(err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadTasks()
  }, [role])

  async function handleApprove() {
    setBusy(true)
    setError(null)
    try {
      await completeTask(selectedTask.id, { completedBy: user.username, variables: { approved: true } })
      setSelectedTask(null)
      await loadTasks()
    } catch (err) {
      setError(err)
    } finally {
      setBusy(false)
    }
  }

  async function handleReject() {
    if (!rejectReason.trim()) {
      setError(new Error('Reddetme gerekçesi boş bırakılamaz.'))
      return
    }
    setBusy(true)
    setError(null)
    try {
      await completeTask(selectedTask.id, {
        completedBy: user.username,
        variables: { approved: false, rejectionReason: rejectReason },
      })
      setSelectedTask(null)
      setShowRejectBox(false)
      setRejectReason('')
      await loadTasks()
    } catch (err) {
      setError(err)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="page">
      <header className="page__header">
        <h1>{title}</h1>
        <p>{subtitle}</p>
      </header>

      <ErrorBanner error={error} />

      <section className="card">
        {loading ? (
          <p className="muted">Yükleniyor…</p>
        ) : tasks.length === 0 ? (
          <p className="muted">Şu anda onay bekleyen bir talep yok.</p>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Talep</th>
                <th>Başlatan</th>
                <th>Başlangıç Tarihi</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {tasks.map((task) => {
                const instance = instancesById[task.instanceId]
                return (
                  <tr key={task.id}>
                    <td>
                      <div>{task.taskName}</div>
                      <div className="mono muted-small">{task.taskSubject}</div>
                    </td>
                    <td>{instance?.startedBy ?? '—'}</td>
                    <td className="muted-small">
                      {instance ? new Date(instance.startedAt).toLocaleString('tr-TR') : '—'}
                    </td>
                    <td>
                      <button className="btn btn--secondary btn--small" onClick={() => setSelectedTask(task)}>
                        Detay
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </section>

      {selectedTask && (
        <Modal
          title={selectedTask.taskName}
          onClose={() => {
            setSelectedTask(null)
            setShowRejectBox(false)
            setRejectReason('')
          }}
        >
          <dl className="kv">
            <dt>Başlatan</dt>
            <dd>{instancesById[selectedTask.instanceId]?.startedBy ?? '—'}</dd>
            <dt>Başlangıç tarihi</dt>
            <dd>
              {instancesById[selectedTask.instanceId]
                ? new Date(instancesById[selectedTask.instanceId].startedAt).toLocaleString('tr-TR')
                : '—'}
            </dd>
          </dl>
          <div className="muted-small" style={{ margin: '0.5rem 0 0.35rem' }}>
            Değişkenler (variables)
          </div>
          <JsonView value={instancesById[selectedTask.instanceId]?.variables} />

          <div className="action-row" style={{ marginTop: '1rem' }}>
            <button className="btn btn--primary" disabled={busy} onClick={handleApprove}>
              Onayla
            </button>
            <button className="btn btn--danger" disabled={busy} onClick={() => setShowRejectBox((v) => !v)}>
              Reddet
            </button>
          </div>

          {showRejectBox && (
            <div className="confirm-box">
              <label>
                Reddetme gerekçesi
                <textarea rows={3} value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} />
              </label>
              <div className="action-row">
                <button className="btn btn--danger btn--small" disabled={busy} onClick={handleReject}>
                  {busy ? 'Gönderiliyor…' : 'Reddi Onayla'}
                </button>
                <button className="btn btn--ghost btn--small" onClick={() => setShowRejectBox(false)}>
                  Vazgeç
                </button>
              </div>
            </div>
          )}
        </Modal>
      )}
    </div>
  )
}
