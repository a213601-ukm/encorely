/**
 * budget.js — Encorely budget engine (pure logic, zero React imports).
 *
 * All money is stored in the plan as plain RM numbers, but every calculation
 * here converts to INTEGER SEN (1 RM = 100 sen) first and converts back at
 * the boundary. This makes sums exact — 0.1 + 0.2 is 30 sen, not
 * 0.30000000000000004 — and keeps comparisons stable at two decimal places.
 *
 * RM 0 total budgets and zero-cost expense lines are valid. Negative,
 * non-numeric, NaN, and Infinity values are rejected.
 */

import { validateAmount } from './validation.js'

/**
 * Round a float to 2 decimal places (money boundary helper). Uses an epsilon
 * so values like 2.675 (stored as 2.67499999…9) and 1.005 round "up" as a
 * user entering the decimal would expect.
 */
export function round2(value) {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

/** Convert RM to integer sen. Throws on invalid input. */
export function rmToSen(value, label = 'Amount') {
  const error = validateAmount(value, label)
  if (error) throw new Error(error)
  return Math.round(value * 100)
}

/** Convert integer sen to an RM number rounded to 2 dp. */
export function senToRm(sen) {
  return round2(sen / 100)
}

/** Format sen as an RM string with exactly two decimals, e.g. "RM 12.50". */
export function formatRm(sen) {
  const sign = sen < 0 ? '-' : ''
  const abs = Math.abs(sen)
  return `${sign}RM ${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`
}

/**
 * Calculate the full budget summary for a plan's budget block.
 *
 * @param {object} budget - { totalBudget, items: [{id, category, label, amount, paid}] }
 * @returns {{
 *   totalBudgetSen: number, totalPlannedSen: number, totalPaidSen: number,
 *   stillNeededSen: number, remainingSen: number, overspendingSen: number,
 *   categoryTotals: Array<{category: string, totalSen: number, count: number}>,
 *   overBudget: boolean, suggestions: Array<string>, valid: boolean,
 *   errors: Array<{field: string, message: string}>
 * }}
 *   Invalid amounts make the result `valid: false` with field-level errors;
 *   totals are computed from the valid entries only (never silently from
 *   corrupted data).
 */
export function calculateBudgetSummary(budget) {
  const errors = []
  if (budget === null || typeof budget !== 'object') {
    return invalidSummary('Budget details are missing.')
  }

  let totalBudgetSen = 0
  if (budget.totalBudget !== undefined && budget.totalBudget !== null) {
    const error = validateAmount(budget.totalBudget, 'Total budget')
    if (error) {
      errors.push({ field: 'budget.totalBudget', message: error })
    } else {
      totalBudgetSen = rmToSen(budget.totalBudget)
    }
  }

  const items = Array.isArray(budget.items) ? budget.items : []
  let totalPlannedSen = 0
  let totalPaidSen = 0
  const categorySums = new Map()

  items.forEach((item, index) => {
    if (item === null || typeof item !== 'object') {
      errors.push({ field: `budget.items[${index}]`, message: `Expense ${index + 1} is not a valid expense entry.` })
      return
    }
    const amountError = validateAmount(item.amount, `Expense ${index + 1} amount`)
    if (amountError) {
      errors.push({ field: `budget.items[${index}].amount`, message: amountError })
      return
    }
    const sen = rmToSen(item.amount)
    totalPlannedSen += sen
    if (item.paid === true) totalPaidSen += sen

    // Custom/empty categories are bucketed under "other" for totals.
    const category = typeof item.category === 'string' && item.category.trim() !== ''
      ? item.category
      : 'other'
    const entry = categorySums.get(category) || { totalSen: 0, count: 0 }
    entry.totalSen += sen
    entry.count += 1
    categorySums.set(category, entry)
  })

  const stillNeededSen = totalPlannedSen - totalPaidSen
  const remainingSen = totalBudgetSen - totalPlannedSen
  const overspendingSen = remainingSen < 0 ? -remainingSen : 0

  const valid = errors.length === 0
  const summary = {
    totalBudgetSen,
    totalPlannedSen,
    totalPaidSen,
    stillNeededSen,
    remainingSen,
    overspendingSen,
    categoryTotals: [...categorySums.entries()]
      .map(([category, entry]) => ({ category, totalSen: entry.totalSen, count: entry.count }))
      .sort((a, b) => b.totalSen - a.totalSen),
    overBudget: overspendingSen > 0,
    valid,
    errors,
  }
  if (summary.overBudget) {
    summary.suggestions = buildSuggestions(budget, items, categorySums, overspendingSen)
  } else {
    summary.suggestions = []
  }
  return summary
}

/**
 * Practical suggestions for reducing optional expenses when over budget.
 * Suggestions only — expense entries are never modified automatically.
 */
function buildSuggestions(budget, items, categorySums, overspendingSen) {
  const suggestions = []
  const suggestionsByCategory = {
    contingency: 'Your contingency line is flexible by design — trim it first if you need to save.',
    merch: 'Merchandise is usually the most optional line — set a hard cap or buy after the show.',
    food: 'Consider eating before travelling to the venue — arena food is pricier.',
    transport: 'Carpooling or riding public transport (LRT/MRT) can cut this line significantly.',
    ticket: 'Your ticket is usually fixed — check for official resale only if plans change.',
    other: 'Review the "other" line and drop anything you can live without.',
  }

  const optionalOrder = ['contingency', 'merch', 'food', 'transport', 'other', 'ticket']
  const remainingToCover = overspendingSen
  let covered = 0
  for (const category of optionalOrder) {
    if (covered >= remainingToCover) break
    const entry = categorySums.get(category)
    if (!entry || entry.totalSen <= 0) continue
    covered += entry.totalSen
    suggestions.push(suggestionsByCategory[category])
  }

  suggestions.push(
    `You are over budget by ${formatRm(overspendingSen)} — the amounts above are only suggestions; Encorely never changes your expense entries.`
  )
  return suggestions
}

function invalidSummary(message) {
  return {
    totalBudgetSen: 0,
    totalPlannedSen: 0,
    totalPaidSen: 0,
    stillNeededSen: 0,
    remainingSen: 0,
    overspendingSen: 0,
    categoryTotals: [],
    overBudget: false,
    suggestions: [],
    valid: false,
    errors: [{ field: 'budget', message }],
  }
}

/**
 * Convenience: calculate the summary and return RM-number values (2 dp).
 * Sen fields keep their exact integer values; the rm fields are the display
 * equivalents.
 */
export function calculateBudget(budget) {
  const summary = calculateBudgetSummary(budget)
  return {
    ...summary,
    totalBudget: senToRm(summary.totalBudgetSen),
    totalPlanned: senToRm(summary.totalPlannedSen),
    totalPaid: senToRm(summary.totalPaidSen),
    stillNeeded: senToRm(summary.stillNeededSen),
    remaining: senToRm(summary.remainingSen),
    overspending: senToRm(summary.overspendingSen),
    categoryTotals: summary.categoryTotals.map((c) => ({ ...c, total: senToRm(c.totalSen) })),
  }
}
