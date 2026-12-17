import { useEffect, useState } from 'react'
import { BRAND } from '../content.js'

export default function Loader({ progress, done, onFinish }) {
  const [leaving, setLeaving] = useState(false)
  const [minTime, setMinTime] = useState(false)

  useEffect(() => {
    const t = setTimeout(() => setMinTime(true), 1700)
    return () => clearTimeout(t)
  }, [])

  useEffect(() => {
    if (done && minTime) setLeaving(true)
  }, [done, minTime])

  useEffect(() => {
    if (!leaving) return undefined
    const t = setTimeout(onFinish, 1100)
    return () => clearTimeout(t)
  }, [leaving, onFinish])

  return (
    <div className={`loader${leaving ? ' is-leaving' : ''}`} role="status" aria-live="polite">
      <img
        src={`${import.meta.env.BASE_URL}lalithaa-logo.svg`}
        alt={`${BRAND.name} Jewellery`}
        className="loader__logo"
      />
      <div className="loader__tag">{BRAND.tagline}</div>
      <div className="loader__line">
        <span style={{ transform: `scaleX(${progress})` }} />
      </div>
      <div className="loader__pct">{String(Math.round(progress * 100)).padStart(3, '0')}</div>
    </div>
  )
}
