import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Plus,
  Trash2,
  Pencil,
  Check,
  CircleDashed,
  Sparkles,
  X,
  AlertTriangle,
} from 'lucide-react'
import { usePlan } from '../context/PlanContext.jsx'
import { Banner, Field, NumberField, SegmentedControl, TextField } from '../components/FormControls.jsx'
import ConfirmDialog from '../components/ConfirmDialog.jsx'
import { formatRm } from '../logic/budget.js'
import { validateAmount } from '../logic/validation.js'
import { newExpenseId } from '../logic/planState.js'

const CATEGORIES = [
  { value: 'ticket', label: 'Ticket' },
  { value: 'transport', label: 'Transportation' },
  { value: 'food', label: 'Food and drinks' },
  { value: 'merch', label: 'Merchandise' },
  { value: 'contingency', label: 'Contingency' },
  { value: 'other', label: 'Other' },
]

const CATEGORY_LABELS = Object.fromEntries(CATEGORIES.map((c) => [c.value, c.label]))

const CATEGORY_DOTS = {
  ticket: 'var(--primary)',
  transport: 'var(--success)',
  food: 'var(--warning)',
  merch: 'var(--accent)',
  contingency: 'var(--text-muted)',
  other: 'var(--focus-ring)',
}

/**
 * Budget page (spec §2.5, DESIGN_GUIDE §6.6): editable total budget, expense
 * CRUD with categories and paid/unpaid, totals from the budget engine
 * (integer-sen, 2 dp), paid vs still-needed split, category breakdown, and
 * overspend warnings. All math comes from budget.js — this component only
 * edits and renders. Changes persist immediately through updatePlan; the
 * dashboard summary derives from the same plan, so it updates with it.
 */
