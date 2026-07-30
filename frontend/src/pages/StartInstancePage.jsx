import { useEffect, useState } from 'react'
import { getDefinitions, startInstance } from '../api/client'
import DynamicFormField from '../components/DynamicFormField'
import ErrorBanner from '../components/ErrorBanner'
import JsonView from '../components/JsonView'
import StatusPill from '../components/StatusPill'

const DEPARTMENT_RESTRICTED_PROCESS_KEYS = {
  'masraf-talebi': 'B',
}

function isProcessEligibleForUser(processKey, user) {
  const requiredDepartment = DEPARTMENT_RESTRICTED_PROCESS_KEYS[processKey]
  if (!requiredDepartment) return true
  return user.department === requiredDepartment
}

export default function StartInstancePage({ user, onViewInstance }) {
  const [activeDefinitions, setActiveDefinitions] = useState([])
  const [processKey, setProcessKey] = useState('')
  const [values, setValues] = useState({})
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState(null)
  const [result, setResult] = useState(null)

  useEffect(() => {
    getDefinitions()
      .then((all) => {
        const eligible = all.filter((d) => d.active && isProcessEligibleForUser(d.processKey, user))
        setActiveDefinitions(eligible)
        if (eligible.length > 0) setProcessKey(eligible[0].processKey)
      })
      .catch(setError)
   
  }, [])

  const selectedDefinition = activeDefinitions.find((d) => d.processKey === processKey)
  const formSchema = selectedDefinition?.formSchema || []

  useEffect(() => {
    const initial = {}
    formSchema.forEach((f) => {
      initial[f.key] = ''
    })
    setValues(initial)
    
  }, [processKey])

  function updateValue(key, value) {
    setValues((v) => ({ ...v, [key]: value }))
  }

  function validate() {
    for (const field of formSchema) {
      if (field.required && (values[field.key] === '' || values[field.key] === undefined || values[field.key] === null)) {
        return new Error(`"${field.label}" alanı zorunludur.`)
      }
    }
    return null
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError(null)
    setResult(null)

    const validationError = validate()
    if (validationError) {
      setError(validationError)
      return
    }

  
    const variables = {
      ...values,
      department: user.department,
      starterRole: user.role,
    }

    setSubmitting(true)
    try {
      const instance = await startInstance(processKey, { variables, startedBy: user.username })
      setResult(instance)
    } catch (err) {
      setError(err)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="page">
      <header className="page__header">
        <h1>Süreç Başlat</h1>
        <p>Aktif bir süreç tanımından yeni bir instance oluştur.</p>
      </header>

      {activeDefinitions.length === 0 ? (
        <div className="card">
          <p className="muted">
            Şu anda senin için başlatılabilecek aktif bir süreç tanımı yok. Süreç Tanımları sayfasından bir
            tanım deploy edilmesini bekle ya da mentörüne danış.
          </p>
        </div>
      ) : (
        <section className="card">
          <ErrorBanner error={error} />
          <form className="form" onSubmit={handleSubmit}>
            <label>
              Süreç Tanımı
              <select value={processKey} onChange={(e) => setProcessKey(e.target.value)}>
                {activeDefinitions.map((d) => (
                  <option key={d.id} value={d.processKey}>
                    {d.processKey} — {d.processName} (v{d.version})
                  </option>
                ))}
              </select>
            </label>
            <label>
              Başlatan Kişi
              <input disabled value={`${user.username} (${user.role}${user.department ? ' · ' + user.department : ''})`} />
            </label>

            {formSchema.length === 0 ? (
              <p className="muted">
                Bu süreç tanımında bir <code>formSchema</code> tanımlı değil; Süreç Tanımları sayfasından
                "Başlatma Formu Değişkenleri" ekleyerek bu süreç için dinamik form üretebilirsin.
              </p>
            ) : (
              <div className="dynamic-form">
                {formSchema.map((field) => (
                  <DynamicFormField
                    key={field.key}
                    field={field}
                    value={values[field.key]}
                    onChange={updateValue}
                  />
                ))}
              </div>
            )}

            <button className="btn btn--primary" type="submit" disabled={submitting}>
              {submitting ? 'Başlatılıyor…' : 'Süreci Başlat'}
            </button>
          </form>
        </section>
      )}

      {result && (
        <section className="card">
          <div className="card__title-row">
            <h2 className="card__title">Oluşturulan Instance</h2>
            <StatusPill status={result.status} />
          </div>
          <dl className="kv">
            <dt>Instance ID</dt>
            <dd className="mono">{result.id}</dd>
            <dt>Şu anki adım</dt>
            <dd className="mono">{result.currentNodeId}</dd>
          </dl>
          <JsonView value={result} />
          <button className="btn btn--secondary" onClick={() => onViewInstance(result.id)}>
            Süreç Detayında Görüntüle →
          </button>
        </section>
      )}
    </div>
  )
}
