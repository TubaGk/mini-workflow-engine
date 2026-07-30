import React from 'react'

const FIELD_TYPES = ['TEXT', 'NUMBER', 'SELECT', 'DATE']

function makeEmptyRow() {
  return {
    _rid: crypto.randomUUID(),
    key: '',
    label: '',
    type: 'TEXT',
    required: false,
    optionsText: '',
  }
}

export function rowsToFormSchema(rows) {
  return rows
    .filter((r) => r.key.trim() !== '')
    .map((r) => {
      const field = {
        key: r.key.trim(),
        type: r.type,
        label: r.label.trim() || r.key.trim(),
        required: !!r.required,
      }
      if (r.type === 'SELECT') {
        field.options = r.optionsText
          .split(',')
          .map((o) => o.trim())
          .filter(Boolean)
      }
      return field
    })
}

export function formSchemaToRows(formSchema) {
  if (!Array.isArray(formSchema)) return []
  return formSchema.map((f) => ({
    _rid: crypto.randomUUID(),
    key: f.key || '',
    label: f.label || '',
    type: f.type || 'TEXT',
    required: !!f.required,
    optionsText: Array.isArray(f.options) ? f.options.join(', ') : '',
  }))
}

export default function FormSchemaBuilder({ rows, onChange }) {
  function updateRow(rid, patch) {
    onChange(rows.map((r) => (r._rid === rid ? { ...r, ...patch } : r)))
  }

  function addRow() {
    onChange([...rows, makeEmptyRow()])
  }

  function removeRow(rid) {
    onChange(rows.filter((r) => r._rid !== rid))
  }

  return (
    <div className="form-builder">
      {rows.length === 0 ? (
        <p className="muted">
          Henüz değişken eklenmedi. Süreç başlatılırken kullanıcıya gösterilecek her alan için bir satır ekle.
        </p>
      ) : (
        <div className="form-builder__rows">
          <div className="form-builder__row form-builder__row--head">
            <span>Değişken Adı (key)</span>
            <span>Görünür Etiket</span>
            <span>Tip</span>
            <span>Zorunlu</span>
            <span></span>
          </div>
          {rows.map((row) => (
            <div className="form-builder__row" key={row._rid}>
              <input
                className="mono"
                placeholder="ör. gunSayisi, tutar"
                value={row.key}
                onChange={(e) => updateRow(row._rid, { key: e.target.value })}
              />
              <input
                placeholder="ör. Gün Sayısı, Masraf Tutarı"
                value={row.label}
                onChange={(e) => updateRow(row._rid, { label: e.target.value })}
              />
              <select value={row.type} onChange={(e) => updateRow(row._rid, { type: e.target.value })}>
                {FIELD_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
              <label className="form-builder__checkbox">
                <input
                  type="checkbox"
                  checked={row.required}
                  onChange={(e) => updateRow(row._rid, { required: e.target.checked })}
                />
              </label>
              <button
                type="button"
                className="btn btn--ghost btn--small"
                onClick={() => removeRow(row._rid)}
              >
                Sil
              </button>
              {row.type === 'SELECT' && (
                <input
                  className="form-builder__options"
                  placeholder="Seçenekler (virgülle ayır) — ör. Yıllık, Mazeret"
                  value={row.optionsText}
                  onChange={(e) => updateRow(row._rid, { optionsText: e.target.value })}
                />
              )}
            </div>
          ))}
        </div>
      )}
      <button type="button" className="btn btn--secondary btn--small" onClick={addRow}>
        + Değişken Ekle
      </button>
    </div>
  )
}