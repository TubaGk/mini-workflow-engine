import { useEffect, useState } from 'react'
import { deployDefinition, getDefinitions } from '../api/client'
import ErrorBanner from '../components/ErrorBanner'
import FormSchemaBuilder, { formSchemaToRows, rowsToFormSchema } from '../components/FormSchemaBuilder'

const EXAMPLE_JSON = `{
  "processKey": "izin-talebi",
  "processName": "Çalışan İzin Talebi Süreci",
  "version": 1,
  "startNode": "izin_talebi_baslat",
  "formSchema": [
    {
      "key": "gunSayisi",
      "type": "NUMBER",
      "label": "Gün Sayısı",
      "required": true
    },
    {
      "key": "izinturu",
      "type": "SELECT",
      "label": "İzin Türü",
      "options": ["Yıllık", "Mazeret"],
      "required": true
    },
    {
      "key": "aciklama",
      "type": "TEXT",
      "label": "Açıklama",
      "required": false
    }
  ],
  "nodes": {
    "izin_talebi_baslat": {
      "type": "START",
      "nextNode": "surec_bitti"
    },
    "surec_bitti": {
      "type": "END"
    }
  }
}`

export default function DefinitionsPage() {
  const [definitions, setDefinitions] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const [jsonText, setJsonText] = useState(EXAMPLE_JSON)
  const [formRows, setFormRows] = useState(() => {
    try {
      return formSchemaToRows(JSON.parse(EXAMPLE_JSON).formSchema)
    } catch {
      return []
    }
  })
  
  const [deployedBy, setDeployedBy] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState(null)

  async function loadDefinitions() {
    setLoading(true)
    setError(null)
    try {
      const data = await getDefinitions()
      data.sort((a, b) => a.processKey.localeCompare(b.processKey) || b.version - a.version)
      setDefinitions(data)
    } catch (err) {
      setError(err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadDefinitions()
  }, [])


  function handleJsonChange(e) {
    const val = e.target.value
    setJsonText(val)

    try {
      const parsed = JSON.parse(val)
      if (Array.isArray(parsed.formSchema)) {
        setFormRows(formSchemaToRows(parsed.formSchema))
      }
    } catch {
      
    }
  }

  
  function handleFormRowsChange(newRows) {
    setFormRows(newRows)

    try {
      let parsed = JSON.parse(jsonText)
      
      parsed.formSchema = rowsToFormSchema(newRows)
      setJsonText(JSON.stringify(parsed, null, 2))
    } catch {
  
      setFormError(new Error("JSON formatı bozuk olduğu için değişken değişikliği JSON'a yansıtılamadı. Lütfen JSON syntax'ını düzeltin."))
    }
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setFormError(null)

    let parsed
    try {
      parsed = JSON.parse(jsonText)
    } catch {
      setFormError(new Error('JSON geçersiz. Parantezleri ve virgülleri kontrol et.'))
      return
    }

    if (!parsed.processKey || !parsed.processName || !parsed.startNode || !parsed.nodes) {
      setFormError(
        new Error('JSON içinde processKey, processName, startNode ve nodes alanlarının hepsi bulunmalı.'),
      )
      return
    }

    // Form builder'daki güncel satırları alıp JSON'a ekliyoruz
    const finalFormSchema = rowsToFormSchema(formRows)

    setSubmitting(true)
    try {
      await deployDefinition(
        {
          processKey: parsed.processKey,
          processName: parsed.processName,
          startNode: parsed.startNode,
          nodes: parsed.nodes,
          formSchema: finalFormSchema,
        },
        deployedBy || undefined,
      )
      await loadDefinitions()
    } catch (err) {
      setFormError(err)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="page">
      <header className="page__header">
        <h1>Süreç Tanımları</h1>
        <p>Yeni bir süreç tanımı JSON olarak deploy et; mevcut tanımları aşağıda gözden geçir.</p>
      </header>

      <section className="card">
        <h2 className="card__title">Yeni Tanım Deploy Et</h2>
        <ErrorBanner error={formError} />
        <form className="form" onSubmit={handleSubmit}>
          <label>
            Süreç Tanımı (JSON)
            <textarea
              className="mono"
              rows={18}
              required
              value={jsonText}
              onChange={handleJsonChange}
            />
          </label>

          <div>
            <label style={{ marginBottom: '0.5rem', fontWeight: 'bold', display: 'block' }}>
              Başlatma Formu Değişkenleri
            </label>
            <FormSchemaBuilder rows={formRows} onChange={handleFormRowsChange} />
          </div>

          <label>
            Deploy Eden (X-User-Id, opsiyonel)
            <input
              placeholder="boş bırakılırsa: sistem_admin"
              value={deployedBy}
              onChange={(e) => setDeployedBy(e.target.value)}
            />
          </label>

          <button className="btn btn--primary" type="submit" disabled={submitting}>
            {submitting ? 'Deploy ediliyor…' : 'Deploy Et'}
          </button>
        </form>
      </section>

      <ErrorBanner error={error} />

      <section className="card">
        <h2 className="card__title">Kayıtlı Tanımlar</h2>
        {loading ? (
          <p className="muted">Yükleniyor…</p>
        ) : definitions.length === 0 ? (
          <p className="muted">Henüz hiçbir süreç tanımı deploy edilmemiş.</p>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Process Key</th>
                <th>Ad</th>
                <th>Versiyon</th>
                <th>Durum</th>
                <th>Başlangıç Düğümü</th>
                <th>Form Alanı Sayısı</th>
                <th>Deploy Eden</th>
              </tr>
            </thead>
            <tbody>
              {definitions.map((def) => (
                <tr key={def.id}>
                  <td className="mono">{def.processKey}</td>
                  <td>{def.processName}</td>
                  <td className="mono">v{def.version}</td>
                  <td>
                    <span className={`pill ${def.active ? 'pill--active' : 'pill--muted'}`}>
                      {def.active ? 'AKTİF' : 'PASİF'}
                    </span>
                  </td>
                  <td className="mono">{def.startNode}</td>
                  <td className="mono">{(def.formSchema || []).length}</td>
                  <td>{def.createdBy}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  )
}