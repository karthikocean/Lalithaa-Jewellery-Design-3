import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import Reveal from './Reveal.jsx'
import Product360Viewer from './Product360Viewer.jsx'
import VirtualTryOn from './VirtualTryOn.jsx'
import { ABOUT, BRAND, CATEGORIES, CONTACT, PRODUCTS } from '../content.js'

function RichText({ text }) {
  const parts = text.split(/(\*[^*]+\*)/g).filter(Boolean)
  return (
    <>
      {parts.map((p, i) =>
        p.startsWith('*') ? <em key={i}>{p.slice(1, -1)}</em> : <span key={i}>{p}</span>,
      )}
    </>
  )
}

function VisualStory({ story, reverse = false }) {
  return (
    <div className={`story${reverse ? ' story--reverse' : ''}`}>
      <Reveal
        className={`story__media${story.portrait ? ' story__media--portrait' : ''}`}
        variant={reverse ? 'right' : 'scale'}
        delay={80}
      >
        <img
          src={`${import.meta.env.BASE_URL}${encodeURI(story.img)}`}
          alt={story.alt}
        />
      </Reveal>

      <div className="story__copy">
        <Reveal className="eyebrow eyebrow--static" variant="line">
          <span className="eyebrow__line" />
          <span className="eyebrow__text">{story.eyebrow}</span>
        </Reveal>
        <Reveal as="h3" className="story__title" variant="blur" delay={90}>
          <RichText text={story.title.join(' ')} />
        </Reveal>
        <Reveal as="p" className="band__lead" variant={reverse ? 'left' : 'right'} delay={150}>
          {story.lead}
        </Reveal>
        <Reveal as="p" className="band__body" variant="rise" delay={210}>
          {story.body}
        </Reveal>
        <Reveal as="ul" className="story__notes" variant="rise" delay={260}>
          {story.notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </Reveal>
      </div>
    </div>
  )
}

export function AboutBand() {
  return (
    <section id={ABOUT.id} className="band band--about" aria-labelledby="about-h">
      <div className="band__inner">
        <div className="heritage__grid">
          <div className="heritage__copy">
            <Reveal className="eyebrow eyebrow--static" variant="line">
              <span className="eyebrow__line" />
              <span className="eyebrow__text">{ABOUT.eyebrow}</span>
            </Reveal>
            <Reveal as="h2" id="about-h" className="band__title" variant="blur" delay={90}>
              <RichText text={ABOUT.title.join(' ')} />
            </Reveal>
            <Reveal as="p" className="band__lead" variant="left" delay={160}>
              {ABOUT.lead}
            </Reveal>
            <Reveal as="p" className="band__body" variant="rise" delay={220}>
              {ABOUT.body}
            </Reveal>
          </div>

          <div className="heritage__stats">
            {ABOUT.stats.map((st, i) => (
              <Reveal className="stat-card" key={st.label} variant="scale" delay={i * 90}>
                <span className="stat-card__value">{st.value}</span>
                <span className="stat-card__label">{st.label}</span>
                <p className="stat-card__note">{st.note}</p>
              </Reveal>
            ))}
          </div>
        </div>

        <VisualStory story={ABOUT.originStory} />
      </div>
    </section>
  )
}

export function CategoryBand() {
  return (
    <section id={CATEGORIES.id} className="band band--category" aria-labelledby="category-h">
      <div className="band__inner">
        <div className="band__header">
          <div>
            <Reveal className="eyebrow eyebrow--static" variant="line">
              <span className="eyebrow__line" />
              <span className="eyebrow__text">{CATEGORIES.eyebrow}</span>
            </Reveal>
            <Reveal as="h2" id="category-h" className="band__title" variant="left" delay={100}>
              <RichText text={CATEGORIES.title.join(' ')} />
            </Reveal>
          </div>
          <Reveal as="p" className="band__intro" variant="right" delay={160}>
            {CATEGORIES.intro}
          </Reveal>
        </div>

        <div className="standards-grid">
          {CATEGORIES.items.map((item, i) => (
            <Reveal className="standard-card" key={item.no} variant={i % 2 === 0 ? 'rise' : 'blur'} delay={i * 95}>
              <div className="standard-card__head">
                <span className="standard-card__code">{item.no}</span>
                <span className="standard-card__spec">{item.subtitle}</span>
              </div>
              <h3>
                <a href={item.href}>{item.name}</a>
              </h3>
              <p>{item.text}</p>
            </Reveal>
          ))}
        </div>

        <VisualStory story={CATEGORIES.craftStory} reverse />
      </div>
    </section>
  )
}

function ProductModal({ product, onClose }) {
  const [zoom, setZoom] = useState(1)
  const [viewMode, setViewMode] = useState('photo')
  const [tryOnOpen, setTryOnOpen] = useState(false)

  useEffect(() => {
    setZoom(1)
    setViewMode('photo')
    setTryOnOpen(false)
  }, [product])

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape' && !tryOnOpen) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, tryOnOpen])

  if (!product) return null

  const inquiryText =
    `Hello ${BRAND.name} ${BRAND.tagline}, I would like to inquire about:\n` +
    `${product.name} (${product.code}) — ${product.diamond}, ${product.clarity}`
  const inquiryHref = `https://wa.me/${CONTACT.whatsapp}?text=${encodeURIComponent(inquiryText)}`

  return (
    <>
      {createPortal(
        <div className="pmodal" role="dialog" aria-modal="true" aria-labelledby="pmodal-title" onClick={onClose}>
          <div className="pmodal__box" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="pmodal__close" onClick={onClose} aria-label="Close product details">
          ×
        </button>

        <div className="pmodal__media">
          {product.glb && (
            <div className="pmodal__viewbar" role="tablist" aria-label="Product view mode">
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'photo'}
                className={viewMode === 'photo' ? 'is-active' : ''}
                onClick={() => setViewMode('photo')}
              >
                Photo
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === '360'}
                className={viewMode === '360' ? 'is-active' : ''}
                onClick={() => setViewMode('360')}
              >
                360°
              </button>
              <button
                type="button"
                onClick={() => setTryOnOpen(true)}
              >
                Virtual Try-On
              </button>
            </div>
          )}
          <div className="pmodal__zoombar">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(1, Number((z - 0.5).toFixed(1))))}
              aria-label="Zoom out"
            >
              −
            </button>
            <span>{zoom.toFixed(1)}x</span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(2.5, Number((z + 0.5).toFixed(1))))}
              aria-label="Zoom in"
            >
              +
            </button>
          </div>
          <div className="pmodal__imgwrap">
            {viewMode === '360' && product.glb ? (
              <Product360Viewer glbPath={product.glb} zoom={zoom} />
            ) : (
              <img
                src={`${import.meta.env.BASE_URL}${product.img}`}
                alt={`${product.name} — ${product.type}`}
                style={{ transform: `scale(${zoom})` }}
              />
            )}
          </div>
        </div>

        <div className="pmodal__info">
          <div className="pmodal__header">
            <h2 id="pmodal-title" className="pmodal__title">
              {product.name}
            </h2>
            <div className="pmodal__actions">
              <a href={inquiryHref} target="_blank" rel="noopener noreferrer" className="btn btn--solid">
                <span>Inquiry Now</span>
              </a>
              {product.glb && (
                <button type="button" className="btn" onClick={() => setTryOnOpen(true)}>
                  <span>Virtual Try-On</span>
                </button>
              )}
            </div>
          </div>

          <div className="pmodal__cols">
            <div className="pmodal__col">
              <h3>Metal Information</h3>
              <dl>
                {Object.entries(product.metalInfo).map(([k, v]) => (
                  <div key={k}>
                    <dt>{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
            </div>

            <div className="pmodal__col">
              <h3>Basic Information</h3>
              <dl>
                {Object.entries(product.basicInfo).map(([k, v]) => (
                  <div key={k}>
                    <dt>{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
            </div>
          </div>
        </div>,
        document.body,
      )}
      {tryOnOpen && product.glb && (
        <VirtualTryOn
          initialProduct={product}
          onClose={() => setTryOnOpen(false)}
        />
      )}
    </>
  )
}

export function ProductsBand() {
  const [selected, setSelected] = useState(null)

  return (
    <section id={PRODUCTS.id} className="band band--products" aria-labelledby="products-h">
      <div className="band__inner">
        <div className="band__header">
          <div>
            <Reveal className="eyebrow eyebrow--static" variant="line">
              <span className="eyebrow__line" />
              <span className="eyebrow__text">{PRODUCTS.eyebrow}</span>
            </Reveal>
            <Reveal as="h2" id="products-h" className="band__title" variant="scale" delay={100}>
              <RichText text={PRODUCTS.title.join(' ')} />
            </Reveal>
          </div>
          <Reveal as="p" className="band__intro" variant="right" delay={160}>
            {PRODUCTS.intro}
          </Reveal>
        </div>

        <div className="products-grid">
          {PRODUCTS.items.map((p, i) => (
            <Reveal
              as="article"
              className="product-item"
              key={p.slug}
              variant={i % 2 === 0 ? 'rise' : 'blur'}
              delay={(i % 4) * 80}
            >
              <button
                type="button"
                className="product-item__media"
                onClick={() => setSelected(p)}
                aria-label={`View details for ${p.name}`}
              >
                {p.glb && <span className="product-item__badge360">360°</span>}
                <img src={`${import.meta.env.BASE_URL}${p.img}`} alt={`${p.name} — ${p.type}`} loading="lazy" />
              </button>
              <div className="product-item__body">
                <div className="product-item__top">
                  <span className="product-item__type">{p.type}</span>
                  <span className="product-item__clarity">{p.clarity}</span>
                </div>
                <h3 className="product-item__name">
                  <button type="button" onClick={() => setSelected(p)}>
                    {p.name}
                  </button>
                </h3>
                <p className="product-item__desc">{p.desc}</p>
                <div className="product-item__specs">
                  <span>{p.diamond}</span>
                  <span>{p.net}</span>
                  <span>{p.code}</span>
                </div>
              </div>
            </Reveal>
          ))}
        </div>

        <VisualStory story={PRODUCTS.suiteStory} />
      </div>

      <ProductModal product={selected} onClose={() => setSelected(null)} />
    </section>
  )
}
