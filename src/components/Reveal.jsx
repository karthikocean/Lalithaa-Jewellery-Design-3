import { useEffect, useRef } from 'react'

/**
 * Bidirectional scroll reveal: animates in when entering the viewport and
 * resets directionally (above/below) when leaving so scroll-return feels alive.
 * Variants: 'rise' | 'left' | 'right' | 'scale' | 'blur' | 'line'
 */
export default function Reveal({
  as: Tag = 'div',
  delay = 0,
  variant = 'rise',
  className = '',
  children,
  ...rest
}) {
  const ref = useRef(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return undefined
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          el.classList.add('is-in')
          el.removeAttribute('data-out')
        } else {
          el.classList.remove('is-in')
          el.dataset.out = e.boundingClientRect.top < 0 ? 'above' : 'below'
        }
      },
      { threshold: 0.01, rootMargin: '0px' },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [])
  return (
    <Tag
      ref={ref}
      className={`reveal reveal--${variant} ${className}`}
      data-out="below"
      style={{ '--d': `${delay}ms` }}
      {...rest}
    >
      {children}
    </Tag>
  )
}
