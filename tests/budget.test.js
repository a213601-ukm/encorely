import { describe, it, expect } from 'vitest'
import {
  calculateBudgetSummary,
  calculateBudget,
  round2,
  rmToSen,
  senToRm,
  formatRm,
} from '../src/logic/budget.js'
import { createSamplePlan } from '../src/logic/sampleData.js'

describe('sen arithmetic (floating-point precision)', () => {
  it('0.1 + 0.2 equals exactly 0.30 through sen conversion', () => {
    const totalSen = rmToSen(0.1) + rmToSen(0.2)
    expect(totalSen).toBe(30)
    expect(senToRm(totalSen)).toBe(0.3)
    expect(senToRm(totalSen)).not.toBe(0.1 + 0.2) // the classic float trap
  })

  it('round2 rounds half away from float noise to 2 dp', () => {
    expect(round2(0.1 + 0.2)).toBe(0.3)
    expect(round2(1.005)).toBe(1.01)
    expect(round2(2.675)).toBe(2.68)
    expect(round2(10)).toBe(10)
  })

  it('rmToSen / senToRm round-trip large and small values exactly', () => {
    for (const value of [0, 0.01, 12.34, 350, 123456.78]) {
      expect(senToRm(rmToSen(value))).toBe(value)
    }
  })

  it('formatRm renders exact two-decimal strings', () => {
    expect(formatRm(1250)).toBe('RM 12.50')
    expect(formatRm(5)).toBe('RM 0.05')
    expect(formatRm(0)).toBe('RM 0.00')
    expect(formatRm(-250)).toBe('-RM 2.50')
  })
})

describe('calculateBudgetSummary — totals', () => {
  it('computes the sample plan totals to the cent', () => {
    const summary = calculateBudgetSummary(createSamplePlan().budget)
    // 350 + 10 + 35 + 120 + 25 = 540 planned; 350 paid.
    expect(summary.totalPlannedSen).toBe(54000)
    expect(summary.totalPaidSen).toBe(35000)
    expect(summary.stillNeededSen).toBe(19000)
    expect(summary.totalBudgetSen).toBe(50000)
    expect(summary.remainingSen).toBe(-4000)
    expect(summary.overBudget).toBe(true)
    expect(summary.overspendingSen).toBe(4000)
    expect(summary.valid).toBe(true)
  })

  it('handles decimal amounts with exact sen precision', () => {
    const summary = calculateBudgetSummary({
      totalBudget: 10,
      items: [
        { id: 'e1', category: 'food', label: 'Kuih', amount: 0.1, paid: false },
        { id: 'e2', category: 'food', label: 'Air', amount: 0.2, paid: false },
        { id: 'e3', category: 'other', label: 'Fee', amount: 9.7, paid: false },
      ],
    })
    expect(summary.totalPlannedSen).toBe(1000)
    expect(summary.remainingSen).toBe(0)
    expect(summary.overBudget).toBe(false)
  })

  it('category totals group correctly and sort descending', () => {
    const summary = calculateBudgetSummary(createSamplePlan().budget)
    const ticket = summary.categoryTotals.find((c) => c.category === 'ticket')
    expect(ticket.totalSen).toBe(35000)
    expect(ticket.count).toBe(1)
    expect(summary.categoryTotals[0].category).toBe('ticket') // largest first
    expect(summary.categoryTotals).toHaveLength(5)
  })

  it('custom categories get their own totals; empty categories fall back to "other"', () => {
    const summary = calculateBudgetSummary({
      totalBudget: 100,
      items: [
        { id: 'e1', category: 'gifts', label: 'Friend gift', amount: 20, paid: false },
        { id: 'e2', category: '', label: 'Misc', amount: 5, paid: true },
      ],
    })
    const gifts = summary.categoryTotals.find((c) => c.category === 'gifts')
    expect(gifts.totalSen).toBe(2000)
    expect(gifts.count).toBe(1)
    const other = summary.categoryTotals.find((c) => c.category === 'other')
    expect(other.totalSen).toBe(500)
    expect(other.count).toBe(1)
    expect(summary.valid).toBe(true)
  })
})

describe('calculateBudgetSummary — paid vs unpaid', () => {
  it('splits paid and still-needed on concert day', () => {
    const summary = calculateBudgetSummary({
      totalBudget: 300,
      items: [
        { id: 'e1', category: 'ticket', label: 'Ticket', amount: 200, paid: true },
        { id: 'e2', category: 'transport', label: 'Grab', amount: 30, paid: false },
        { id: 'e3', category: 'food', label: 'Meal', amount: 20, paid: false },
      ],
    })
    expect(summary.totalPaidSen).toBe(20000)
    expect(summary.stillNeededSen).toBe(5000)
    expect(summary.remainingSen).toBe(5000)
    expect(summary.overBudget).toBe(false)
  })

  it('all-paid and all-unpaid extremes', () => {
    const allPaid = calculateBudgetSummary({
      totalBudget: 50,
      items: [{ id: 'e1', category: 'ticket', label: 'T', amount: 50, paid: true }],
    })
    expect(allPaid.stillNeededSen).toBe(0)

    const nonePaid = calculateBudgetSummary({
      totalBudget: 50,
      items: [{ id: 'e1', category: 'ticket', label: 'T', amount: 50, paid: false }],
    })
    expect(nonePaid.stillNeededSen).toBe(5000)
    expect(nonePaid.totalPaidSen).toBe(0)
  })
})

