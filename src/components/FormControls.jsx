import { useId } from 'react'
import { AlertCircle, Minus, Plus } from 'lucide-react'

/**
 * Field — label + control + helper/error wrapper (DESIGN_GUIDE §5.3).
 * Error is announced via aria-describedby and aria-invalid.
 */
export function Field({ label, error, helper, children, id }) {
  const autoId = useId()
  const fieldId = id || autoId
  const errorId = `${fieldId}-error`
  const helperId = `${fieldId}-helper`
  const describedBy = [error ? errorId : null, helper ? helperId : null].filter(Boolean).join(' ')
  return (
    <div className={`field ${error ? 'field-error' : ''}`}>
      <label htmlFor={fieldId} className="field-label">
        {label}
      </label>
      {children}
      {helper && !error ? (
        <p className="field-helper" id={helperId}>
          {helper}
        </p>
      ) : null}
      {error ? (
        <p className="field-error-message" id={errorId} role="alert">
          <AlertCircle size={14} aria-hidden="true" /> {error}
        </p>
      ) : null}
    </div>
  )
}

/**
 * TextField — visible label, error state, never placeholder-only.
 */
export function TextField({ label, error, helper, value, onChange, type = 'text', id, ...rest }) {
  const autoId = useId()
  const fieldId = id || autoId
  return (
    <Field label={label} error={error} helper={helper} id={fieldId}>
      <input
        id={fieldId}
        className="input"
        type={type}
        value={value ?? ''}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={error ? true : undefined}
        {...rest}
      />
    </Field>
  )
}

/**
 * TimeField — time input rendered as a plain HH:MM text field for uniform,
 * touch-friendly styling (type="time" spinners vary by browser and often
 * break at 44px touch targets).
 */
export function TimeField({ label, error, helper, value, onChange, id, ...rest }) {
  return (
    <TextField
      label={label}
      error={error}
      helper={helper}
      value={value ?? ''}
      onChange={(next) => onChange(next)}
      type="text"
      inputMode="numeric"
      placeholder="--:--"
      pattern="([01]\d|2[0-3]):[0-5]\d"
      id={id}
      {...rest}
    />
  )
}

/**
 * NumberField — numeric input with −/+ stepper buttons (each ≥44px), typed
 * input remains primary. Returns numbers (or '' while empty).
 */
export function NumberField({ label, error, helper, value, onChange, min = 0, max, step = 1, suffix, id, ...rest }) {
  const autoId = useId()
  const fieldId = id || autoId
  const numeric = typeof value === 'number' && !Number.isNaN(value) ? value : ''
  const clamp = (next) => {
    let v = next
    if (typeof min === 'number') v = Math.max(min, v)
    if (typeof max === 'number') v = Math.min(max, v)
    return Math.round(v)
  }
  return (
    <Field label={label} error={error} helper={helper} id={fieldId}>
      <div className="stepper">
        <button
          type="button"
          className="stepper-btn"
          aria-label={`Decrease ${label}`}
          onClick={() => onChange(clamp((numeric === '' ? min : numeric) - step))}
          disabled={numeric !== '' && numeric <= min}
        >
          <Minus size={18} aria-hidden="true" />
        </button>
        <div className="stepper-input-wrap">
          <input
            id={fieldId}
            className="input stepper-input"
            type="text"
            inputMode="numeric"
            value={numeric === '' ? '' : String(numeric)}
            onChange={(event) => {
              const raw = event.target.value.replace(/[^\d]/g, '')
              onChange(raw === '' ? '' : Number(raw.slice(0, 5)))
            }}
            aria-invalid={error ? true : undefined}
            {...rest}
          />
          {suffix ? <span className="stepper-suffix" aria-hidden="true">{suffix}</span> : null}
        </div>
        <button
          type="button"
          className="stepper-btn"
          aria-label={`Increase ${label}`}
          onClick={() => onChange(clamp((numeric === '' ? min : numeric) + step))}
          disabled={numeric !== '' && typeof max === 'number' && numeric >= max}
        >
          <Plus size={18} aria-hidden="true" />
        </button>
      </div>
    </Field>
  )
}

/**
 * SelectionCard — full-width tappable option card (DESIGN_GUIDE §5.3).
 */
export function SelectionCard({ icon: Icon, title, description, selected, onSelect, name }) {
  return (
    <button
      type="button"
      className={`selection-card ${selected ? 'selected' : ''}`}
      aria-pressed={selected}
      aria-label={`${name}: ${title}`}
      onClick={onSelect}
    >
      <span className="selection-icon" aria-hidden="true">
        {Icon ? <Icon size={22} /> : null}
      </span>
      <span className="selection-body">
        <span className="selection-title">{title}</span>
        {description ? <span className="selection-desc">{description}</span> : null}
      </span>
      {selected ? (
        <span className="selection-check" aria-hidden="true">
          <CheckIcon />
        </span>
      ) : null}
    </button>
  )
}

function CheckIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  )
}

/**
 * SegmentedControl — pill segment selector (§5.3).
 */
export function SegmentedControl({ options, value, onChange, name, label }) {
  return (
    <div role="radiogroup" aria-label={label || name} className="segmented">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={value === option.value}
          className={`segment ${value === option.value ? 'active' : ''}`}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

/**
 * Banner — page/section-level status panel (§5.5).
 * tone: 'warning' | 'danger' | 'success' | 'info'
 */
export function Banner({ tone = 'warning', title, icon: Icon, children }) {
  return (
    <div className={`banner banner-${tone}`} role={tone === 'danger' ? 'alert' : 'status'}>
      <span className="banner-icon" aria-hidden="true">
        {Icon ? <Icon size={18} /> : null}
      </span>
      <div>
        {title ? <p className="banner-title">{title}</p> : null}
        {children}
      </div>
    </div>
  )
}
