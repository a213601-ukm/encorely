import { Plus, Trash2, Wallet, Check, CircleDashed } from 'lucide-react'
import { NumberField, TextField, Field, Banner, SegmentedControl } from '../../components/FormControls.jsx'
import { validateAmount } from '../../logic/validation.js'
import { calculateBudget, formatRm } from '../../logic/budget.js'
import { newExpenseId } from '../../logic/planState.js'

const CATEGORIES = [
  { value: 'ticket', label: 'Ticket' },
  { value: 'transport', label: 'Transportation' },
  { value: 'food', label: 'Food and drinks' },
  { value: 'merch', label: 'Merchandise' },
  { value: 'contingency', label: 'Contingency' },
  { value: 'other', label: 'Other' },
]

export function validateStep6(draft) {
  const { budget } = draft
  const errors = {}
  const totalError = validateAmount(budget.totalBudget, 'Total budget')
  if (totalError) errors.totalBudget = totalError
  budget.items.forEach((item, index) => {
    const amountError = validateAmount(item.amount, `Expense ${index + 1} amount`)
    if (amountError) errors[`items.${item.id}.amount`] = amountError
    if (!item.label || item.label.trim() === '') {
      errors[`items.${item.id}.label`] = `Expense ${index + 1}: label is required.`
    }
  })
  return { valid: Object.keys(errors).length === 0, errors }
}

/** Allow RM 0 and zero-cost lines; amounts are kept as numbers (or '' while empty). */
export default function Step6Budget({ draft, setDraft, showErrors }) {
  const { valid, errors } = validateStep6(draft)
  const errorFor = (key) => (showErrors && !valid ? errors[key] : null)
  const setBudget = (patch) => setDraft({ ...draft, budget: { ...draft.budget, ...patch } })

  // Live preview from the existing budget engine (totals from valid entries only).
  const preview = calculateBudget(draft.budget)

  const updateItem = (id, patch) =>
    setBudget({ items: draft.budget.items.map((item) => (item.id === id ? { ...item, ...patch } : item)) })

  const removeItem = (id) => setBudget({ items: draft.budget.items.filter((item) => item.id !== id) })

  const addItem = () =>
    setBudget({
      items: [
        ...draft.budget.items,
        { id: newExpenseId(), category: 'other', label: '', amount: 0, paid: false },
      ],
    })

  return (
    <div className="wizard-body">
      <p className="text-secondary wizard-intro">
        Plan your spending for the night. RM 0 is a valid budget — you can always edit expenses
        later.
      </p>

      <NumberField
        label="Total budget"
        value={draft.budget.totalBudget}
        onChange={(v) => setBudget({ totalBudget: v })}
        min={0}
        step={10}
        suffix="RM"
        error={errorFor('totalBudget')}
        helper="Everything you're willing to spend on this concert."
      />

      <section aria-label="Expenses" className="expense-list">
        <p className="field-label" style={{ margin: 'var(--space-5) 0 var(--space-3)' }}>
          Expenses
        </p>
        {draft.budget.items.length === 0 ? (
          <p className="text-secondary wizard-empty">No expenses yet — add your ticket, transport, and more.</p>
        ) : (
          draft.budget.items.map((item, index) => (
            <article key={item.id} className="card expense-card">
              <div className="expense-head">
                <p className="text-meta">Expense {index + 1}</p>
                <button
                  type="button"
                  className="btn btn-danger btn-icon"
                  aria-label={`Remove ${item.label || `expense ${index + 1}`}`}
                  onClick={() => removeItem(item.id)}
                >
                  <Trash2 size={16} aria-hidden="true" />
                </button>
              </div>
              <div className="activity-grid">
                <TextField
                  label="What is it for?"
                  value={item.label}
                  onChange={(v) => updateItem(item.id, { label: v })}
                  error={errorFor(`items.${item.id}.label`)}
                  autoComplete="off"
                />
                <Field label="Category">
                  <select
                    className="input"
                    value={item.category}
                    onChange={(event) => updateItem(item.id, { category: event.target.value })}
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </Field>
                <NumberField
                  label="Amount"
                  value={item.amount}
                  onChange={(v) => updateItem(item.id, { amount: v })}
                  min={0}
                  step={5}
                  suffix="RM"
                  error={errorFor(`items.${item.id}.amount`)}
                  helper="RM 0 is allowed."
                />
                <Field label="Paid yet?">
                  <SegmentedControl
                    name="Paid status"
                    label={`${item.label || 'expense'} paid status`}
                    value={item.paid ? 'paid' : 'unpaid'}
                    onChange={(v) => updateItem(item.id, { paid: v === 'paid' })}
                    options={[
                      { value: 'unpaid', label: 'Not yet' },
                      { value: 'paid', label: 'Paid' },
                    ]}
                  />
                </Field>
              </div>
            </article>
          ))
        )}
        <button type="button" className="btn btn-secondary add-custom-btn" onClick={addItem}>
          <Plus size={18} aria-hidden="true" /> Add expense
        </button>
      </section>

      <aside className="card budget-live" aria-label="Budget totals">
        <p className="text-meta">
          <Wallet size={12} aria-hidden="true" /> Live totals
        </p>
        <dl className="budget-rows">
          <div>
            <dt>Total planned spending</dt>
            <dd className="text-numerics">{formatRm(preview.totalPlannedSen)}</dd>
          </div>
          <div>
            <dt>Already paid</dt>
            <dd className="text-numerics">
              <Check size={14} aria-hidden="true" style={{ color: 'var(--success)' }} />{' '}
              {formatRm(preview.totalPaidSen)}
            </dd>
          </div>
          <div>
            <dt>Still needed on concert day</dt>
            <dd className="text-numerics">
              <CircleDashed size={14} aria-hidden="true" style={{ color: 'var(--warning)' }} />{' '}
              {formatRm(preview.stillNeededSen)}
            </dd>
          </div>
          <div className={preview.remainingSen < 0 ? 'budget-negative' : 'budget-positive'}>
            <dt>Remaining budget</dt>
            <dd className="text-numerics">{formatRm(preview.remainingSen)}</dd>
          </div>
        </dl>
        {preview.overBudget ? (
          <Banner tone="warning" icon={Wallet} title={`Over budget by ${formatRm(preview.overspendingSen)}`}>
            <p>
              {preview.suggestions[0]} You can still continue — this is a heads-up, not a blocker.
            </p>
          </Banner>
        ) : null}
      </aside>
    </div>
  )
}
