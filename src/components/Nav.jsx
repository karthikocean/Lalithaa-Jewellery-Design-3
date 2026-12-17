import { BRAND } from '../content.js'

export default function Nav({ visible }) {
  return (
    <header className={`nav${visible ? ' is-visible' : ''}`}>
      <a href="#solitaire" className="nav__brand" data-cursor aria-label={`${BRAND.name} ${BRAND.tagline}`}>
        <img
          src={`${import.meta.env.BASE_URL}lalithaa-logo.svg`}
          alt={`${BRAND.name} Jewellery`}
          className="nav__logo"
        />
      </a>
      <nav className="nav__links" aria-label="Primary">
        <a href="#solitaire">Home</a>
        <a href="#about">About</a>
        <a href="#category">Category</a>
        <a href="#products">Products</a>
        <a href="#promotion">Promotion</a>
      </nav>
    </header>
  )
}
