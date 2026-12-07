/**
 * sampleData.js — Encorely fictional sample concert plan (pure logic, zero React imports).
 *
 * "Aurora Nights World Tour" is a completely FICTIONAL artist, tour, venue and
 * date. No real concert claims, real venue policies, or real personal
 * information are used. meta.isSample is true so every UI surface can label
 * it "Sample concert — fictional data for demo".
 *
 * The plan demonstrates:
 *   - a feasible initial timeline (backward scheduling lands before start),
 *   - a recoverable delay scenario (25-minute delay absorbed by shortening
 *     and skipping optional near-venue activities),
 *   - an infeasible delay scenario (120-minute delay breaches the settled
 *     target even after all allowed adjustments),
 *   - paid and unpaid expenses,
 *   - personalized checklist generation (outdoor + standing + LRT + merch).
 */

/**
 * @returns {object} a fresh deep copy of the sample plan (never share a
 *   mutable module-level object across callers).
 */
export function createSamplePlan() {
  return {
    version: 1,
    settings: {
      timezone: 'Asia/Kuala_Lumpur',
    },
    concert: {
      artist: 'Stellarine',
      concertName: 'Aurora Nights World Tour',
      date: '2026-12-18',
      venue: 'Citra Dome',
      city: 'Kuala Lumpur (fictional)',
      indoor: false,
      ticketType: 'standing',
      gateOpenTime: '18:30',
      startTime: '20:30',
    },
    timelinePrefs: {
      arrivalTarget: 'relaxed',
      customSettledMinutesBeforeStart: 15,
      earlyQueue: 'yes',
      entryQueueMinutes: 30,
      settleMinutes: 15,
    },
    transport: {
      method: 'lrt',
      travelMinutes: 45,
      bufferMinutes: 15,
    },
    activities: [
      {
        id: 'act_outfit',
        name: 'Final outfit prep',
        category: 'prep',
        location: 'home',
        durationMinutes: 30,
        minDurationMinutes: 15,
        priority: 'optional',
        canShorten: true,
        canSkip: false,
        preferred: false,
      },
      {
        id: 'act_charge',
        name: 'Charge powerbank and phone',
        category: 'charging',
        location: 'home',
        durationMinutes: 20,
        minDurationMinutes: 10,
        priority: 'optional',
        canShorten: true,
        canSkip: true,
        preferred: false,
      },
      {
        id: 'act_meal',
        name: 'Meal near venue with friends',
        category: 'meal',
        location: 'nearVenue',
        durationMinutes: 45,
        minDurationMinutes: 20,
        priority: 'optional',
        canShorten: true,
        canSkip: true,
        preferred: true,
      },
      {
        id: 'act_merch',
        name: 'Merch queue',
        category: 'merch',
        location: 'nearVenue',
        durationMinutes: 30,
        minDurationMinutes: 15,
        priority: 'optional',
        canShorten: true,
        canSkip: true,
        preferred: false,
      },
      {
        id: 'act_prayer',
        name: 'Prayer stop',
        category: 'prayer',
        location: 'nearVenue',
        durationMinutes: 15,
        minDurationMinutes: 10,
        priority: 'essential',
        canShorten: false,
        canSkip: false,
        preferred: false,
      },
      {
        id: 'act_meetup',
        name: 'Meet fan-club friends at the merch zone',
        category: 'meetup',
        location: 'insideVenue',
        durationMinutes: 15,
        minDurationMinutes: 10,
        canShorten: true,
        canSkip: false,
        priority: 'optional',
        preferred: false,
      },
    ],
    budget: {
      totalBudget: 500,
      items: [
        { id: 'exp_ticket', category: 'ticket', label: 'Standing zone ticket', amount: 350, paid: true },
        { id: 'exp_lrt', category: 'transport', label: 'LRT return fare', amount: 10, paid: false },
        { id: 'exp_meal', category: 'food', label: 'Pre-show meal with friends', amount: 35, paid: false },
        { id: 'exp_merch', category: 'merch', label: 'Tour lightstick', amount: 120, paid: false },
        { id: 'exp_extra', category: 'contingency', label: 'Buffer for drinks and extras', amount: 25, paid: false },
      ],
    },
    checklist: [],
    late: {
      delayMinutes: null,
      baselineDeparture: null,
      revision: 0,
      confirmedAt: null,
    },
    meta: {
      createdAt: '2026-12-01T10:00:00.000Z',
      updatedAt: '2026-12-01T10:00:00.000Z',
      isSample: true,
    },
  }
}
