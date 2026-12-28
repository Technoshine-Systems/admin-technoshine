import { useEffect, useState } from 'react'
import { productTables } from '../services/productTables.js'

function ProductFields({ view, editing, updateField }) {
  const [choices, setChoices] = useState([])
  const [error, setError] = useState('')
  const reference = view.fields.find((field) => field.source && !(editing.original && field.key === view.primaryField))
  const source = productTables[reference?.source]

  useEffect(() => {
    if (!source) return
    let active = true
    source.load()
      .then((rows) => {
        if (active) setChoices(rows)
      })
      .catch((requestError) => {
        if (active) setError(requestError.message)
      })
    return () => {
      active = false
    }
  }, [source])

  return (
    <div className="product-fields">
      {error && <div className="alert" role="alert">{error}</div>}
      {view.fields.map((field) => {
        const props = {
          disabled: Boolean(editing.original && field.key === view.primaryField),
          required: field.required,
          value: editing.record[field.key] ?? '',
          onChange: (event) => updateField(field.key, event.target.value),
        }
        return (
          <label key={field.key}>
            {field.label}{field.required ? ' *' : ''}
            {field === reference ? (
              <select {...props}>
                <option value="">Select {field.label.toLowerCase()}</option>
                {choices.map((row) => {
                  const id = source.id(row)
                  const name = row.category_name || row.product_name || row.size_label
                  return <option key={id} value={id}>{id} · {name}</option>
                })}
              </select>
            ) : field.type === 'textarea' ? (
              <textarea {...props} rows={6} />
            ) : (
              <input
                {...props}
                type={field.type || 'text'}
                min={field.min}
                max={field.max}
                step={field.step}
                maxLength={field.maxLength}
              />
            )}
          </label>
        )
      })}
    </div>
  )
}

export default ProductFields
