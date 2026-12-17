import { useEffect, useState } from 'react'

/**
 * Downloads the whole video into memory and returns a Blob URL, so that
 * scrubbing never has to wait for the network.
 *  - progress (0..1) comes from Content-Length
 *  - if fetch fails (file://, CORS, …) we fall back to the normal URL
 *  - the Blob URL is revoked on unmount to free memory
 */
export function useVideoSource(src, enabled = true) {
  const [state, setState] = useState({ url: null, progress: 0, done: false })

  useEffect(() => {
    if (!enabled || !src) return undefined
    let cancelled = false
    let objectUrl = null
    const ctrl = new AbortController()

    ;(async () => {
      try {
        const res = await fetch(src, { signal: ctrl.signal })
        if (!res.ok || !res.body) throw new Error('bad response')
        const total = Number(res.headers.get('content-length')) || 0
        const reader = res.body.getReader()
        const chunks = []
        let got = 0
        let lastReported = 0
        for (;;) {
          const { done, value } = await reader.read()
          if (done) break
          chunks.push(value)
          got += value.length
          const p = total ? got / total : Math.min(0.95, got / 2.2e7)
          if (!cancelled && p - lastReported > 0.01) {
            lastReported = p
            setState((s) => ({ ...s, progress: p }))
          }
        }
        objectUrl = URL.createObjectURL(new Blob(chunks, { type: 'video/mp4' }))
        if (!cancelled) setState({ url: objectUrl, progress: 1, done: true })
      } catch (err) {
        if (!cancelled && err?.name !== 'AbortError') {
          setState({ url: src, progress: 1, done: true })
        }
      }
    })()

    return () => {
      cancelled = true
      ctrl.abort()
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [src, enabled])

  return state
}
