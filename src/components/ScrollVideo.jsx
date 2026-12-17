import { forwardRef } from 'react'

/**
 * One <video> element. It is never "played" — Experience.jsx sets
 * currentTime from the scroll position on every animation frame.
 * Decorative, so hidden from assistive tech.
 */
const ScrollVideo = forwardRef(function ScrollVideo({ url }, ref) {
  return (
    <video
      ref={ref}
      src={url || undefined}
      muted
      playsInline
      preload="auto"
      disablePictureInPicture
      disableRemotePlayback
      tabIndex={-1}
      aria-hidden="true"
      className="scrollvideo"
    />
  )
})

export default ScrollVideo
