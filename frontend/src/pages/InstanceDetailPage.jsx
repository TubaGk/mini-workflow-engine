import { useEffect, useState } from 'react'
import {
  getInstanceHistory,
  getInstances,
  resumeInstance,
  suspendInstance,
  terminateInstance,
} from '../api/client'
import ErrorBanner from '../components/ErrorBanner'
import JsonView from '../components/JsonView'
import Modal from '../components/Modal'
import StatusPill from '../components/StatusPill'

const STATUS_FILTERS = ['ALL', 'ACTIVE', 'COMPLETED', 'SUSPENDED', 'TERMINATED']

const NODE_TYPE_STYLES = {
  START: 'timeline__dot--start',
  END: 'timeline__dot--end',
  USER_TASK: 'timeline__dot--user',
  SERVICE_TASK: 'timeline__dot--service',
  EXCLUSIVE_GATEWAY: 'timeline__dot--gateway',
  SUSPENSION: 'timeline__dot--suspension',
}

function formatDuration(startIso, endIso) {
  const ms = new Date(endIso).getTime() - new Date(startIso).getTime()
  if (Number.isNaN(ms) || ms < 0) return null
  const totalSeconds = Math.round(ms / 1000)
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  if (minutes === 0) return `${seconds}sn`
  return `${minutes}dk ${seconds}sn`
}

function InstanceDetailModal({ instance, onClose, onChanged }) {
  const [history, setHistory] = useState([])
  const [loadingHistory, setLoadingHistory] = useState(true)
  const [error, setError] = useState(null)
  const [actionBusy, setActionBusy] = useState(false)
  const [terminateReason, setTerminateReason] = useState('')
  const [showTerminateConfirm, setShowTerminateConfirm] = useState(false)

  useEffect(() => {
    setLoadingHistory(true)
    getInstanceHistory(instance.id)
      .then(setHistory)
      .catch(setError)
      .finally(() => setLoadingHistory(false))
  }, [instance.id])

  async function handleSuspend() {
    setActionBusy(true)
    setError(null)
    try {
      await suspendInstance(instance.id)
      await onChanged()
    } catch (err) {
      setError(err)
    } finally {
      setActionBusy(false)
    }
  }

  async function handleResume() {
    setActionBusy(true)
    setError(null)
    try {
      await resumeInstance(instance.id)
      await onChanged()
    } catch (err) {
      setError(err)
    } finally {
      setActionBusy(false)
    }
  }

  async function handleTerminate() {
    setActionBusy(true)
    setError(null)
    try {
      await terminateInstance(instance.id, terminateReason || undefined)
      setShowTerminateConfirm(false)
      setTerminateReason('')
      await onChanged()
    } catch (err) {
      setError(err)
    } finally {
      setActionBusy(false)
    }
  }

  return (
    <Modal title="Süreç Detayı" onClose={onClose} wide>
      <ErrorBanner error={error} />

      <section className="card">
        <div className="card__title-row">
          <h2 className="card__title">{instance.definition?.processName}</h2>
          <StatusPill status={instance.status} />
        </div>
        <dl className="kv">
          <dt>Instance ID</dt>
          <dd className="mono">{instance.id}</dd>
          <dt>Süreç Adı</dt>
          <dd>
            {instance.definition?.processName}{' '}
            <span className="muted-small">({instance.definition?.processKey} v{instance.definition?.version})</span>
          </dd>
          <dt>Şu anki adım</dt>
          <dd className="mono">{instance.currentNodeId}</dd>
          <dt>Başlatan</dt>
          <dd>{instance.startedBy}</dd>
          <dt>Başlangıç zamanı</dt>
          <dd>{new Date(instance.startedAt).toLocaleString('tr-TR')}</dd>
          {instance.terminationReason && (
            <>
              <dt>Sonlandırma nedeni</dt>
              <dd>{instance.terminationReason}</dd>
            </>
          )}
        </dl>

        <div className="muted-small" style={{ margin: '0.75rem 0 0.35rem' }}>
          Değişkenler (variables)
        </div>
        <JsonView value={instance.variables} />

        <div className="action-row" style={{ marginTop: '1rem' }}>
          <button
            className="btn btn--secondary"
            disabled={instance.status !== 'ACTIVE' || actionBusy}
            onClick={handleSuspend}
          >
            Askıya Al
          </button>
          <button
            className="btn btn--secondary"
            disabled={instance.status !== 'SUSPENDED' || actionBusy}
            onClick={handleResume}
          >
            Devam Ettir
          </button>
          <button
            className="btn btn--danger"
            disabled={['COMPLETED', 'TERMINATED'].includes(instance.status) || actionBusy}
            onClick={() => setShowTerminateConfirm((v) => !v)}
          >
            Sonlandır
          </button>
        </div>

        {showTerminateConfirm && (
          <div className="confirm-box">
            <label>
              Sonlandırma nedeni
              <input
                placeholder="ör. Yanlışlıkla başlatıldı"
                value={terminateReason}
                onChange={(e) => setTerminateReason(e.target.value)}
              />
            </label>
            <div className="action-row">
              <button className="btn btn--danger btn--small" disabled={actionBusy} onClick={handleTerminate}>
                {actionBusy ? 'Sonlandırılıyor…' : 'Onayla ve Sonlandır'}
              </button>
              <button className="btn btn--ghost btn--small" onClick={() => setShowTerminateConfirm(false)}>
                Vazgeç
              </button>
            </div>
          </div>
        )}
      </section>

      <section className="card">
        <h2 className="card__title">Yürütme Tarihçesi</h2>
        {loadingHistory ? (
          <p className="muted">Yükleniyor…</p>
        ) : history.length === 0 ? (
          <p className="muted">Henüz bir tarihçe kaydı yok.</p>
        ) : (
          <ol className="timeline">
            {history.map((entry) => {
              const duration = entry.exitedAt ? formatDuration(entry.enteredAt, entry.exitedAt) : null
              const dotClass = NODE_TYPE_STYLES[entry.nodeType] || 'timeline__dot--default'
              return (
                <li className="timeline__item" key={entry.id}>
                  <span className={`timeline__dot ${dotClass}`} />
                  <div className="timeline__content">
                    <div className="timeline__head">
                      <span className="mono">{entry.nodeId}</span>
                      <span className="pill pill--muted">{entry.nodeType}</span>
                    </div>
                    <div className="timeline__meta">
                      {new Date(entry.enteredAt).toLocaleString('tr-TR')}
                      {entry.exitedAt ? (
                        <> → {new Date(entry.exitedAt).toLocaleString('tr-TR')}</>
                      ) : (
                        <span className="timeline__open"> — hâlâ açık</span>
                      )}
                      {duration && <span className="timeline__duration"> ({duration})</span>}
                    </div>
                    {entry.transitionResult && <div className="timeline__result">{entry.transitionResult}</div>}
                  </div>
                </li>
              )
            })}
          </ol>
        )}
      </section>
    </Modal>
  )
}

