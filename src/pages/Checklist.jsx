import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Plus,
  Trash2,
  Pencil,
  Check,
  Sparkles,
  X,
  AlertTriangle,
  ShieldAlert,
  RotateCcw,
} from 'lucide-react'
import { usePlan } from '../context/PlanContext.jsx'
import { Banner } from '../components/FormControls.jsx'
import ConfirmDialog from '../components/ConfirmDialog.jsx'
import {
  buildChecklist,
  makeCustomItem,
  nextCustomItemId,
  deleteChecklistItem,
  updateChecklistItem,
  CHECKLIST_CATEGORIES,
} from '../logic/checklist.js'

const CATEGORY_ORDER = [
  'Essentials',
  'Clothing and comfort',
  'Fan items',
  'Transportation',
  'Final preparation',
  'Other',
]

/**
 * Checklist page (spec §2.6, DESIGN_GUIDE §6.7): personalized suggestions
 * (venue/ticket/transport/activities via checklist.js), grouped list with
 * completion toggles, custom-item CRUD, live progress bar, and the persistent
 * organizer-restriction reminder. Checklist edits never touch scheduling
 * inputs, so a confirmed Running Late revision is preserved automatically.
 */
export default function Checklist() {
  const { plan, checklist, updatePlan } = usePlan()
  const [newItemText, setNewItemText] = useState('')
  const [newItemCategory, setNewItemCategory] = useState('Essentials')
  const [newItemError, setNewItemError] = useState(null)
  const [editingId, setEditingId] = useState(null)
  const [confirmDelete, setConfirmDelete] = useState(null)
  const [confirmReset, setConfirmReset] = useState(false)

  const grouped = useMemo(() => {
    if (!checklist) return []
    const groups = new Map()
    for (const item of checklist.items) {
      const category = item.category || 'Other'
      if (!groups.has(category)) groups.set(category, [])
      groups.get(category).push(item)
    }
    return [...groups.entries()]
      .sort((a, b) => {
        const ai = CATEGORY_ORDER.indexOf(a[0])
        const bi = CATEGORY_ORDER.indexOf(b[0])
        return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi)
      })
      .map(([category, items]) => ({ category, items }))
  }, [checklist])

  if (!plan) {
    return (
      <section className="dashboard-empty card">
        <span aria-hidden="true" style={{ color: 'var(--text-muted)' }}>
          <Sparkles size={32} />
        </span>
        <h1 className="text-h2">No checklist yet</h1>
        <p className="text-secondary">
          Create a concert plan first — suggestions are personalized to your venue, ticket, and
          transport.
        </p>
        <div className="cta-row" style={{ justifyContent: 'center', marginTop: 'var(--space-4)' }}>
          <Link to="/onboarding" className="btn btn-primary">
            Start planning
          </Link>
        </div>
      </section>
    )
  }

  const setChecklist = (transform) =>
    updatePlan((currentPlan) => ({ ...currentPlan, checklist: transform(currentPlan.checklist) }))

  const toggleItem = (id) =>
    setChecklist((items) => items.map((item) => (item.id === id ? { ...item, done: !item.done } : item)))

  const addCustom = () => {
    const label = newItemText.trim()
    if (label === '') {
      setNewItemError('Type what you want to remember, then press Add.')
      return
    }
    setNewItemError(null)
    updatePlan((currentPlan) => ({
      ...currentPlan,
      checklist: [
        ...currentPlan.checklist,
        makeCustomItem(nextCustomItemId(currentPlan), label, false, newItemCategory),
      ],
    }))
    setNewItemText('')
  }

  const removeItem = (id) =>
    updatePlan((currentPlan) => deleteChecklistItem(currentPlan, id))

  const resetProgress = () => {
    setConfirmReset(false)
    setChecklist((items) => items.map((item) => ({ ...item, done: false })))
  }

  const done = checklist.progress.done
  const total = checklist.progress.total

  return (
    <section className="checklist-page" aria-labelledby="checklist-title">
      <header className="page-head">
        <div>
          <h1 id="checklist-title" className="text-h1">
            Preparation checklist
          </h1>
          <p className="text-secondary">
            Personalized for your {plan.concert.indoor ? 'indoor' : 'outdoor'} show,{' '}
            {plan.concert.ticketType} ticket, and {plan.transport.method.toUpperCase()} trip.
          </p>
        </div>
        {total > 0 && done > 0 ? (
          <button type="button" className="btn btn-ghost" onClick={() => setConfirmReset(true)}>
            <RotateCcw size={16} aria-hidden="true" /> Reset progress
          </button>
        ) : null}
      </header>

      <Banner tone="warning" icon={ShieldAlert} title="Verify organizer restrictions">
        <p>{checklist.reminder}</p>
      </Banner>

      <section className="card checklist-progress" aria-label="Completion progress">
        <div className="progress">
          <div className="progress-fill" style={{ width: `${total === 0 ? 0 : Math.round((done / total) * 100)}%` }} />
        </div>
        <p className="text-secondary text-numerics" aria-live="polite">
          {done} of {total} done
        </p>
      </section>

      {grouped.map(({ category, items }) => (
        <section key={category} aria-label={category} className="checklist-group">
          <h2 className="text-h3 checklist-group-title">{category}</h2>
          <ul className="checklist-items">
            {items.map((item) =>
              editingId === item.id ? (
                <ChecklistItemEditor
                  key={item.id}
                  item={item}
                  onSave={(label, category) => {
                    updatePlan((currentPlan) =>
                      updateChecklistItem(currentPlan, item.id, { label, category }),
                    )
                    setEditingId(null)
                  }}
                  onCancel={() => setEditingId(null)}
                />
              ) : (
                <li key={item.id} className={`checklist-item ${item.done ? 'checklist-item-done' : ''}`}>
                  <button
                    type="button"
                    className={`checkbox ${item.done ? 'checkbox-on' : ''}`}
                    aria-pressed={item.done}
                    aria-label={`Mark “${item.label}” as ${item.done ? 'not done' : 'done'}`}
                    onClick={() => toggleItem(item.id)}
                  >
                    {item.done ? <Check size={16} aria-hidden="true" /> : null}
                  </button>
                  <span className="checklist-label">{item.label}</span>
                  {item.source === 'custom' ? <span className="badge badge-muted">Custom</span> : null}
                  <span className="checklist-item-actions">
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon"
                      aria-label={`Edit ${item.label}`}
                      onClick={() => setEditingId(item.id)}
                    >
                      <Pencil size={16} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger btn-icon"
                      aria-label={`Delete ${item.label}`}
                      onClick={() => setConfirmDelete(item)}
                    >
                      <Trash2 size={16} aria-hidden="true" />
                    </button>
                  </span>
                </li>
              ),
            )}
          </ul>
        </section>
      ))}

      <section aria-label="Add a custom item" className="card checklist-add">
        <label htmlFor="new-checklist-item" className="field-label">
          Add your own item
        </label>
        <div className="checklist-add-row">
          <input
            id="new-checklist-item"
            className="input"
            type="text"
            value={newItemText}
            placeholder="e.g. Bring the fan banner"
            onChange={(event) => {
              setNewItemText(event.target.value)
              setNewItemError(null)
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') addCustom()
            }}
          />
          <button type="button" className="btn btn-primary" onClick={addCustom}>
            <Plus size={18} aria-hidden="true" /> Add
          </button>
        </div>
        <div className="checklist-add-category">
          <label htmlFor="new-checklist-category" className="field-label">
            Category
          </label>
          <select
            id="new-checklist-category"
            className="input"
            value={newItemCategory}
            onChange={(event) => setNewItemCategory(event.target.value)}
          >
            {CHECKLIST_CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>
        </div>
        {newItemError ? (
          <p className="field-error-message" role="alert">
            <AlertTriangle size={14} aria-hidden="true" /> {newItemError}
          </p>
        ) : null}
      </section>

      <ConfirmDialog
        open={confirmDelete !== null}
        title="Delete this item?"
        confirmLabel="Yes, delete it"
        cancelLabel="Keep it"
        confirmTone="danger"
        onConfirm={() => {
          removeItem(confirmDelete.id)
          setConfirmDelete(null)
        }}
        onCancel={() => setConfirmDelete(null)}
      >
        <p>“{confirmDelete?.label}” will be removed from your checklist. This cannot be undone.</p>
      </ConfirmDialog>

      <ConfirmDialog
        open={confirmReset}
        title="Reset checklist progress?"
        confirmLabel="Yes, uncheck all"
        cancelLabel="Keep my progress"
        confirmTone="danger"
        onConfirm={resetProgress}
        onCancel={() => setConfirmReset(false)}
      >
        <p>
          This unchecks all {total} items. The items themselves (including your custom ones) stay —
          only the checkmarks are cleared.
        </p>
      </ConfirmDialog>
    </section>
  )
}

