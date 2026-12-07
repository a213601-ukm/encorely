/**
 * StepProgress — seven-segment wizard progress indicator (DESIGN_GUIDE §5.4).
 */
export default function StepProgress({ step, total = 7, labels }) {
  return (
    <div className="step-progress" aria-hidden="true">
      {Array.from({ length: total }, (_, index) => {
        const state = index < step - 1 ? 'done' : index === step - 1 ? 'current' : 'upcoming'
        return <span key={index} className={`step-segment ${state}`} />
      })}
      <p className="text-meta step-label">
        Step {step} of {total}
        {labels && labels[step - 1] ? ` · ${labels[step - 1]}` : ''}
      </p>
    </div>
  )
}
