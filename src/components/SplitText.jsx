import { Fragment } from 'react'

/**
 * Splits text into masked words (and optionally characters) so CSS can
 * animate them in/out with a stagger.  "*word*" => gold italic accent.
 */
export default function SplitText({ lines, chars = false, className = '' }) {
  let n = 0
  return (
    <span className={`split ${className}`}>
      {normalizeLines(lines).map((line, li) => (
        <span className="split__line" key={li}>
          {line.split(' ').map((raw, wi) => {
            const accent = raw.startsWith('*') && raw.endsWith('*')
            const word = accent ? raw.slice(1, -1) : raw
            // accent spans several words: "*a second skin.*" is handled by regex below
            return (
              <Fragment key={wi}>
                <span className={`w${accent ? ' accent' : ''}`}>
                  {chars ? (
                    word.split('').map((ch, ci) => (
                      <i className="c" style={{ '--i': n++ }} key={ci}>
                        {ch}
                      </i>
                    ))
                  ) : (
                    <i style={{ '--i': n++ }}>{word}</i>
                  )}
                </span>{' '}
              </Fragment>
            )
          })}
        </span>
      ))}
    </span>
  )
}

/** Turns ["of *light.*"] and ["a *second skin.*"] into per-word accent markers. */
export function normalizeLines(lines) {
  return lines.map((line) => {
    const out = []
    let inAccent = false
    line.split(' ').forEach((w) => {
      let word = w
      const starts = word.startsWith('*')
      const ends = word.endsWith('*')
      if (starts) { inAccent = true; word = word.slice(1) }
      if (ends) word = word.slice(0, -1)
      out.push(inAccent ? `*${word}*` : word)
      if (ends) inAccent = false
    })
    return out.join(' ')
  })
}