export default function Budget() {
  const { plan, budgetSummary, updatePlan } = usePlan()
  const [editingId, setEditingId] = useState(null)
  const [confirmDelete, setConfirmDelete] = useState(null)

  if (!plan) {
    return (
      <section className="dashboard-empty card">
        <span aria-hidden="true" style={{ color: 'var(--text-muted)' }}>
          <Sparkles size={32} />
        </span>
        <h1 className="text-h2">No budget yet</h1>
        <p className="text-secondary">Create a concert plan first — your budget lives inside it.</p>
        <div className="cta-row" style={{ justifyContent: 'center', marginTop: 'var(--space-4)' }}>
          <Link to="/onboarding" className="btn btn-primary">
            Start planning
          </Link>
        </div>
      </section>
    )
  }

  const setBudget = (transform) =>
    updatePlan((currentPlan) => ({
      ...currentPlan,
      budget: transform(currentPlan.budget),
    }))

  const setTotalBudget = (value) => {
    if (value === '' || value < 0) return // invalid edits are simply not applied
    setBudget((budget) => ({ ...budget, totalBudget: value }))
  }

  const addItem = () =>
    setBudget((budget) => ({
      ...budget,
      items: [
        ...budget.items,
        { id: newExpenseId(), category: 'other', label: '', amount: 0, paid: false },
      ],
    }))

  const removeItem = (id) =>
    setBudget((budget) => ({ ...budget, items: budget.items.filter((item) => item.id !== id) }))

  return (
    <section className="budget-page" aria-labelledby="budget-title">
      <header className="page-head">
        <div>
          <h1 id="budget-title" className="text-h1">
            Budget
          </h1>
          <p className="text-secondary">{plan.concert.concertName} — plan your spending in RM.</p>
        </div>
      </header>

      <section className="card budget-summary-card" aria-label="Budget summary">
        <div className="budget-summary-grid">
          <NumberField
            label="Total budget"
            value={plan.budget.totalBudget}
            onChange={setTotalBudget}
            min={0}
            step={10}
            suffix="RM"
            helper="RM 0 is a valid budget."
          />
          <dl className="budget-rows">
            <div>
              <dt>Estimated expenses</dt>
              <dd className="text-numerics">{formatRm(budgetSummary.totalPlannedSen)}</dd>
            </div>
            <div>
              <dt>Already paid</dt>
              <dd className="text-numerics">
                <Check size={14} aria-hidden="true" style={{ color: 'var(--success)' }} />{' '}
                {formatRm(budgetSummary.totalPaidSen)}
              </dd>
            </div>
            <div>
              <dt>Still needed on concert day</dt>
              <dd className="text-numerics">
                <CircleDashed size={14} aria-hidden="true" style={{ color: 'var(--warning)' }} />{' '}
                {formatRm(budgetSummary.stillNeededSen)}
              </dd>
            </div>
            <div className={budgetSummary.remainingSen < 0 ? 'budget-negative' : 'budget-positive'}>
              <dt>Remaining budget</dt>
              <dd className="text-numerics">{formatRm(budgetSummary.remainingSen)}</dd>
            </div>
          </dl>
        </div>
        {budgetSummary.overBudget ? (
          <Banner
            tone="warning"
            icon={AlertTriangle}
            title={`Over budget by ${formatRm(budgetSummary.overspendingSen)}`}
          >
            <ul>
              {budgetSummary.suggestions.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
          </Banner>
        ) : null}
      </section>

      <section aria-label="Spending breakdown" className="card budget-breakdown">
        <p className="text-meta">Where it goes</p>
        {budgetSummary.categoryTotals.length === 0 ? (
          <p className="text-secondary">No expenses yet — add your first one below.</p>
        ) : (
          <ul className="budget-categories">
            {budgetSummary.categoryTotals.map((cat) => (
              <li key={cat.category}>
                <span
                  className="budget-dot"
                  aria-hidden="true"
                  style={{ background: CATEGORY_DOTS[cat.category] ?? CATEGORY_DOTS.other }}
                />
                <span className="budget-cat-name">{CATEGORY_LABELS[cat.category] ?? cat.category}</span>
                <span className="text-secondary">
                  · {cat.count} item{cat.count === 1 ? '' : 's'}
                </span>
                <span className="budget-cat-amount text-numerics">{formatRm(cat.totalSen)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-label="Expenses" className="expense-list">
        <p className="field-label">Expenses</p>
        {plan.budget.items.length === 0 ? (
          <p className="text-secondary wizard-empty">
            No expenses yet — add your ticket, transport, and more.
          </p>
        ) : (
          plan.budget.items.map((item, index) =>
            editingId === item.id ? (
              <ExpenseEditor
                key={item.id}
                item={item}
                index={index}
                onSave={(patch) => {
                  setBudget((budget) => ({
                    ...budget,
                    items: budget.items.map((i) => (i.id === item.id ? { ...i, ...patch } : i)),
                  }))
                  setEditingId(null)
                }}
                onCancel={() => setEditingId(null)}
              />
            ) : (
              <article key={item.id} className="card expense-card">
                <div className="expense-head">
                  <h3 className="text-h3">{item.label || `Expense ${index + 1}`}</h3>
                  <div className="expense-head-actions">
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon"
                      aria-label={`Edit ${item.label || `expense ${index + 1}`}`}
                      onClick={() => setEditingId(item.id)}
                    >
                      <Pencil size={16} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger btn-icon"
                      aria-label={`Delete ${item.label || `expense ${index + 1}`}`}
                      onClick={() => setConfirmDelete(item)}
                    >
                      <Trash2 size={16} aria-hidden="true" />
                    </button>
                  </div>
                </div>
                <div className="expense-view">
                  <span className="badge badge-lavender">
                    {CATEGORY_LABELS[item.category] ?? item.category ?? 'Other'}
                  </span>
                  <span className={`badge ${item.paid ? 'badge-success' : 'badge-warning'}`}>
                    {item.paid ? (
                      <>
                        <Check size={12} aria-hidden="true" /> Paid
                      </>
                    ) : (
                      <>
                        <CircleDashed size={12} aria-hidden="true" /> Not yet paid
                      </>
                    )}
                  </span>
                  <span className="expense-amount text-numerics">
                    {formatRm(Math.round((item.amount || 0) * 100))}
                  </span>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() =>
                      setBudget((budget) => ({
                        ...budget,
                        items: budget.items.map((i) => (i.id === item.id ? { ...i, paid: !i.paid } : i)),
                      }))
                    }
                  >
                    {item.paid ? 'Mark unpaid' : 'Mark paid'}
                  </button>
                </div>
              </article>
            ),
          )
        )}
        <button type="button" className="btn btn-secondary add-custom-btn" onClick={addItem}>
          <Plus size={18} aria-hidden="true" /> Add expense
        </button>
      </section>

      <ConfirmDialog
        open={confirmDelete !== null}
        title="Delete this expense?"
        confirmLabel="Yes, delete it"
        cancelLabel="Keep it"
        confirmTone="danger"
        onConfirm={() => {
          removeItem(confirmDelete.id)
          setConfirmDelete(null)
        }}
        onCancel={() => setConfirmDelete(null)}
      >
        <p>
          “{confirmDelete?.label || 'This expense'}” (
          {formatRm(Math.round((confirmDelete?.amount ?? 0) * 100))}) will be removed from your
          budget. This cannot be undone.
        </p>
      </ConfirmDialog>
    </section>
  )
}

/** Inline editor for one expense line — validated before it can save. */
function ExpenseEditor({ item, index, onSave, onCancel }) {
  const [label, setLabel] = useState(item.label)
  const [amountText, setAmountText] = useState(String(item.amount ?? 0))
  const [category, setCategory] = useState(item.category ?? 'other')
  const [paid, setPaid] = useState(item.paid === true)
  const [errors, setErrors] = useState({})

  const save = () => {
    const nextErrors = {}
    if (label.trim() === '') nextErrors.label = 'Give this expense a short label.'
    const trimmed = amountText.trim()
    const amountError = validateAmount(trimmed === '' ? null : Number(trimmed), 'Amount')
    if (trimmed === '') nextErrors.amount = 'Amount is required.'
    else if (amountError) nextErrors.amount = amountError
    else if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) nextErrors.amount = 'Enter a valid amount (up to 2 decimals).'
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return
    onSave({ label: label.trim(), amount: Math.round(Number(trimmed) * 100) / 100, category, paid })
  }

  return (
    <article className="card expense-card">
      <div className="expense-head">
        <p className="text-meta">Editing expense {index + 1}</p>
        <button type="button" className="btn btn-ghost btn-icon" aria-label="Cancel editing" onClick={onCancel}>
          <X size={16} aria-hidden="true" />
        </button>
      </div>
      <div className="activity-grid">
        <TextField
          label="What is it for?"
          value={label}
          onChange={setLabel}
          error={errors.label}
          autoComplete="off"
        />
        <Field label="Amount (RM)" error={errors.amount} helper="RM 0 is allowed; negatives are not.">
          <input
            className="input text-numerics"
            type="text"
            inputMode="decimal"
            value={amountText}
            onChange={(event) => setAmountText(event.target.value.replace(/[^0-9.]/g, ''))}
            aria-invalid={errors.amount ? true : undefined}
          />
        </Field>
        <Field label="Category">
          <select className="input" value={category} onChange={(event) => setCategory(event.target.value)}>
            {CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Paid yet?">
          <SegmentedControl
            name="Paid status"
            label="Paid status"
            value={paid ? 'paid' : 'unpaid'}
            onChange={(v) => setPaid(v === 'paid')}
            options={[
              { value: 'unpaid', label: 'Not yet' },
              { value: 'paid', label: 'Paid' },
            ]}
          />
        </Field>
      </div>
      <div className="expense-editor-actions">
        <button type="button" className="btn btn-secondary" onClick={onCancel}>
          Cancel
        </button>
        <button type="button" className="btn btn-primary" onClick={save}>
          <Check size={18} aria-hidden="true" /> Save expense
        </button>
      </div>
    </article>
  )
}
