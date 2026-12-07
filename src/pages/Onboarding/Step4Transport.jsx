import { SelectionCard, NumberField, Field, Banner } from '../../components/FormControls.jsx'
import { Car, TrainFront, Bus, Bike, Footprints, CircleHelp, MapPin } from 'lucide-react'
import { TRANSPORT_METHODS } from '../../logic/validation.js'

const TRANSPORT_OPTIONS = [
  { value: 'drive', icon: Car, title: 'Driving', description: 'Own car, car-share or drive there yourself.' },
  { value: 'lrt', icon: TrainFront, title: 'LRT', description: 'Light rail transit.' },
  { value: 'mrt', icon: TrainFront, title: 'MRT', description: 'Mass rapid transit.' },
  { value: 'bus', icon: Bus, title: 'Bus', description: 'Public or express bus.' },
  { value: 'grab', icon: Car, title: 'E-hailing', description: 'Grab, inDrive and similar services.' },
  { value: 'walk', icon: Footprints, title: 'Walking', description: 'Staying nearby? Walk to the venue.' },
  { value: 'other', icon: CircleHelp, title: 'Something else', description: 'Ferry, Komuter, motorbike…' },
]

export function validateStep4(draft) {
  const { transport } = draft
  const errors = {}
  if (!TRANSPORT_METHODS.includes(transport.method)) {
    errors.method = 'Choose a transport method.'
  }
  const travel = transport.travelMinutes
  if (travel === '' || travel === null || travel === undefined) {
    errors.travelMinutes = 'Enter your estimated travel duration.'
  } else if (typeof travel !== 'number' || Number.isNaN(travel)) {
    errors.travelMinutes = 'Travel duration must be a number.'
  } else if (!Number.isInteger(travel)) {
    errors.travelMinutes = 'Use whole minutes.'
  } else if (travel <= 0) {
    errors.travelMinutes = 'Travel duration must be at least 1 minute.'
  }
  const buffer = transport.bufferMinutes
  if (buffer === '' || buffer === null || buffer === undefined) {
    errors.bufferMinutes = 'Enter a travel buffer (0 is fine).'
  } else if (typeof buffer !== 'number' || Number.isNaN(buffer)) {
    errors.bufferMinutes = 'Travel buffer must be a number.'
  } else if (!Number.isInteger(buffer)) {
    errors.bufferMinutes = 'Use whole minutes.'
  } else if (buffer < 0) {
    errors.bufferMinutes = 'Travel buffer cannot be negative.'
  }
  return { valid: Object.keys(errors).length === 0, errors }
}

export default function Step4Transport({ draft, setDraft, showErrors }) {
  const { valid, errors } = validateStep4(draft)
  const errorFor = (key) => (showErrors && !valid ? errors[key] : null)
  const setTransport = (patch) => setDraft({ ...draft, transport: { ...draft.transport, ...patch } })

  return (
    <div className="wizard-body">
      <p className="text-secondary wizard-intro">
        How are you getting to the venue? Use your own estimates — no addresses or live traffic
        needed.
      </p>
      <Field label="Transport method" error={errorFor('method')}>
        <div className="selection-grid">
          {TRANSPORT_OPTIONS.map(({ value, icon, title, description }) => (
            <SelectionCard
              key={value}
              name="Transport method"
              icon={icon}
              title={title}
              description={description}
              selected={draft.transport.method === value}
              onSelect={() => setTransport({ method: value })}
            />
          ))}
        </div>
      </Field>

      <div className="field-grid two">
        <NumberField
          label="Estimated travel duration"
          value={draft.transport.travelMinutes}
          onChange={(v) => setTransport({ travelMinutes: v })}
          min={1}
          step={5}
          suffix="min"
          error={errorFor('travelMinutes')}
          helper="Your best guess of door-to-venue time."
        />
        <NumberField
          label="Extra travel buffer"
          value={draft.transport.bufferMinutes}
          onChange={(v) => setTransport({ bufferMinutes: v })}
          min={0}
          step={5}
          suffix="min"
          error={errorFor('bufferMinutes')}
          helper="Slack for traffic or waiting — 15 min is a good start."
        />
      </div>

      <Banner tone="info" icon={MapPin}>
        <p>
          Encorely never asks for your address and has no live traffic or GPS access — it plans from
          your own estimates, so keep them realistic.
        </p>
      </Banner>
    </div>
  )
}
