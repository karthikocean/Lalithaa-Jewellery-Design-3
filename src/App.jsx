import { useCallback, useRef, useState } from 'react'
import { useVideoSource } from './hooks/useVideoSource.js'
import Experience from './components/Experience.jsx'
import Loader from './components/Loader.jsx'
import Nav from './components/Nav.jsx'
import Closing from './components/Closing.jsx'

// Phones get the lighter 720p all-keyframe files.
const isPhone = () => window.matchMedia('(max-width: 768px)').matches
const pick = (name) => `${import.meta.env.BASE_URL}videos/${name}${isPhone() ? '-720' : ''}.mp4`

const FILES = ['necklace', 'woman-jewellery', 'heritage']

export default function App() {
  const lenisRef = useRef(null)
  const [ready, setReady] = useState(false)
  const [heroProgress, setHeroProgress] = useState(0)
  const [heroDone, setHeroDone] = useState(false)
  const [urls] = useState(() => FILES.map(pick))

  // Home 3D rings block the loader; section 2-4 videos stream into memory afterwards, one by one.
  const v1 = useVideoSource(urls[0], heroDone)
  const v2 = useVideoSource(urls[1], v1.done)
  const v3 = useVideoSource(urls[2], v2.done)
  const sources = [null, v1.url, v2.url, v3.url]

  const finish = useCallback(() => setReady(true), [])
  const handleHeroProgress = useCallback((p) => setHeroProgress(p), [])
  const handleHeroReady = useCallback(() => setHeroDone(true), [])

  return (
    <>
      {!ready && <Loader progress={heroProgress} done={heroDone} onFinish={finish} />}
      <Nav visible={ready} />
      <Experience
        sources={sources}
        ready={ready}
        lenisRef={lenisRef}
        onHeroProgress={handleHeroProgress}
        onHeroReady={handleHeroReady}
      />
      <main className="page">
        {/* the scroll-scrubbed film occupies the first part of the page (see Experience) */}
        <div className="page__film-offset" aria-hidden="true" />
        <Closing />
      </main>
    </>
  )
}