export default function InstanceDetailPage({ instanceId, onInstanceIdChange, restrictToUsername }) {
  const [instances, setInstances] = useState([])
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [selectedInstance, setSelectedInstance] = useState(null)

  async function loadInstances() {
    setLoading(true)
    setError(null)
    try {
      const data = await getInstances()
      data.sort((a, b) => new Date(b.startedAt) - new Date(a.startedAt))
      setInstances(data)
      return data
    } catch (err) {
      setError(err)
      return []
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadInstances()
  }, [])
//şimdilik yok ama süreç görüntüle butonu gelince ilgili instance ı açmak için
  useEffect(() => {
    if (!instanceId) return
    const existing = instances.find((i) => i.id === instanceId)
    if (existing) {
      setSelectedInstance(existing)
    } else if (instances.length > 0 || !loading) {
      loadInstances().then((data) => {
        const found = data.find((i) => i.id === instanceId)
        if (found) setSelectedInstance(found)
      })
    }
  
  }, [instanceId])

  const scopedInstances = restrictToUsername
    ? instances.filter((i) => i.startedBy === restrictToUsername)
    : instances

  const filteredInstances =
    statusFilter === 'ALL' ? scopedInstances : scopedInstances.filter((i) => i.status === statusFilter)

  function openDetail(instance) {
    setSelectedInstance(instance)
    onInstanceIdChange(instance.id)
  }

  async function handleModalChanged() {
    const data = await loadInstances()
    const refreshed = data.find((i) => i.id === selectedInstance.id)
    if (refreshed) setSelectedInstance(refreshed)
  }

  return (
    <div className="page">
      <header className="page__header">
        <h1>{restrictToUsername ? 'Kendi Başlattığım Süreçler' : 'Süreç Detayı'}</h1>
        <p>
          {restrictToUsername
            ? 'Başlattığın süreçleri durumuna göre filtrele, göz ikonuyla detayını incele.'
            : 'Tüm süreç örneklerini durumuna göre filtrele, göz ikonuyla detayını incele.'}
        </p>
      </header>

      <section className="card">
        <div className="form form--row" style={{ alignItems: 'center' }}>
          <label>
            Status Filtresi
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              {STATUS_FILTERS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>
          <button className="btn btn--ghost btn--small" type="button" onClick={loadInstances}>
            Yenile
          </button>
        </div>
      </section>

      <ErrorBanner error={error} />

      <section className="card">
        {loading ? (
          <p className="muted">Yükleniyor…</p>
        ) : filteredInstances.length === 0 ? (
          <p className="muted">Bu filtreye uyan bir süreç örneği yok.</p>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Instance ID</th>
                <th>Süreç Adı</th>
                <th>Şu Anki Adım</th>
                <th>Başlatan</th>
                <th>Başlangıç Zamanı</th>
                <th>Durum</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {filteredInstances.map((instance) => (
                <tr key={instance.id}>
                  <td className="mono muted-small">{instance.id.slice(0, 8)}…</td>
                  <td>{instance.definition?.processName}</td>
                  <td className="mono">{instance.currentNodeId}</td>
                  <td>{instance.startedBy}</td>
                  <td className="muted-small">{new Date(instance.startedAt).toLocaleString('tr-TR')}</td>
                  <td>
                    <StatusPill status={instance.status} />
                  </td>
                  <td>
                    <button
                      className="btn btn--ghost btn--small"
                      title="Detayı gör"
                      onClick={() => openDetail(instance)}
                    >
                      👁
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {selectedInstance && (
        <InstanceDetailModal
          instance={selectedInstance}
          onClose={() => setSelectedInstance(null)}
          onChanged={handleModalChanged}
        />
      )}
    </div>
  )
}