describe('calculateBudgetSummary — zero budget and zero-cost lines', () => {
  it('RM 0 total budget with zero-cost expenses is valid and never over budget', () => {
    const summary = calculateBudgetSummary({
      totalBudget: 0,
      items: [
        { id: 'e1', category: 'transport', label: 'Walk', amount: 0, paid: false },
        { id: 'e2', category: 'food', label: 'Free water', amount: 0, paid: true },
      ],
    })
    expect(summary.valid).toBe(true)
    expect(summary.overBudget).toBe(false)
    expect(summary.remainingSen).toBe(0)
    expect(summary.totalPlannedSen).toBe(0)
  })

  it('RM 0 budget with real expenses reports overspending', () => {
    const summary = calculateBudgetSummary({
      totalBudget: 0,
      items: [{ id: 'e1', category: 'food', label: 'Meal', amount: 25, paid: false }],
    })
    expect(summary.overBudget).toBe(true)
    expect(summary.overspendingSen).toBe(2500)
  })
})

describe('calculateBudgetSummary — invalid amounts', () => {
  it('rejects negative amounts with field-level errors and stays invalid', () => {
    const summary = calculateBudgetSummary({
      totalBudget: 100,
      items: [{ id: 'e1', category: 'food', label: 'Meal', amount: -5, paid: false }],
    })
    expect(summary.valid).toBe(false)
    expect(summary.errors[0].field).toBe('budget.items[0].amount')
    expect(summary.errors[0].message).toMatch(/cannot be negative/i)
    // Invalid entries are excluded from totals, never silently summed.
    expect(summary.totalPlannedSen).toBe(0)
  })

  it('rejects NaN and Infinity amounts', () => {
    for (const bad of [NaN, Infinity, -Infinity]) {
      const summary = calculateBudgetSummary({
        totalBudget: 100,
        items: [{ id: 'e1', category: 'food', label: 'Meal', amount: bad, paid: false }],
      })
      expect(summary.valid).toBe(false)
    }
    const nanTotal = calculateBudgetSummary({ totalBudget: NaN, items: [] })
    expect(nanTotal.valid).toBe(false)
    const infTotal = calculateBudgetSummary({ totalBudget: Infinity, items: [] })
    expect(infTotal.valid).toBe(false)
  })

  it('rejects non-numeric and missing amounts', () => {
    for (const bad of ['abc', '', null, undefined, true, {}]) {
      const summary = calculateBudgetSummary({
        totalBudget: 100,
        items: [{ id: 'e1', category: 'food', label: 'Meal', amount: bad, paid: false }],
      })
      expect(summary.valid).toBe(false)
      expect(summary.errors.length).toBeGreaterThan(0)
    }
  })

  it('rejects a missing budget object', () => {
    const summary = calculateBudgetSummary(null)
    expect(summary.valid).toBe(false)
    expect(summary.errors[0].message).toMatch(/missing/i)
  })
})

describe('calculateBudgetSummary — overspending suggestions', () => {
  it('suggests trimming optional categories first (never auto-modifies entries)', () => {
    const summary = calculateBudgetSummary(createSamplePlan().budget)
    expect(summary.suggestions.length).toBeGreaterThan(0)
    // The first suggestion addresses a genuinely optional category.
    expect(summary.suggestions[0]).toMatch(/contingency|merch/i)
    expect(summary.suggestions.at(-1)).toMatch(/never changes your expense entries/)
    // Suggestion-only: the plan data itself is untouched by this module.
  })

  it('no suggestions when within budget', () => {
    const summary = calculateBudgetSummary({
      totalBudget: 1000,
      items: [{ id: 'e1', category: 'food', label: 'Meal', amount: 30, paid: false }],
    })
    expect(summary.suggestions).toEqual([])
    expect(summary.overBudget).toBe(false)
  })
})

describe('calculateBudget (RM-number convenience view)', () => {
  it('exposes 2-dp RM numbers alongside exact sen values', () => {
    const budget = calculateBudget({
      totalBudget: 100,
      items: [
        { id: 'e1', category: 'food', label: 'A', amount: 0.1, paid: true },
        { id: 'e2', category: 'food', label: 'B', amount: 0.2, paid: false },
      ],
    })
    expect(budget.totalPlanned).toBe(0.3)
    expect(budget.totalPaid).toBe(0.1)
    expect(budget.stillNeeded).toBe(0.2)
    expect(budget.remaining).toBe(99.7)
    expect(budget.overspending).toBe(0)
    expect(budget.categoryTotals[0].total).toBe(0.3)
  })

  it('reports overspending as a positive RM amount', () => {
    const budget = calculateBudget(createSamplePlan().budget)
    expect(budget.overspending).toBe(40)
    expect(budget.remaining).toBe(-40)
  })
})
