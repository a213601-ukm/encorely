import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Sparkles, AlertTriangle } from 'lucide-react'
import StepProgress from '../../components/StepProgress.jsx'
import { Banner } from '../../components/FormControls.jsx'
import { usePlan } from '../../context/PlanContext.jsx'
import { validateDraft } from '../../logic/planState.js'
import Step1Concert, { validateStep1 } from './Step1Concert.jsx'
import Step2Timings, { validateStep2 } from './Step2Timings.jsx'
import Step3Preferences, { validateStep3 } from './Step3Preferences.jsx'
import Step4Transport, { validateStep4 } from './Step4Transport.jsx'
import Step5Activities, { validateStep5 } from './Step5Activities.jsx'
import Step6Budget, { validateStep6 } from './Step6Budget.jsx'
import Step7Review from './Step7Review.jsx'

const STEP_DEFS = [
  {
    title: 'Concert details',
    description: 'Who, what, when and where.',
    component: Step1Concert,
    validate: validateStep1,
  },
  {
    title: 'Event timings',
    description: 'Gates, showtime, venue and ticket type.',
    component: Step2Timings,
    validate: validateStep2,
  },
  {
    title: 'Timeline preferences',
    description: 'When do you want to be settled inside?',
    component: Step3Preferences,
    validate: validateStep3,
  },
  {
    title: 'Transportation',
    description: 'How are you getting there?',
    component: Step4Transport,
    validate: validateStep4,
  },
  {
    title: 'Concert activities',
    description: 'What else is part of your night?',
    component: Step5Activities,
    validate: validateStep5,
  },
  {
    title: 'Concert budget',
    description: 'Plan your spending in RM.',
    component: Step6Budget,
    validate: validateStep6,
  },
  {
    title: 'Review and generate',
    description: 'One last look, then Encorely builds your plan.',
    component: Step7Review,
    validate: () => ({ valid: true }),
  },
]

const STEP_LABELS = STEP_DEFS.map((d) => d.title)

/** Fresh wizard draft: valid defaults everywhere (spec §5). */
function createDefaultDraft() {
  return {
    concert: {
      artist: '',
      concertName: '',
      date: '',
      venue: '',
      city: '',
      indoor: true,
      ticketType: 'seated',
      gateOpenTime: '',
      startTime: '',
    },
    overnightConfirmed: false,
    timelinePrefs: {
      arrivalTarget: 'relaxed',
      customSettledMinutesBeforeStart: 15,
      earlyQueue: 'ask',
      entryQueueMinutes: 30,
      settleMinutes: 15,
    },
    transport: {
      method: 'grab',
      travelMinutes: 45,
      bufferMinutes: 15,
    },
    activities: [],
    budget: {
      totalBudget: 0,
      items: [],
    },
  }
}

export default function Onboarding() {
  const navigate = useNavigate()
  const { draft, isEditing, updateDraft, saveFromDraft, startDraft, cancelDraft } = usePlan()
  const [step, setStep] = useState(1)
  const [showErrors, setShowErrors] = useState(false)
  const [submitError, setSubmitError] = useState(null)

  // Initialize the draft on mount: fresh defaults for a new plan, or the
  // pre-filled draft created by the dashboard's Edit Plan action.
  useEffect(() => {
    if (draft === null) {
      startDraft(createDefaultDraft())
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const workingDraft = draft ?? createDefaultDraft()
  const { valid: stepValid } = useMemo(
    () => STEP_DEFS[step - 1].validate(workingDraft),
    [step, workingDraft],
  )

  const goToStep = (target) => {
    setStep(Math.min(7, Math.max(1, target)))
    setShowErrors(false)
    window.scrollTo({ top: 0 })
  }

  const next = () => {
    if (!stepValid) {
      setShowErrors(true)
      return
    }
    if (step === 7) return
    goToStep(step + 1)
  }

  const back = () => {
    if (step === 1) {
      // Leaving the wizard entirely — the saved plan is untouched (drafts are
      // never persisted).
      if (isEditing) {
        cancelDraft()
        navigate('/dashboard')
      } else {
        navigate('/')
      }
      return
    }
    goToStep(step - 1)
  }

  const generate = () => {
    setSubmitError(null)
    const { valid, errors } = validateDraft(workingDraft)
    if (!valid) {
      setSubmitError(
        `Some inputs still need attention: ${errors[0]?.message ?? 'please review your answers.'} Use Back to fix them.`,
      )
      return
    }
    // saveFromDraft re-validates before persisting, so an invalid draft can
    // never overwrite a saved plan.
    const saved = saveFromDraft()
    if (!saved) {
      setSubmitError('Your plan could not be saved (storage may be unavailable). Please try again.')
      return
    }
    navigate('/dashboard')
  }

  const StepComponent = STEP_DEFS[step - 1].component

  return (
    <section className="wizard" aria-labelledby="wizard-title">
      <StepProgress step={step} labels={STEP_LABELS} />
      <header className="wizard-header">
        <h1 id="wizard-title" className="text-h1">
          {STEP_DEFS[step - 1].title}
        </h1>
        <p className="text-secondary wizard-description">{STEP_DEFS[step - 1].description}</p>
      </header>

      {isEditing ? (
        <Banner tone="info" icon={Sparkles} title="Editing your saved plan">
          <p>Your changes are only saved when you finish the wizard and generate the plan again.</p>
        </Banner>
      ) : null}

      {submitError ? (
        <Banner tone="danger" icon={AlertTriangle} title="Can't generate yet">
          <p>{submitError}</p>
        </Banner>
      ) : null}

      <div className="wizard-content">
        <StepComponent draft={workingDraft} setDraft={updateDraft} showErrors={showErrors} goToStep={goToStep} isEditing={isEditing} />
      </div>

      <footer className="wizard-nav">
        <button type="button" className="btn btn-secondary" onClick={back}>
          <ArrowLeft size={18} aria-hidden="true" />
          {step === 1 ? (isEditing ? 'Cancel' : 'Home') : 'Back'}
        </button>
        {step < 7 ? (
          <button
            type="button"
            className="btn btn-primary"
            onClick={next}
            disabled={showErrors && !stepValid}
          >
            Continue <ArrowRight size={18} aria-hidden="true" />
          </button>
        ) : (
          <button type="button" className="btn btn-primary" onClick={generate}>
            <Sparkles size={18} aria-hidden="true" /> Generate My Plan
          </button>
        )}
      </footer>
    </section>
  )
}
