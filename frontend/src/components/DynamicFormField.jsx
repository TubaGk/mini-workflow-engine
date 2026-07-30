export default function DynamicFormField({ field, value, onChange }) {
  const { key, label, type, required, options } = field
  const common = {
    id: `dyn-${key}`,
    required: !!required,
  }

  return (
    <label>
      {label}
      {required && <span className="required-mark"> *</span>}
      {type === 'SELECT' ? (
        <select {...common} value={value ?? ''} onChange={(e) => onChange(key, e.target.value)}>
          <option value="" disabled>
            Seçiniz…
          </option>
          {(options || []).map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
        </select>
      ) : type === 'NUMBER' ? (
        <input
          {...common}
          type="number"
          value={value ?? ''}
          onChange={(e) => onChange(key, e.target.value === '' ? '' : Number(e.target.value))}
        />
      ) : type === 'DATE' ? (
        <input {...common} type="date" value={value ?? ''} onChange={(e) => onChange(key, e.target.value)} />
      ) : (
        <input {...common} type="text" value={value ?? ''} onChange={(e) => onChange(key, e.target.value)} />
      )}
    </label>
  )
}
