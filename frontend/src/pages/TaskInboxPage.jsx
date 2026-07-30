import { useEffect, useState } from 'react'
import { claimTask, completeTask, getInstance, getTasks, unclaimTask } from '../api/client'
import ErrorBanner from '../components/ErrorBanner'
import JsonView from '../components/JsonView'
import Modal from '../components/Modal'

export default function TaskInboxPage({ onViewInstance, fixedUserId, fixedRole }) {
  const isFixedIdentity = !!(fixedUserId && fixedRole)
  const [userId, setUserId] = useState(fixedUserId || '')
  const [role, setRole] = useState(fixedRole || 'MANAGER')
  const [submittedUserId, setSubmittedUserId] = useState('')

  const [myTasks, setMyTasks] = useState([])
  const [poolTasks, setPoolTasks] = useState([])
  const [instancesById, setInstancesById] = useState({})

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  // Seçili görev ve modal durumları
  const [selectedTask, setSelectedTask] = useState(null)
  const [isPoolTask, setIsPoolTask] = useState(false)
  const [showRejectBox, setShowRejectBox] = useState(false)
  const [rejectReason, setRejectReason] = useState('')

  useEffect(() => {
    if (isFixedIdentity) {
      loadTasks()
    }
    
  }, [fixedUserId, fixedRole])

  async function loadTasks(e) {
    e?.preventDefault()
    if (!userId.trim() || !role.trim()) {
      setError(new Error('Görevleri görüntülemek için Kullanıcı Adı ve Rol alanlarının ikisi de dolu olmalı.'))
      return
    }
    setLoading(true)
    setError(null)
    try {
      const [mine, pool] = await Promise.all([getTasks(role, userId), getTasks(role)])
      const data = [...mine, ...pool]

      const instanceIds = [...new Set(data.map((t) => t.instanceId))]
      const instances = await Promise.all(instanceIds.map((id) => getInstance(id).catch(() => null)))
      const map = {}
      instanceIds.forEach((id, i) => {
        map[id] = instances[i]
      })

      setMyTasks(mine)
      setPoolTasks(pool)
      setInstancesById(map)
      setSubmittedUserId(userId)
    } catch (err) {
      setError(err)
    } finally {
      setLoading(false)
    }
  }

  function closeModal() {
    setSelectedTask(null)
    setIsPoolTask(false)
    setShowRejectBox(false)
    setRejectReason('')
  }

  function openDetail(task, isPool) {
    setSelectedTask(task)
    setIsPoolTask(isPool)
    setShowRejectBox(false)
    setRejectReason('')
  }

  async function handleClaim() {
    setBusy(true)
    setError(null)
    try {
      await claimTask(selectedTask.id, userId)
      closeModal()
      await loadTasks()
    } catch (err) {
      setError(err)
    } finally {
      setBusy(false)
    }
  }

  async function handleRelease() {
    setBusy(true)
    setError(null)
    try {
      await unclaimTask(selectedTask.id, userId)
      closeModal()
      await loadTasks()
    } catch (err) {
      setError(err)
    } finally {
      setBusy(false)
    }
  }

  async function handleApprove() {
    setBusy(true)
    setError(null)
    try {
      await completeTask(selectedTask.id, { completedBy: userId, variables: { approved: true } })
      closeModal()
      await loadTasks()
    } catch (err) {
      setError(err)
    } finally {
      setBusy(false)
    }
  }

  async function handleConfirmReject() {
    if (!rejectReason.trim()) {
      setError(new Error('Reddetme gerekçesi boş bırakılamaz.'))
      return
    }
    setBusy(true)
    setError(null)
    try {
      await completeTask(selectedTask.id, {
        completedBy: userId,
        variables: { approved: false, rejectionReason: rejectReason },
      })
      closeModal()
      await loadTasks()
    } catch (err) {
      setError(err)
    } finally {
      setBusy(false)
    }
  }

  function renderRows(taskList, { pool }) {
    return taskList.map((task) => {
      const instance = instancesById[task.instanceId]
      return (
        <tr key={task.id}>
          <td>
            <div>{task.taskName}</div>
            <div className="mono muted-small">{task.nodeId}</div>
          </td>
          <td>{task.taskSubject}</td>
          {pool && <td className="mono">{task.assigneeRole}</td>}
          <td>{instance?.startedBy ?? '—'}</td>
          <td className="muted-small">
            {instance ? new Date(instance.startedAt).toLocaleString('tr-TR') : '—'}
          </td>
          <td>
            {task.suspended ? (
              <span className="pill pill--amber">ASKIDA</span>
            ) : (
              <span className="pill pill--active">AÇIK</span>
            )}
          </td>
          <td>
            <button
              className="btn btn--secondary btn--small"
              onClick={() => openDetail(task, pool)}
            >
              Detay
            </button>
          </td>
        </tr>
      )
    })
  }

  const selectedInstance = selectedTask ? instancesById[selectedTask.instanceId] : null

  return (
    <div className="page">
      <header className="page__header">
        <h1>Görev Ekranı</h1>
        <p>Görevlerini ve havuzdaki görevleri incele, detay ekranından üstlen, onayla veya reddet.</p>
      </header>

      {!isFixedIdentity && (
        <section className="card">
          <form className="form form--row" onSubmit={loadTasks}>
            <label>
              Kullanıcı Adı <span className="required-mark">*</span>
              <input
                required
                placeholder="ör. ayse.yilmaz"
                value={userId}
                onChange={(e) => setUserId(e.target.value)}
              />
            </label>
            <label>
              Rolü <span className="required-mark">*</span>
              <input required placeholder="ör. MANAGER" value={role} onChange={(e) => setRole(e.target.value)} />
            </label>
            <button className="btn btn--primary" type="submit" disabled={loading}>
              {loading ? 'Getiriliyor…' : 'Görüntüle'}
            </button>
          </form>
        </section>
      )}

      <ErrorBanner error={error} />

      <section className="card">
        <h2 className="card__title">Görevlerim</h2>
        {!submittedUserId ? (
          <p className="muted">Görevlerini görmek için yukarıdan kullanıcı adı ve rol girip "Görüntüle"ye bas.</p>
        ) : myTasks.length === 0 ? (
          <p className="muted">Üzerinde görev yok.</p>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Görev</th>
                <th>Süreç</th>
                <th>Başlatan</th>
                <th>Başlangıç Tarihi</th>
                <th>Durum</th>
                <th></th>
              </tr>
            </thead>
            <tbody>{renderRows(myTasks, { pool: false })}</tbody>
          </table>
        )}
      </section>

      <section className="card">
        <h2 className="card__title">Havuzdaki Görevler</h2>
        {!submittedUserId ? (
          <p className="muted">—</p>
        ) : poolTasks.length === 0 ? (
          <p className="muted">"{role}" rolü için havuzda bekleyen görev yok.</p>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Görev</th>
                <th>Süreç</th>
                <th>Rol</th>
                <th>Başlatan</th>
                <th>Başlangıç Tarihi</th>
                <th>Durum</th>
                <th></th>
              </tr>
            </thead>
            <tbody>{renderRows(poolTasks, { pool: true })}</tbody>
          </table>
        )}
      </section>

      {selectedTask && (
        <Modal title={selectedTask.taskName} onClose={closeModal} wide>
          <dl className="kv">
            <dt>Görev Konusu</dt>
            <dd>{selectedTask.taskSubject}</dd>
            <dt>Kim Başlattı</dt>
            <dd>{selectedInstance?.startedBy ?? '—'}</dd>
            <dt>Başlangıç Tarihi</dt>
            <dd>{selectedInstance ? new Date(selectedInstance.startedAt).toLocaleString('tr-TR') : '—'}</dd>
            <dt>Süreç Adımı (node)</dt>
            <dd className="mono">{selectedTask.nodeId}</dd>
          </dl>

          <div className="muted-small" style={{ margin: '0.75rem 0 0.35rem' }}>
            Değişkenler (variables)
          </div>
          <JsonView value={selectedInstance?.variables} />

          {selectedTask.suspended && (
            <div className="pill pill--amber" style={{ marginTop: '1rem', display: 'inline-block' }}>
              Bu görev bağlı olduğu süreç askıda olduğu için işlem yapılamaz.
            </div>
          )}

          <div className="action-row" style={{ marginTop: '1rem' }}>
            {isPoolTask ? (
              <button
                className="btn btn--primary"
                disabled={selectedTask.suspended || busy}
                onClick={handleClaim}
              >
                {busy ? 'İşleniyor…' : 'Görevi Üstlen'}
              </button>
            ) : (
              <>
                <button
                  className="btn btn--primary"
                  disabled={selectedTask.suspended || busy}
                  onClick={handleApprove}
                >
                  Onayla
                </button>
                <button
                  className="btn btn--danger"
                  disabled={selectedTask.suspended || busy}
                  onClick={() => setShowRejectBox((v) => !v)}
                >
                  Reddet
                </button>
                <button
                  className="btn btn--secondary"
                  disabled={selectedTask.suspended || busy}
                  onClick={handleRelease}
                >
                  Görevi Bırak
                </button>
              </>
            )}
          </div>

          {showRejectBox && (
            <div className="confirm-box" style={{ marginTop: '1rem' }}>
              <label>
                Reddetme gerekçesi
                <textarea
                  rows={3}
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="ör. Talep edilen belgeler eksik."
                />
              </label>
              <div className="action-row">
                <button
                  className="btn btn--danger btn--small"
                  disabled={busy}
                  onClick={handleConfirmReject}
                >
                  {busy ? 'Gönderiliyor…' : 'Reddi Onayla'}
                </button>
                <button
                  className="btn btn--ghost btn--small"
                  onClick={() => setShowRejectBox(false)}
                >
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