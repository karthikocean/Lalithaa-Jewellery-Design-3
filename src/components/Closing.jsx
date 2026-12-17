import { useState } from 'react'
import Reveal from './Reveal.jsx'
import SplitText from './SplitText.jsx'
import { BRAND, CONTACT, FAQS, PROMOTION, VISIT } from '../content.js'

function Statement({ text }) {
  // *word* => gold italic
  const parts = text.split(/(\*[^*]+\*)/g).filter(Boolean)
  return (
    <>
      {parts.map((p, i) =>
        p.startsWith('*') ? (
          <em key={i}>{p.slice(1, -1)}</em>
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
    </>
  )
}

export default function Closing() {
  const [form, setForm] = useState({ name: '', phone: '', interest: VISIT.interests[0], note: '' })
  const [openFaq, setOpenFaq] = useState(0)
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  const submit = (e) => {
    e.preventDefault()
    const msg =
      `Hello ${BRAND.name} ${BRAND.tagline}, I would like to book a private viewing.\n\n` +
      `Name: ${form.name}\nPhone: ${form.phone}\nInterested in: ${form.interest}` +
      (form.note ? `\nNote: ${form.note}` : '')
    window.open(`https://wa.me/${CONTACT.whatsapp}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener')
  }

  return (
    <div className="closing">
      <section id={PROMOTION.id} className="promise" aria-labelledby="promise-h">
        <Reveal className="eyebrow eyebrow--static" variant="line">
          <span className="eyebrow__line" />
          <span className="eyebrow__text">{PROMOTION.eyebrow}</span>
        </Reveal>
        <Reveal as="h2" id="promise-h" className="promise__statement" variant="blur" delay={120}>
          <Statement text={PROMOTION.statement} />
        </Reveal>
        <div className="pillars">
          {PROMOTION.pillars.map((p, i) => (
            <Reveal className="pillar" key={p.no} variant="rise" delay={i * 130}>
              <span className="pillar__no">{p.no}</span>
              <h3>{p.title}</h3>
              <p>{p.text}</p>
            </Reveal>
          ))}
        </div>
      </section>

      <section className="faq" aria-labelledby="faq-h">
        <div className="faq__head">
          <Reveal className="eyebrow eyebrow--static" variant="line">
            <span className="eyebrow__line" />
            <span className="eyebrow__text">Client Guide</span>
          </Reveal>
          <Reveal as="h2" id="faq-h" className="faq__title" variant="left" delay={100}>
            Questions, <em>answered.</em>
          </Reveal>
        </div>
        <div className="faq__list">
          {FAQS.map((item, idx) => {
            const isOpen = openFaq === idx
            return (
              <Reveal className={`faq__item${isOpen ? ' is-open' : ''}`} key={item.q} variant="right" delay={idx * 70}>
                <button
                  type="button"
                  className="faq__q"
                  aria-expanded={isOpen}
                  onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                  data-cursor
                >
                  <span>{item.q}</span>
                  <span className="faq__icon" aria-hidden="true">{isOpen ? '−' : '+'}</span>
                </button>
                <div className="faq__a" hidden={!isOpen}>
                  <p>{item.a}</p>
                </div>
              </Reveal>
            )
          })}
        </div>
      </section>

      <section className="visit" id="visit" aria-labelledby="visit-h">
        <div className="visit__copy">
          <Reveal className="eyebrow eyebrow--static" variant="line">
            <span className="eyebrow__line" />
            <span className="eyebrow__text">{VISIT.eyebrow}</span>
          </Reveal>
          <Reveal as="h2" id="visit-h" className="visit__title" variant="scale" delay={100}>
            <Statement text={VISIT.title.join(' ')} />
          </Reveal>
          <Reveal as="p" className="visit__text" variant="left" delay={180}>
            {VISIT.text}
          </Reveal>
          <Reveal as="dl" className="visit__details" variant="rise" delay={260}>
            <div>
              <dt>Showroom</dt>
              <dd>{CONTACT.address}</dd>
            </div>
            <div>
              <dt>Hours</dt>
              <dd>{CONTACT.hours}</dd>
            </div>
            <div>
              <dt>Call</dt>
              <dd>
                <a href={`tel:${CONTACT.phone.replace(/\s/g, '')}`} data-cursor>{CONTACT.phone}</a>
              </dd>
            </div>
            <div>
              <dt>Write</dt>
              <dd>
                <a href={`mailto:${CONTACT.email}`} data-cursor>{CONTACT.email}</a>
              </dd>
            </div>
          </Reveal>
        </div>

        <Reveal as="form" className="visit__form" variant="right" delay={180} onSubmit={submit}>
          <label>
            <span>Your name</span>
            <input required value={form.name} onChange={set('name')} autoComplete="name" />
          </label>
          <label>
            <span>Phone / WhatsApp</span>
            <input required value={form.phone} onChange={set('phone')} inputMode="tel" autoComplete="tel" />
          </label>
          <label>
            <span>I am looking for</span>
            <select value={form.interest} onChange={set('interest')}>
              {VISIT.interests.map((o) => (
                <option key={o}>{o}</option>
              ))}
            </select>
          </label>
          <label>
            <span>Anything we should know (optional)</span>
            <textarea rows="3" value={form.note} onChange={set('note')} />
          </label>
          <button className="btn btn--solid" type="submit" data-cursor>
            <span>Request a private viewing</span>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M4 12h15m-6-6 6 6-6 6" />
            </svg>
          </button>
          <p className="visit__fine">Opens WhatsApp with your request pre-filled.</p>
        </Reveal>
      </section>

      <footer className="footer">
        <div className="footer__logo-wrap">
          <img
            src={`${import.meta.env.BASE_URL}lalithaa-logo.svg`}
            alt={`${BRAND.name} Jewellery`}
            className="footer__logo"
          />
        </div>
        <div className="footer__row">
          <span>
            © {new Date().getFullYear()} {BRAND.name} {BRAND.tagline}. All rights reserved.
          </span>
          <nav aria-label="Footer">
            <a href="#solitaire" data-cursor>Banner</a>
            <a href="#about" data-cursor>About</a>
            <a href="#category" data-cursor>Category</a>
            <a href="#products" data-cursor>Products</a>
            <a href="#promotion" data-cursor>Promotion</a>
            <a href="#visit" data-cursor>Visit</a>
          </nav>
        </div>
      </footer>
    </div>
  )
}
