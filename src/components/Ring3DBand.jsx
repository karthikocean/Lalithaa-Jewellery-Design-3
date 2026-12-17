import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import Reveal from './Reveal.jsx'
import { RING_3D } from '../content.js'

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v))
const lerp = (a, b, t) => a + (b - a) * t
const smoothstep = (t) => t * t * (3 - 2 * t)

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

/** Soft radial mist texture for volumetric smoke particles behind the ring. */
function createSmokeTexture() {
  const c = document.createElement('canvas')
  c.width = 128
  c.height = 128
  const ctx = c.getContext('2d')
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 64)
  g.addColorStop(0, 'rgba(255, 255, 255, 0.55)')
  g.addColorStop(0.45, 'rgba(255, 255, 255, 0.16)')
  g.addColorStop(1, 'rgba(255, 255, 255, 0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 128, 128)
  return new THREE.CanvasTexture(c)
}

/**
 * 3-section scroll-choreographed 3D showcase for R-3818_ruby_white-gold.glb.
 */
export default function Ring3DBand() {
  const sectionRef = useRef(null)
  const canvasRef = useRef(null)
  const backlightRef = useRef(null)
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    const section = sectionRef.current
    const canvas = canvasRef.current
    if (!section || !canvas) return undefined

    let disposed = false
    let raf = 0
    let inView = false

    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.25
    renderer.outputColorSpace = THREE.SRGBColorSpace

    const scene = new THREE.Scene()
    const pmrem = new THREE.PMREMGenerator(renderer)
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.015).texture
    scene.environment = envTex

    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100)
    camera.position.set(0, 0.25, 4.55)

    // Studio lights
    const keyLight = new THREE.DirectionalLight(0xfff6ea, 3.2)
    keyLight.position.set(3.5, 5.0, 4.2)
    scene.add(keyLight)

    const rimLight = new THREE.DirectionalLight(0xe6f0ff, 2.8)
    rimLight.position.set(-4.2, 3.0, -3.2)
    scene.add(rimLight)

    const glintLight = new THREE.DirectionalLight(0xffffff, 2.2)
    glintLight.position.set(0.8, 4.0, -4.0)
    scene.add(glintLight)

    const rubyFill = new THREE.PointLight(0xd91c45, 1.2, 8)
    rubyFill.position.set(0, -1.6, 2.4)
    scene.add(rubyFill)

    // Volumetric smoke / mist particles drifting behind the ring
    const smokeTex = createSmokeTexture()
    const smokeCount = 26
    const smokePos = new Float32Array(smokeCount * 3)
    const smokeBase = []
    for (let i = 0; i < smokeCount; i++) {
      const bx = (Math.random() - 0.5) * 5.6
      const by = (Math.random() - 0.5) * 2.8
      const bz = -0.55 - Math.random() * 1.1
      smokeBase.push({ bx, by, bz, sp: 0.35 + Math.random() * 0.45, ph: Math.random() * Math.PI * 2 })
      smokePos[i * 3] = bx
      smokePos[i * 3 + 1] = by
      smokePos[i * 3 + 2] = bz
    }
    const smokeGeo = new THREE.BufferGeometry()
    smokeGeo.setAttribute('position', new THREE.BufferAttribute(smokePos, 3))
    const smokeMat = new THREE.PointsMaterial({
      map: smokeTex,
      size: 2.35,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      color: new THREE.Color(0xd62958),
    })
    const smokePoints = new THREE.Points(smokeGeo, smokeMat)
    scene.add(smokePoints)

    const pivot = new THREE.Group()
    scene.add(pivot)

    const stoneMats = []
    const metalMats = []

    const stoneRose = new THREE.Color(0xd62958)
    const stoneRoseAtt = new THREE.Color(0x8c0b32)
    const stoneWhite = new THREE.Color(0xffffff)
    const stoneWhiteAtt = new THREE.Color(0xeef5ff)
    const stoneBlue = new THREE.Color(0x2f78d8)
    const stoneBlueAtt = new THREE.Color(0x0d3b82)

    const smokeWhiteAura = new THREE.Color(0xd8e4f5)

    const metalWhite = new THREE.Color(0xf0f2f6)
    const metalGold = new THREE.Color(0xe5be6c)

    const loader = new GLTFLoader()
    const modelUrl = `${import.meta.env.BASE_URL}${RING_3D.model}`

    loader.load(
      modelUrl,
      (gltf) => {
        if (disposed) return
        const root = gltf.scene

        root.traverse((obj) => {
          if (!obj.isMesh || !obj.material) return
          const src = Array.isArray(obj.material) ? obj.material[0] : obj.material
          const name = `${obj.name || ''} ${src.name || ''}`.toLowerCase()
          const c = src.color || new THREE.Color(0xffffff)
          const isRuby =
            name.includes('ruby') ||
            name.includes('red') ||
            (c.r > 0.35 && c.r > c.g * 1.45 && c.r > c.b * 1.45)
          const isDiamond =
            !isRuby &&
            (name.includes('diamond') ||
              name.includes('gem') ||
              name.includes('stone') ||
              ((src.metalness ?? 0) < 0.35 &&
                (src.opacity < 1 || (c.r > 0.78 && c.g > 0.78 && c.b > 0.78))))

          if (isRuby) {
            const mat = new THREE.MeshPhysicalMaterial({
              color: stoneRose.clone(),
              metalness: 0,
              roughness: 0.025,
              transmission: 0.78,
              ior: 2.0,
              dispersion: 0.05,
              thickness: 0.9,
              attenuationColor: stoneRoseAtt.clone(),
              attenuationDistance: 0.48,
              clearcoat: 1,
              clearcoatRoughness: 0.02,
              envMapIntensity: 3.0,
            })
            stoneMats.push(mat)
            obj.material = mat
          } else if (isDiamond) {
            obj.material = new THREE.MeshPhysicalMaterial({
              color: new THREE.Color(0xffffff),
              metalness: 0,
              roughness: 0.01,
              transmission: 0.9,
              ior: 2.417,
              dispersion: 0.08,
              thickness: 0.35,
              clearcoat: 1,
              clearcoatRoughness: 0.01,
              envMapIntensity: 3.4,
            })
          } else {
            const mat = new THREE.MeshPhysicalMaterial({
              color: metalWhite.clone(),
              metalness: 1,
              roughness: 0.07,
              clearcoat: 0.3,
              clearcoatRoughness: 0.05,
              envMapIntensity: 2.35,
            })
            metalMats.push(mat)
            obj.material = mat
          }
        })

        const box = new THREE.Box3().setFromObject(root)
        const size = new THREE.Vector3()
        const center = new THREE.Vector3()
        box.getSize(size)
        box.getCenter(center)
        const maxDim = Math.max(size.x, size.y, size.z) || 1
        const scale = 1.45 / maxDim
        root.scale.setScalar(scale)
        root.position.sub(center.multiplyScalar(scale))
        pivot.add(root)
        setLoaded(true)
      },
      undefined,
      () => {
        if (!disposed) setLoaded(true)
      },
    )

    const resize = () => {
      const rect = canvas.parentElement.getBoundingClientRect()
      const w = Math.max(1, rect.width)
      const h = Math.max(1, rect.height)
      renderer.setSize(w, h, false)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
    }
    resize()
    window.addEventListener('resize', resize)

    const io = new IntersectionObserver(
      ([entry]) => {
        inView = entry.isIntersecting
      },
      { rootMargin: '120px 0px' },
    )
    io.observe(section)

    const mobile = () => window.innerWidth <= 960
    const getPose = (p) => {
      const m = mobile()
      if (p < 0.5) {
        const t = smoothstep(p / 0.5)
        return {
          x: lerp(m ? 0 : 0.94, m ? 0 : -0.94, t),
          y: lerp(m ? 0.28 : 0.02, m ? 0.24 : -0.02, t),
          rx: lerp(0.55, 0.24, t),
          ry: lerp(-0.55, Math.PI * 0.9, t),
          rz: lerp(-0.18, 0.16, t),
          camZ: lerp(4.55, 4.25, t),
          scale: lerp(0.96, 1.02, t),
        }
      }
      const t = smoothstep((p - 0.5) / 0.5)
      return {
        x: lerp(m ? 0 : -0.94, m ? 0 : 0.86, t),
        y: lerp(m ? 0.24 : -0.02, m ? 0.22 : 0.04, t),
        rx: lerp(0.24, 0.78, t),
        ry: lerp(Math.PI * 0.9, Math.PI * 1.85, t),
        rz: lerp(0.16, -0.1, t),
        camZ: lerp(4.25, 3.65, t),
        scale: lerp(1.02, 1.05, t),
      }
    }

    const cur = { x: 0.94, y: 0.02, rx: 0.55, ry: -0.55, rz: -0.18, camZ: 4.55, scale: 0.96, p: 0 }
    let last = performance.now()

    const animate = (now) => {
      const dt = Math.min(0.08, (now - last) / 1000) || 0.016
      last = now

      if (inView) {
        const rect = section.getBoundingClientRect()
        const totalScroll = Math.max(1, rect.height - window.innerHeight)
        const p = clamp(-rect.top / totalScroll, 0, 1)

        const target = getPose(p)
        const k = 1 - Math.pow(1 - 0.12, dt * 60)
        cur.x = lerp(cur.x, target.x, k)
        cur.y = lerp(cur.y, target.y, k)
        cur.rx = lerp(cur.rx, target.rx, k)
        cur.ry = lerp(cur.ry, target.ry, k)
        cur.rz = lerp(cur.rz, target.rz, k)
        cur.camZ = lerp(cur.camZ, target.camZ, k)
        cur.scale = lerp(cur.scale, target.scale, k)
        cur.p = lerp(cur.p, p, k)

        // Keep smoke stationary across the stage (only gentle ambient drift), colour follows section
        const cp = cur.p
        const auraColor =
          cp < 0.5
            ? stoneRose.clone().lerp(smokeWhiteAura, smoothstep(cp / 0.5))
            : smokeWhiteAura.clone().lerp(stoneBlue, smoothstep((cp - 0.5) / 0.5))
        smokeMat.color.copy(auraColor)
        rubyFill.color.copy(auraColor)

        const posAttr = smokeGeo.attributes.position
        const tSec = now * 0.001
        for (let i = 0; i < smokeCount; i++) {
          const b = smokeBase[i]
          posAttr.array[i * 3] = b.bx + Math.sin(tSec * b.sp + b.ph) * 0.24
          posAttr.array[i * 3 + 1] = b.by + Math.cos(tSec * b.sp * 0.8 + b.ph) * 0.18
          posAttr.array[i * 3 + 2] = b.bz
        }
        posAttr.needsUpdate = true

        if (backlightRef.current) {
          const r = Math.round(auraColor.r * 255)
          const g = Math.round(auraColor.g * 255)
          const b = Math.round(auraColor.b * 255)
          backlightRef.current.style.setProperty('--bl-x', '50%')
          backlightRef.current.style.setProperty('--bl-y', '50%')
          backlightRef.current.style.setProperty('--bl-rgb', `${r}, ${g}, ${b}`)
        }

        // Stone & metal morph: Rose (0.0) -> White Diamond (0.5) -> Blue Diamond + Yellow Gold (1.0)
        if (stoneMats.length) {
          for (let i = 0; i < stoneMats.length; i++) {
            const m = stoneMats[i]
            if (cp < 0.5) {
              const t = smoothstep(cp / 0.5)
              m.color.lerpColors(stoneRose, stoneWhite, t)
              m.attenuationColor.lerpColors(stoneRoseAtt, stoneWhiteAtt, t)
              m.transmission = lerp(0.76, 0.92, t)
              m.ior = lerp(1.9, 2.417, t)
            } else {
              const t = smoothstep((cp - 0.5) / 0.5)
              m.color.lerpColors(stoneWhite, stoneBlue, t)
              m.attenuationColor.lerpColors(stoneWhiteAtt, stoneBlueAtt, t)
              m.transmission = lerp(0.92, 0.84, t)
              m.ior = lerp(2.417, 2.25, t)
            }
          }
        }
        if (metalMats.length) {
          const goldT = smoothstep(clamp((cur.p - 0.5) / 0.5, 0, 1))
          for (let i = 0; i < metalMats.length; i++) {
            metalMats[i].color.lerpColors(metalWhite, metalGold, goldT)
          }
        }

        pivot.position.set(cur.x, cur.y + Math.sin(now * 0.0012) * 0.025, 0)
        pivot.rotation.set(cur.rx, cur.ry + Math.sin(now * 0.0007) * 0.04, cur.rz)
        pivot.scale.setScalar(cur.scale)
        camera.position.z = cur.camZ

        keyLight.position.x = Math.cos(p * Math.PI * 2) * 4
        keyLight.position.z = 3 + Math.sin(p * Math.PI * 2) * 2

        renderer.render(scene, camera)
      }

      raf = requestAnimationFrame(animate)
    }
    raf = requestAnimationFrame(animate)

    return () => {
      disposed = true
      cancelAnimationFrame(raf)
      io.disconnect()
      window.removeEventListener('resize', resize)
      envTex.dispose()
      pmrem.dispose()
      smokeGeo.dispose()
      smokeMat.dispose()
      smokeTex.dispose()
      renderer.dispose()
    }
  }, [])

  return (
    <div id={RING_3D.id} ref={sectionRef} className="ring3d" aria-label="3D Ruby & White Gold Ring Showcase">
      <div className="ring3d__stage" aria-hidden="true">
        <div className="ring3d__sticky">
          <div className="ring3d__backlight" ref={backlightRef} />
          <div className="ring3d__glow" />
          <canvas ref={canvasRef} className={`ring3d__canvas${loaded ? ' is-ready' : ''}`} />
        </div>
      </div>

      <div className="ring3d__sections">
        {RING_3D.chapters.map((c) => (
          <section key={c.title.join('')} className={`ring3d__sec ring3d__sec--${c.align} ring3d__sec--${c.layout}`}>
            <div className="ring3d__copy">
              {c.layout === 'editorial' && (
                <>
                  <Reveal className="ring3d__numhead" variant="line">
                    <span className="ring3d__num">{c.numeral}</span>
                    <span className="ring3d__tag">{c.tag}</span>
                  </Reveal>
                  <Reveal as="h2" className="ring3d__title" variant="blur" delay={80}>
                    <RichText text={c.title.join(' ')} />
                  </Reveal>
                  <div className="ring3d__paras">
                    {c.paragraphs.map((p, idx) => (
                      <Reveal as="p" className="ring3d__body" variant="left" delay={140 + idx * 70} key={idx}>
                        {p}
                      </Reveal>
                    ))}
                  </div>
                  <Reveal as="blockquote" className="ring3d__quote" variant="rise" delay={280}>
                    {c.quote}
                  </Reveal>
                </>
              )}

              {c.layout === 'magazine' && (
                <>
                  <Reveal className="eyebrow eyebrow--static" variant="line">
                    <span className="eyebrow__line" />
                    <span className="eyebrow__text">{c.eyebrow}</span>
                  </Reveal>
                  <Reveal as="h2" className="ring3d__title" variant="blur" delay={80}>
                    <RichText text={c.title.join(' ')} />
                  </Reveal>
                  <div className="ring3d__stories">
                    {c.stories.map((st, idx) => (
                      <Reveal className="ring3d__story-item" variant="right" delay={130 + idx * 80} key={st.heading}>
                        <h3>{st.heading}</h3>
                        <p>{st.text}</p>
                      </Reveal>
                    ))}
                  </div>
                </>
              )}

              {c.layout === 'finale' && (
                <>
                  <Reveal className="eyebrow eyebrow--static" variant="line">
                    <span className="eyebrow__line" />
                    <span className="eyebrow__text">{c.eyebrow}</span>
                  </Reveal>
                  <Reveal as="h2" className="ring3d__title" variant="scale" delay={80}>
                    <RichText text={c.title.join(' ')} />
                  </Reveal>
                  <div className="ring3d__paras">
                    {c.paragraphs.map((p, idx) => (
                      <Reveal as="p" className="ring3d__body" variant="left" delay={140 + idx * 70} key={idx}>
                        {p}
                      </Reveal>
                    ))}
                  </div>
                  <Reveal as="p" className="ring3d__seal" variant="rise" delay={260}>
                    {c.seal}
                  </Reveal>
                  <Reveal variant="rise" delay={320}>
                    <a href={c.cta.href} className="btn">
                      <span>{c.cta.label}</span>
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M4 12h15m-6-6 6 6-6 6" />
                      </svg>
                    </a>
                  </Reveal>
                </>
              )}
            </div>
          </section>
        ))}
      </div>
    </div>
  )
}