function ChecklistItemEditor({ item, onSave, onCancel }) {
  const [label, setLabel] = useState(item.label)
  const [category, setCategory] = useState(item.category || 'Other')
  const [error, setError] = useState(null)

  const save = () => {
    const trimmed = label.trim()
    if (trimmed === '') {
      setError('The label cannot be empty.')
      return
    }
    onSave(trimmed, category)
  }

  return (
    <li className="checklist-item checklist-item-editing">
      <span className={`checkbox ${item.done ? 'checkbox-on' : ''}`} aria-hidden="true">
        {item.done ? <Check size={16} /> : null}
      </span>
      <div className="checklist-edit-fields">
        <input
          className="input"
          type="text"
          value={label}
          aria-label={`Edit ${item.label}`}
          onChange={(event) => {
            setLabel(event.target.value)
            setError(null)
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') save()
            if (event.key === 'Escape') onCancel()
          }}
        />
        <div className="checklist-edit-category">
          <label htmlFor={`edit-category-${item.id}`} className="field-label">
            Category
          </label>
          <select
            id={`edit-category-${item.id}`}
            className="input"
            value={category}
            onChange={(event) => setCategory(event.target.value)}
          >
            {CHECKLIST_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
        {error ? <p className="field-error-message">{error}</p> : null}
      </div>
      <span className="checklist-item-actions">
        <button type="button" className="btn btn-ghost btn-icon" aria-label="Cancel editing" onClick={onCancel}>
          <X size={16} aria-hidden="true" />
        </button>
        <button type="button" className="btn btn-primary btn-icon" aria-label="Save item" onClick={save}>
          <Check size={16} aria-hidden="true" />
        </button>
      </span>
    </li>
  )
}

