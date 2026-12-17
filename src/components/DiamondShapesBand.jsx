import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import Reveal from './Reveal.jsx'
import { DIAMOND_ATELIER } from '../content.js'

/** Razor-sharp high-contrast studio CubeTexture for photorealistic diamond facets (zero PMREM blur). */
function createSharpDiamondCubeMap() {
  const size = 256
  const faces = []
  for (let f = 0; f < 6; f++) {
    const c = document.createElement('canvas')
    c.width = size
    c.height = size
    const ctx = c.getContext('2d')

    // Deep obsidian studio void for dramatic facet contrast
    ctx.fillStyle = '#020305'
    ctx.fillRect(0, 0, size, size)

    // Crisp geometric softbox strips & bright light bars
    const drawBar = (x, y, w, h, rot, color) => {
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(rot)
      ctx.fillStyle = color
      ctx.fillRect(-w / 2, -h / 2, w, h)
      ctx.restore()
    }

    if (f === 2) {
      // +Y (overhead crown key lights)
      drawBar(128, 128, 210, 44, 0.35, '#ffffff')
      drawBar(128, 128, 40, 210, -0.25, '#fff8eb')
      drawBar(64, 64, 70, 26, 0.8, '#e8f2ff')
      drawBar(192, 192, 70, 26, 0.8, '#ffffff')
    } else if (f === 3) {
      // -Y (lower pavilion bounce strips so bottom facets fire brightly)
      drawBar(128, 128, 190, 38, -0.4, '#ffffff')
      drawBar(70, 175, 110, 28, 0.5, '#eaf3ff')
      drawBar(185, 80, 110, 28, 0.5, '#fff4df')
    } else {
      // Side & front/back studio softboxes + crisp dark gaps
      drawBar(68, 72, 120, 32, -0.35, '#ffffff')
      drawBar(188, 96, 34, 130, 0.22, '#f2f7ff')
      drawBar(110, 196, 145, 28, 0.18, '#fff6e6')
      drawBar(42, 168, 28, 86, -0.5, '#ffffff')
    }

    // Pinpoint studio starlight dots for high-frequency scintillation
    const dots = [
      [34, 38, 8], [216, 44, 7], [140, 56, 6], [52, 218, 8],
      [204, 210, 7], [128, 128, 9], [228, 142, 6], [28, 132, 6],
    ]
    ctx.fillStyle = '#ffffff'
    for (const [dx, dy, r] of dots) {
      ctx.beginPath()
      ctx.arc(dx, dy, r, 0, Math.PI * 2)
      ctx.fill()
    }

    faces.push(c)
  }

  const cubeTex = new THREE.CubeTexture(faces)
  cubeTex.minFilter = THREE.LinearFilter
  cubeTex.magFilter = THREE.LinearFilter
  cubeTex.needsUpdate = true
  return cubeTex
}

/** Realistic photographic 6-blade aperture starburst + anamorphic lens flare (no '+' crosshair). */
function createStarFlareTexture() {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 256
  const ctx = c.getContext('2d')
  const cx = 128
  const cy = 128

  // Soft cool-ice & warm-white core bloom
  const halo = ctx.createRadialGradient(cx, cy, 0, cx, cy, 86)
  halo.addColorStop(0, 'rgba(255,255,255,1)')
  halo.addColorStop(0.1, 'rgba(255,252,245,0.75)')
  halo.addColorStop(0.28, 'rgba(185,218,255,0.22)')
  halo.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = halo
  ctx.fillRect(0, 0, 256, 256)

  // Soft wide anamorphic horizontal light streak (like real cinema/jewelry photography)
  const streak = ctx.createLinearGradient(0, cy, 256, cy)
  streak.addColorStop(0, 'rgba(160,205,255,0)')
  streak.addColorStop(0.32, 'rgba(205,228,255,0.28)')
  streak.addColorStop(0.5, 'rgba(255,255,255,0.92)')
  streak.addColorStop(0.68, 'rgba(205,228,255,0.28)')
  streak.addColorStop(1, 'rgba(160,205,255,0)')
  ctx.fillStyle = streak
  ctx.beginPath()
  ctx.ellipse(cx, cy, 126, 4.2, 0, 0, Math.PI * 2)
  ctx.fill()

  // 6-blade camera aperture starburst rays (angled at 24°, 84°, 144° — never a 90° '+' sign)
  const drawRay = (angle, length, thickness, alpha) => {
    ctx.save()
    ctx.translate(cx, cy)
    ctx.rotate(angle)
    const grad = ctx.createLinearGradient(-length, 0, length, 0)
    grad.addColorStop(0, 'rgba(255,255,255,0)')
    grad.addColorStop(0.3, `rgba(225,240,255,${alpha * 0.35})`)
    grad.addColorStop(0.5, `rgba(255,255,255,${alpha})`)
    grad.addColorStop(0.7, `rgba(225,240,255,${alpha * 0.35})`)
    grad.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = grad
    ctx.beginPath()
    ctx.ellipse(0, 0, length, thickness, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }

  drawRay(0.42, 92, 2.2, 0.8)
  drawRay(1.47, 74, 1.8, 0.6)
  drawRay(2.51, 88, 2.0, 0.72)

  return new THREE.CanvasTexture(c)
}

const DIAMOND_VERT = /* glsl */ `
  varying vec3 vWorldPos;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`

const DIAMOND_FRAG = /* glsl */ `
  uniform samplerCube uEnvMap;
  uniform vec3 uBodyColor;
  uniform vec3 uAttColor;
  uniform float uIsBack;
  uniform float uIsColorless;
  varying vec3 vWorldPos;

  vec3 sampleDispersed(vec3 I, vec3 N, float dispScale) {
    vec3 rR = refract(I, N, 1.0 / (2.417 - 0.045 * dispScale));
    vec3 rG = refract(I, N, 1.0 / 2.417);
    vec3 rB = refract(I, N, 1.0 / (2.417 + 0.055 * dispScale));
    if (length(rR) < 0.001) rR = reflect(I, N);
    if (length(rG) < 0.001) rG = reflect(I, N);
    if (length(rB) < 0.001) rB = reflect(I, N);
    float cr = textureCube(uEnvMap, rR).r;
    float cg = textureCube(uEnvMap, rG).g;
    float cb = textureCube(uEnvMap, rB).b;
    return vec3(cr, cg, cb);
  }

  void main() {
    vec3 N = normalize(cross(dFdx(vWorldPos), dFdy(vWorldPos)));
    vec3 V = normalize(cameraPosition - vWorldPos);
    if (uIsBack > 0.5) N = -N;
    vec3 I = -V;

    // 1. Sharp mirror reflection on facet plane
    vec3 reflDir = reflect(I, N);
    vec3 envRefl = textureCube(uEnvMap, reflDir).rgb;

    // 2. Chromatic RGB dispersion + second internal bounce
    vec3 refr1 = sampleDispersed(I, N, 1.0);
    vec3 bounceDir = reflect(normalize(refract(I, N, 1.0 / 2.417) + reflDir * 0.35), -N);
    vec3 envBounce = textureCube(uEnvMap, bounceDir).rgb;

    // 3. Fresnel (diamond IOR 2.417 -> F0 = 0.172)
    float cosTheta = clamp(abs(dot(N, V)), 0.0, 1.0);
    float fresnel = 0.172 + (1.0 - 0.172) * pow(1.0 - cosTheta, 3.6);

    // 4. Razor-sharp studio specular highlights
    vec3 L1 = normalize(vec3(0.45, 0.85, 0.65));
    vec3 L2 = normalize(vec3(-0.65, 0.55, 0.55));
    vec3 L3 = normalize(vec3(0.15, -0.60, 0.80));
    float s1 = pow(max(dot(N, normalize(L1 + V)), 0.0), 160.0);
    float s2 = pow(max(dot(N, normalize(L2 + V)), 0.0), 140.0);
    float s3 = pow(max(dot(N, normalize(L3 + V)), 0.0), 120.0);
    float spec = (s1 + s2 * 0.85 + s3 * 0.75) * 1.65;

    // Jewel body absorption & internal fire
    vec3 jewelTint = mix(uBodyColor, uAttColor * 1.45 + uBodyColor * 0.35, 0.5);
    vec3 fireColor = mix(jewelTint, vec3(1.0), uIsColorless);

    if (uIsBack > 0.5) {
      // Internal pavilion facets: deep jewel contrast + bright dispersed internal flashes
      vec3 internalLight = (refr1 * 0.75 + envBounce * 0.85 + envRefl * 0.35);
      vec3 deepCore = fireColor * (0.14 + 0.36 * cosTheta);
      vec3 col = deepCore + internalLight * mix(fireColor * 1.55, vec3(1.15), uIsColorless * 0.85);
      col += vec3(spec * 0.45) * mix(fireColor, vec3(1.0), 0.7);
      gl_FragColor = vec4(col, 1.0);
    } else {
      // Outer crown facets (Additive): crisp white Fresnel mirror + rainbow fire + blazing specular
      vec3 crownBody = refr1 * mix(fireColor * 0.55, vec3(0.65), uIsColorless * 0.9);
      vec3 mirrorFlash = envRefl * (0.28 + fresnel * 0.85);
      vec3 col = crownBody + mirrorFlash + vec3(spec);
      gl_FragColor = vec4(col, 1.0);
    }
  }
`

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v))
const lerp = (a, b, t) => a + (b - a) * t

/** Crisp geometric SVG silhouette for each of the 19 diamond cuts. */
function CutIcon({ id }) {
  const paths = {
    Diamond_Round: (
      <>
        <circle cx="24" cy="24" r="15.5" />
        <polygon points="24,13 31.8,16.2 35,24 31.8,31.8 24,35 16.2,31.8 13,24 16.2,16.2" />
        <path d="M24 8.5V13M35 13l-3.2 3.2M39.5 24H35M35 35l-3.2-3.2M24 39.5V35M13 35l3.2-3.2M8.5 24H13M13 13l3.2 3.2" />
      </>
    ),
    Diamond_Heart: (
      <>
        <path d="M24 39.5C15 33 8.5 26.5 8.5 18.8 8.5 13.6 12.6 9.8 17.5 9.8c2.8 0 5.2 1.4 6.5 3.6 1.3-2.2 3.7-3.6 6.5-3.6 4.9 0 9 3.8 9 9 0 7.7-6.5 14.2-15.5 20.7z" />
        <path d="M16.5 14.5L24 19l7.5-4.5M14 22l10 10.5L34 22" />
      </>
    ),
    Diamond_Pear: (
      <>
        <path d="M24 7.5C29.5 16 35.5 22.8 35.5 29.2a11.5 11.5 0 0 1-23 0C12.5 22.8 18.5 16 24 7.5z" />
        <path d="M24 14.5l6.5 13.5-6.5 6.5-6.5-6.5z" />
      </>
    ),
    Diamond_Princess: (
      <>
        <rect x="10" y="10" width="28" height="28" rx="1.2" />
        <rect x="15.5" y="15.5" width="17" height="17" />
        <path d="M10 10l5.5 5.5M38 10l-5.5 5.5M38 38l-5.5-5.5M10 38l5.5-5.5M24 10v28M10 24h28" />
      </>
    ),
    Diamond_Oval: (
      <>
        <ellipse cx="24" cy="24" rx="12" ry="16.5" />
        <ellipse cx="24" cy="24" rx="7" ry="10.5" />
        <path d="M24 7.5v6M24 34.5v6M12 24h5M31 24h5" />
      </>
    ),
    Diamond_Cushion: (
      <>
        <rect x="10" y="10" width="28" height="28" rx="7.5" />
        <rect x="15.5" y="15.5" width="17" height="17" rx="4" />
        <path d="M12.5 12.5l4 4M35.5 12.5l-4 4M35.5 35.5l-4-4M12.5 35.5l4-4" />
      </>
    ),
    Diamond_Emerald: (
      <>
        <polygon points="15,8 33,8 37,12 37,36 33,40 15,40 11,36 11,12" />
        <polygon points="18,13 30,13 32,15 32,33 30,35 18,35 16,33 16,15" />
        <path d="M15 8l3 5M33 8l-3 5M37 12l-5 3M37 36l-5-3M33 40l-3-5M15 40l3-5M11 36l5-3M11 12l5 3" />
      </>
    ),
    Diamond_Emerald_Square: (
      <>
        <polygon points="14.5,10 33.5,10 38,14.5 38,33.5 33.5,38 14.5,38 10,33.5 10,14.5" />
        <polygon points="17.5,15 30.5,15 33,17.5 33,30.5 30.5,33 17.5,33 15,30.5 15,17.5" />
        <path d="M10 14.5l5 3M14.5 10l3 5M33.5 10l-3 5M38 14.5l-5 3M38 33.5l-5-3M33.5 38l-3-5M14.5 38l3-5M10 33.5l5-3" />
      </>
    ),
    Diamond_Marquise: (
      <>
        <path d="M24 6.5C32 13.5 34.5 19.5 34.5 24S32 34.5 24 41.5C16 34.5 13.5 28.5 13.5 24S16 13.5 24 6.5z" />
        <path d="M24 13l5.5 11L24 35l-5.5-11z" />
      </>
    ),
    Diamond_Radiant: (
      <>
        <polygon points="14.5,9 33.5,9 37,12.5 37,35.5 33.5,39 14.5,39 11,35.5 11,12.5" />
        <rect x="16" y="14.5" width="16" height="19" />
        <path d="M11 12.5l5 2M37 12.5l-5 2M37 35.5l-5-2M11 35.5l5-2M24 9v30" />
      </>
    ),
    Diamond_Baguette_Straight: (
      <>
        <rect x="14" y="8" width="20" height="32" />
        <rect x="18" y="13" width="12" height="22" />
        <path d="M14 8l4 5M34 8l-4 5M34 40l-4-5M14 40l4-5" />
      </>
    ),
    Diamond_Baguette_Tapered: (
      <>
        <polygon points="16.5,8 31.5,8 35.5,40 12.5,40" />
        <polygon points="19.5,13 28.5,13 31,35 17,35" />
        <path d="M16.5 8l3 5M31.5 8l-3 5M35.5 40l-4.5-5M12.5 40l4.5-5" />
      </>
    ),
    Diamond_Half_Moon: (
      <>
        <path d="M10 31a14 14 0 0 1 28 0H10z" />
        <path d="M15.5 31a8.5 8.5 0 0 1 17 0" />
        <path d="M24 17v14M13.5 22l4.5 9M34.5 22l-4.5 9" />
      </>
    ),
    Diamond_Calf: (
      <>
        <path d="M11 12h26l-3.5 14.5L24 38l-9.5-11.5z" />
        <path d="M16 16h16l-2.5 9.5L24 32.5l-5.5-7z" />
      </>
    ),
    Diamond_Triangle: (
      <>
        <polygon points="24,8.5 39.5,36.5 8.5,36.5" />
        <polygon points="24,16 32.5,32 15.5,32" />
        <path d="M24 8.5V16M39.5 36.5L32.5 32M8.5 36.5L15.5 32" />
      </>
    ),
    Diamond_Trillion_Straight: (
      <>
        <polygon points="24,9 39,35.5 9,35.5" />
        <polygon points="24,18.5 30.5,30 17.5,30" />
        <path d="M24 9v9.5M39 35.5L30.5 30M9 35.5L17.5 30M24 35.5V30" />
      </>
    ),
    Diamond_Trillion_Curved: (
      <>
        <path d="M24 8.5c6 6.5 12 16 15.5 26.5-9.5 2.5-21.5 2.5-31 0C12 24.5 18 15 24 8.5z" />
        <polygon points="24,17.5 30.5,29.5 17.5,29.5" />
        <path d="M24 8.5v9M39.5 35L30.5 29.5M8.5 35l9-5.5" />
      </>
    ),
    Diamond_Hexagon: (
      <>
        <polygon points="24,7.5 38,15.8 38,32.2 24,40.5 10,32.2 10,15.8" />
        <polygon points="24,14 32.5,19 32.5,29 24,34 15.5,29 15.5,19" />
        <path d="M24 7.5V14M38 15.8l-5.5 3.2M38 32.2l-5.5-3.2M24 40.5V34M10 32.2l5.5-3.2M10 15.8l5.5 3.2" />
      </>
    ),
    Diamond_Coffin: (
      <>
        <polygon points="16.5,7.5 31.5,7.5 36.5,18.5 29.5,40.5 18.5,40.5 11.5,18.5" />
        <polygon points="19,12.5 29,12.5 32,19 27,35.5 21,35.5 16,19" />
        <path d="M16.5 7.5l2.5 5M31.5 7.5l-2.5 5M36.5 18.5H32M11.5 18.5H16" />
      </>
    ),
  }
  return (
    <svg viewBox="0 0 48 48" className="diamond-atelier__cut-svg" aria-hidden="true">
      {paths[id] || paths.Diamond_Round}
    </svg>
  )
}

/** Faceted gem SVG for color medallions on the left arc. */
function ColorGemIcon({ swatch, id }) {
  return (
    <span className="diamond-atelier__gem-dot" style={{ background: swatch }} data-color={id}>
      <svg viewBox="0 0 36 32" aria-hidden="true">
        <polygon points="8,3 28,3 34,12 18,30 2,12" fill="none" stroke="rgba(255,255,255,0.62)" strokeWidth="1.2" />
        <path d="M2 12h32M8 3l4 9 6 18 6-18 4-9M12 12l6-9 6 9" fill="none" stroke="rgba(255,255,255,0.4)" strokeWidth="0.9" />
      </svg>
    </span>
  )
}

/** Returns a bounded 5-slot window centered around activeIndex (stops at start and end). */
function getArcWindow(items, activeIndex, windowSize = 5) {
  const half = Math.floor(windowSize / 2)
  const out = []
  for (let offset = -half; offset <= half; offset++) {
    const idx = activeIndex + offset
    if (idx >= 0 && idx < items.length) {
      out.push({ item: items[idx], index: idx, offset })
    }
  }
  return out
}

export default function DiamondShapesBand({ lenisRef }) {
  const sectionRef = useRef(null)
  const canvasRef = useRef(null)
  const glowRef = useRef(null)
  const leftArcRef = useRef(null)
  const rightArcRef = useRef(null)

  const [colorIdx, setColorIdx] = useState(() =>
    Math.max(0, DIAMOND_ATELIER.colors.findIndex((c) => c.id === DIAMOND_ATELIER.defaultColorId)),
  )
  const [cutIdx, setCutIdx] = useState(() =>
    Math.max(0, DIAMOND_ATELIER.cuts.findIndex((c) => c.id === DIAMOND_ATELIER.defaultCutId)),
  )
  const [loaded, setLoaded] = useState(false)
  const [thumbs, setThumbs] = useState({ colors: {}, cuts: {} })

  const activeColor = DIAMOND_ATELIER.colors[colorIdx]
  const activeCut = DIAMOND_ATELIER.cuts[cutIdx]

  const colorArc = useMemo(() => getArcWindow(DIAMOND_ATELIER.colors, colorIdx, 5), [colorIdx])
  const cutArc = useMemo(() => getArcWindow(DIAMOND_ATELIER.cuts, cutIdx, 5), [cutIdx])

  // Refs synced to Three.js animation loop without re-creating the WebGL context
  const targetColorRef = useRef(activeColor)
  const targetCutIdRef = useRef(activeCut.id)
  const switchImpulseRef = useRef(0)

  useEffect(() => {
    targetColorRef.current = activeColor
  }, [activeColor])

  useEffect(() => {
    targetCutIdRef.current = activeCut.id
    switchImpulseRef.current = 1
  }, [activeCut.id])

  // Wheel-scroll on the left/right orbital arcs rotates through all colors & cuts
  useEffect(() => {
    const attachArcWheel = (el, setter, total) => {
      if (!el) return undefined
      let lastStep = 0
      const onWheel = (e) => {
        e.preventDefault()
        e.stopPropagation()
        e.stopImmediatePropagation?.()
        if (Math.abs(e.deltaY) < 4 && Math.abs(e.deltaX) < 4) return
        const now = performance.now()
        if (now - lastStep < 105) return
        lastStep = now
        const dir = (e.deltaY || e.deltaX) > 0 ? 1 : -1
        setter((i) => clamp(i + dir, 0, total - 1))
      }
      el.addEventListener('wheel', onWheel, { passive: false, capture: true })
      return () => el.removeEventListener('wheel', onWheel, { capture: true })
    }

    const cleanLeft = attachArcWheel(leftArcRef.current, setColorIdx, DIAMOND_ATELIER.colors.length)
    const cleanRight = attachArcWheel(rightArcRef.current, setCutIdx, DIAMOND_ATELIER.cuts.length)
    return () => {
      cleanLeft?.()
      cleanRight?.()
    }
  }, [])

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
    renderer.toneMappingExposure = 1.42
    renderer.outputColorSpace = THREE.SRGBColorSpace

    const scene = new THREE.Scene()
    const cubeTex = createSharpDiamondCubeMap()
    const flareTex = createStarFlareTexture()

    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100)
    camera.position.set(0, 0.28, 4.95)
    camera.lookAt(0, 0, 0)

    const pivot = new THREE.Group()
    scene.add(pivot)

    // Subtle luxury anamorphic glints seated on the crown facet corners
    const flareSprites = []
    const flarePositions = [
      [0.48, 0.24, 0.34],
      [-0.44, 0.22, 0.36],
    ]
    for (let i = 0; i < flarePositions.length; i++) {
      const spMat = new THREE.SpriteMaterial({
        map: flareTex,
        color: 0xffffff,
        transparent: true,
        opacity: 0.45,
        rotation: i === 0 ? 0.14 : -0.18,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
      const sp = new THREE.Sprite(spMat)
      sp.position.set(...flarePositions[i])
      sp.scale.setScalar(0.28)
      pivot.add(sp)
      flareSprites.push({ sp, spMat, phase: i * 2.4 })
    }

    const initC = targetColorRef.current
    const computeBaseColor = (hex, out) => out.set(hex)
    const setLinearColor = (lin, out) => out.setRGB(lin[0], lin[1], lin[2])

    const initBody = computeBaseColor(initC.hex, new THREE.Color())
    const initAtt = setLinearColor(initC.attenuationLinear, new THREE.Color())

    const backMat = new THREE.ShaderMaterial({
      vertexShader: DIAMOND_VERT,
      fragmentShader: DIAMOND_FRAG,
      side: THREE.BackSide,
      uniforms: {
        uEnvMap: { value: cubeTex },
        uBodyColor: { value: initBody.clone() },
        uAttColor: { value: initAtt.clone() },
        uIsBack: { value: 1.0 },
        uIsColorless: { value: initC.id === 'colorless' ? 1.0 : 0.0 },
      },
    })

    const frontMat = new THREE.ShaderMaterial({
      vertexShader: DIAMOND_VERT,
      fragmentShader: DIAMOND_FRAG,
      side: THREE.FrontSide,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      uniforms: {
        uEnvMap: { value: cubeTex },
        uBodyColor: { value: initBody.clone() },
        uAttColor: { value: initAtt.clone() },
        uIsBack: { value: 0.0 },
        uIsColorless: { value: initC.id === 'colorless' ? 1.0 : 0.0 },
      },
    })

    const shapeMeshes = new Map()

    const loader = new GLTFLoader()
    const modelUrl = `${import.meta.env.BASE_URL}${DIAMOND_ATELIER.model}`

    loader.load(
      modelUrl,
      (gltf) => {
        if (disposed) return
        const root = gltf.scene
        const candidates = []
        root.traverse((obj) => {
          if (obj.isMesh && obj.name && obj.name.startsWith('Diamond_')) {
            candidates.push(obj)
          }
        })

        for (const srcMesh of candidates) {
          const holder = new THREE.Group()
          const geom = srcMesh.geometry.clone()
          geom.computeBoundingBox()
          const box = geom.boundingBox
          const size = new THREE.Vector3()
          const center = new THREE.Vector3()
          box.getSize(size)
          box.getCenter(center)

          const maxDim = Math.max(size.x, size.y, size.z) || 1
          const scale = 1.46 / maxDim

          const backMesh = new THREE.Mesh(geom, backMat)
          backMesh.scale.setScalar(scale)
          backMesh.position.set(-center.x * scale, -center.y * scale, -center.z * scale)
          backMesh.renderOrder = 1

          const frontMesh = new THREE.Mesh(geom, frontMat)
          frontMesh.scale.setScalar(scale)
          frontMesh.position.set(-center.x * scale, -center.y * scale, -center.z * scale)
          frontMesh.renderOrder = 2

          holder.add(backMesh)
          holder.add(frontMesh)
          holder.visible = false
          pivot.add(holder)
          shapeMeshes.set(srcMesh.name, holder)
        }

        // Snapshot photorealistic 3D medallion thumbnails for all 12 colors & 19 cuts
        const colorThumbs = {}
        const cutThumbs = {}
        const thumbCam = new THREE.PerspectiveCamera(30, 1, 0.1, 50)
        thumbCam.position.set(0, 0.15, 3.35)
        thumbCam.lookAt(0, 0, 0)
        renderer.setSize(128, 128, false)
        for (const f of flareSprites) f.sp.visible = false

        const heroCut = shapeMeshes.get('Diamond_Round') || shapeMeshes.values().next().value
        if (heroCut) {
          heroCut.visible = true
          pivot.rotation.set(0.82, 0.36, 0)
          pivot.position.set(0, 0, 0)
          pivot.scale.setScalar(1)
          for (const c of DIAMOND_ATELIER.colors) {
            const bCol = new THREE.Color(c.hex)
            const aCol = new THREE.Color().setRGB(...c.attenuationLinear)
            const isCol = c.id === 'colorless' ? 1.0 : 0.0
            backMat.uniforms.uBodyColor.value.copy(bCol)
            backMat.uniforms.uAttColor.value.copy(aCol)
            backMat.uniforms.uIsColorless.value = isCol
            frontMat.uniforms.uBodyColor.value.copy(bCol)
            frontMat.uniforms.uAttColor.value.copy(aCol)
            frontMat.uniforms.uIsColorless.value = isCol
            renderer.render(scene, thumbCam)
            colorThumbs[c.id] = canvas.toDataURL('image/png')
          }
          heroCut.visible = false
        }

        // Render all 19 cut thumbnails in crisp Colorless crystal
        const whiteBody = new THREE.Color('#FFFFFF')
        const whiteAtt = new THREE.Color(1, 1, 1)
        backMat.uniforms.uBodyColor.value.copy(whiteBody)
        backMat.uniforms.uAttColor.value.copy(whiteAtt)
        backMat.uniforms.uIsColorless.value = 1.0
        frontMat.uniforms.uBodyColor.value.copy(whiteBody)
        frontMat.uniforms.uAttColor.value.copy(whiteAtt)
        frontMat.uniforms.uIsColorless.value = 1.0
        pivot.rotation.set(1.12, 0.22, 0)
        for (const cut of DIAMOND_ATELIER.cuts) {
          const grp = shapeMeshes.get(cut.id)
          if (!grp) continue
          grp.visible = true
          renderer.render(scene, thumbCam)
          cutThumbs[cut.id] = canvas.toDataURL('image/png')
          grp.visible = false
        }

        // Restore active hero diamond state & canvas size
        for (const f of flareSprites) f.sp.visible = true
        const act = targetColorRef.current
        const actBody = new THREE.Color(act.hex)
        const actAtt = new THREE.Color().setRGB(...act.attenuationLinear)
        const actCol = act.id === 'colorless' ? 1.0 : 0.0
        backMat.uniforms.uBodyColor.value.copy(actBody)
        backMat.uniforms.uAttColor.value.copy(actAtt)
        backMat.uniforms.uIsColorless.value = actCol
        frontMat.uniforms.uBodyColor.value.copy(actBody)
        frontMat.uniforms.uAttColor.value.copy(actAtt)
        frontMat.uniforms.uIsColorless.value = actCol
        shapeMeshes.forEach((grp, key) => {
          grp.visible = key === targetCutIdRef.current
        })
        resize()

        setThumbs({ colors: colorThumbs, cuts: cutThumbs })
        setLoaded(true)
      },
      undefined,
      () => {
        if (!disposed) setLoaded(true)
      },
    )

    // Drag-to-rotate interaction
    let dragging = false
    let lastX = 0
    let lastY = 0
    let dragRotY = 0
    let dragRotX = 0

    const onPointerDown = (e) => {
      dragging = true
      lastX = e.clientX
      lastY = e.clientY
      canvas.setPointerCapture?.(e.pointerId)
    }
    const onPointerMove = (e) => {
      if (!dragging) return
      const dx = e.clientX - lastX
      const dy = e.clientY - lastY
      lastX = e.clientX
      lastY = e.clientY
      dragRotY += dx * 0.011
      dragRotX = clamp(dragRotX + dy * 0.008, -0.55, 0.55)
    }
    const onPointerUp = (e) => {
      dragging = false
      canvas.releasePointerCapture?.(e.pointerId)
    }

    canvas.addEventListener('pointerdown', onPointerDown)
    canvas.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)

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
      { rootMargin: '160px 0px' },
    )
    io.observe(section)

    const curMainColor = computeBaseColor(initC.hex, new THREE.Color())
    const curAttColor = setLinearColor(initC.attenuationLinear, new THREE.Color())
    const tgtMainColor = curMainColor.clone()
    const tgtAttColor = curAttColor.clone()

    // Exact GIA Chameleon states: #7A8240 (room) <-> #BFA02F (mid) <-> #EDB21E (heated)
    const chamRoomBase = computeBaseColor('#7A8240', new THREE.Color())
    const chamMidBase = computeBaseColor('#BFA02F', new THREE.Color())
    const chamHotBase = computeBaseColor('#EDB21E', new THREE.Color())
    const chamRoomAtt = new THREE.Color().setRGB(0.1946, 0.2232, 0.0513)
    const chamMidAtt = new THREE.Color().setRGB(0.521, 0.3515, 0.0284)
    const chamHotAtt = new THREE.Color().setRGB(0.8469, 0.4452, 0.013)
    const chamRoomHex = new THREE.Color('#7A8240')
    const chamHotHex = new THREE.Color('#EDB21E')
    const chamAura = new THREE.Color()

    let activeShownCut = targetCutIdRef.current
    let autoSpin = 0
    let smoothScrollTilt = 0
    let last = performance.now()

    const animate = (now) => {
      const dt = Math.min(0.08, (now - last) / 1000) || 0.016
      last = now

      if (inView) {
        const k = 1 - Math.pow(1 - 0.1, dt * 60)

        // Swap cut geometry cleanly
        if (targetCutIdRef.current !== activeShownCut && shapeMeshes.size > 0) {
          shapeMeshes.forEach((grp, key) => {
            grp.visible = key === targetCutIdRef.current
          })
          activeShownCut = targetCutIdRef.current
        }

        // Smooth color / physical property interpolation
        const tc = targetColorRef.current
        if (tc.chameleon) {
          // Ping-pong smoothly between room (#7A8240) -> mid (#BFA02F) -> heated (#EDB21E) -> room
          const u = 0.5 - 0.5 * Math.cos(now * 0.00085)
          if (u < 0.5) {
            const t = u * 2
            tgtMainColor.lerpColors(chamRoomBase, chamMidBase, t)
            tgtAttColor.lerpColors(chamRoomAtt, chamMidAtt, t)
          } else {
            const t = (u - 0.5) * 2
            tgtMainColor.lerpColors(chamMidBase, chamHotBase, t)
            tgtAttColor.lerpColors(chamMidAtt, chamHotAtt, t)
          }
          if (glowRef.current) {
            chamAura.lerpColors(chamRoomHex, chamHotHex, u)
            const r = Math.round(chamAura.r * 255)
            const g = Math.round(chamAura.g * 255)
            const b = Math.round(chamAura.b * 255)
            glowRef.current.style.setProperty('--aura-rgb', `${r}, ${g}, ${b}`)
          }
        } else {
          computeBaseColor(tc.hex, tgtMainColor)
          setLinearColor(tc.attenuationLinear, tgtAttColor)
          if (glowRef.current) {
            glowRef.current.style.setProperty('--aura-rgb', tc.auraRgb)
          }
        }

        curMainColor.lerp(tgtMainColor, k)
        curAttColor.lerp(tgtAttColor, k)

        const isCol = tc.id === 'colorless' ? 1.0 : 0.0
        backMat.uniforms.uBodyColor.value.copy(curMainColor)
        backMat.uniforms.uAttColor.value.copy(curAttColor)
        backMat.uniforms.uIsColorless.value = lerp(backMat.uniforms.uIsColorless.value, isCol, k)

        frontMat.uniforms.uBodyColor.value.copy(curMainColor)
        frontMat.uniforms.uAttColor.value.copy(curAttColor)
        frontMat.uniforms.uIsColorless.value = lerp(frontMat.uniforms.uIsColorless.value, isCol, k)

        for (const f of flareSprites) {
          const pulse = 0.5 + 0.5 * Math.sin(now * 0.002 + f.phase)
          f.spMat.opacity = 0.42 + Math.pow(pulse, 2.2) * 0.54
          f.sp.scale.setScalar(0.56 + Math.pow(pulse, 2.2) * 0.36)
        }

        // Scroll-linked subtle tilt (works bidirectionally on scroll & scroll-return)
        const rect = section.getBoundingClientRect()
        const vh = window.innerHeight || 900
        const scrollNorm = clamp((vh - rect.top) / (vh + rect.height), 0, 1)
        const targetScrollTilt = (scrollNorm - 0.5) * 0.28
        smoothScrollTilt = lerp(smoothScrollTilt, targetScrollTilt, k)

        if (!dragging) {
          autoSpin += dt * 0.34
          dragRotX = lerp(dragRotX, 0, dt * 1.8)
        }

        switchImpulseRef.current = lerp(switchImpulseRef.current, 0, dt * 6)
        const scalePop = 1 - switchImpulseRef.current * 0.08

        pivot.position.y = Math.sin(now * 0.0014) * 0.04
        pivot.rotation.set(
          0.66 + smoothScrollTilt + dragRotX,
          autoSpin + dragRotY + switchImpulseRef.current * 0.35,
          Math.sin(now * 0.0008) * 0.04,
        )
        pivot.scale.setScalar(scalePop)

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
      canvas.removeEventListener('pointerdown', onPointerDown)
      canvas.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
      shapeMeshes.forEach((grp) => {
        grp.traverse((child) => {
          if (child.isMesh && child.geometry) child.geometry.dispose()
        })
      })
      backMat.dispose()
      frontMat.dispose()
      cubeTex.dispose()
      flareTex.dispose()
      for (const f of flareSprites) f.spMat.dispose()
      renderer.dispose()
    }
  }, [])

  const stepColor = (dir) => {
    setColorIdx((i) => (i + dir + DIAMOND_ATELIER.colors.length) % DIAMOND_ATELIER.colors.length)
  }

  const stepCut = (dir) => {
    setCutIdx((i) => (i + dir + DIAMOND_ATELIER.cuts.length) % DIAMOND_ATELIER.cuts.length)
  }

  const handleExplore = () => {
    const target = document.getElementById('visit')
    if (!target) return
    if (lenisRef?.current) {
      lenisRef.current.scrollTo(target, { duration: 1.5 })
    } else {
      target.scrollIntoView({ behavior: 'smooth' })
    }
  }

  return (
    <section
      id={DIAMOND_ATELIER.id}
      ref={sectionRef}
      className="diamond-atelier"
      aria-label="3D Fancy Color & Cut Diamond Explorer"
      style={{ '--aura-rgb': activeColor.auraRgb }}
    >
      <div className="diamond-atelier__inner">
        {/* LEFT: 3D Orbital Showcase */}
        <Reveal className="diamond-atelier__showcase" variant="scale" delay={80}>
          <div
            ref={glowRef}
            className="diamond-atelier__stage"
            style={{ '--aura-rgb': activeColor.auraRgb }}
          >
            {/* Ambient caustic aura + floor reflection */}
            <div className="diamond-atelier__backlight" aria-hidden="true" />
            <div className="diamond-atelier__floor-reflection" aria-hidden="true" />

            {/* Left Orbital Arc: Diamond Colors */}
            <div ref={leftArcRef} data-lenis-prevent className="diamond-atelier__arc diamond-atelier__arc--left" aria-label="Diamond Colors (scroll to browse)">
              <svg className="diamond-atelier__arc-svg" viewBox="0 0 180 440" aria-hidden="true">
                <defs>
                  <linearGradient id="innerArcL" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="rgba(228,207,157,0.08)" />
                    <stop offset="50%" stopColor="rgba(228,207,157,0.55)" />
                    <stop offset="100%" stopColor="rgba(228,207,157,0.08)" />
                  </linearGradient>
                </defs>
                <path
                  d="M 160.4 68 A 230 230 0 0 0 160.4 372"
                  fill="none"
                  stroke="url(#innerArcL)"
                  strokeWidth="1.2"
                />
                <line x1="73" y1="220" x2="103" y2="220" stroke="rgba(228,207,157,0.9)" strokeWidth="1.3" />
                <circle cx="103" cy="220" r="2.4" fill="rgba(228,207,157,1)" />
              </svg>
              {colorArc.map(({ item, index, offset }) => {
                const isActive = index === colorIdx
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`diamond-atelier__medallion diamond-atelier__medallion--slot${offset + 2}${isActive ? ' is-active' : ''}`}
                    onClick={() => setColorIdx(index)}
                    aria-pressed={isActive}
                    aria-label={`${item.name} (${item.scaleLabel})`}
                    data-cursor
                  >
                    <span className="diamond-atelier__medallion-ring">
                      {thumbs.colors[item.id] ? (
                        <img className="diamond-atelier__thumb" src={thumbs.colors[item.id]} alt="" aria-hidden="true" />
                      ) : (
                        <ColorGemIcon swatch={item.swatch} id={item.id} />
                      )}
                    </span>
                    <span className="diamond-atelier__medallion-label">{item.name}</span>
                  </button>
                )
              })}
            </div>

            {/* Center 3D WebGL Diamond */}
            <div className="diamond-atelier__canvas-wrap">
              <canvas
                ref={canvasRef}
                className={`diamond-atelier__canvas${loaded ? ' is-ready' : ''}`}
              />
              <span className="diamond-atelier__drag-pill" aria-hidden="true">
                Drag to rotate
              </span>
            </div>

            {/* Right Orbital Arc: Diamond Cuts */}
            <div ref={rightArcRef} data-lenis-prevent className="diamond-atelier__arc diamond-atelier__arc--right" aria-label="Diamond Cuts (scroll to browse)">
              <svg className="diamond-atelier__arc-svg" viewBox="0 0 180 440" aria-hidden="true">
                <defs>
                  <linearGradient id="innerArcR" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="rgba(228,207,157,0.08)" />
                    <stop offset="50%" stopColor="rgba(228,207,157,0.55)" />
                    <stop offset="100%" stopColor="rgba(228,207,157,0.08)" />
                  </linearGradient>
                </defs>
                <path
                  d="M 19.6 68 A 230 230 0 0 1 19.6 372"
                  fill="none"
                  stroke="url(#innerArcR)"
                  strokeWidth="1.2"
                />
                <line x1="107" y1="220" x2="77" y2="220" stroke="rgba(228,207,157,0.9)" strokeWidth="1.3" />
                <circle cx="77" cy="220" r="2.4" fill="rgba(228,207,157,1)" />
              </svg>
              {cutArc.map(({ item, index, offset }) => {
                const isActive = index === cutIdx
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`diamond-atelier__medallion diamond-atelier__medallion--slot${offset + 2}${isActive ? ' is-active' : ''}`}
                    onClick={() => setCutIdx(index)}
                    aria-pressed={isActive}
                    aria-label={`${item.name} Cut`}
                    data-cursor
                  >
                    <span className="diamond-atelier__medallion-ring">
                      {thumbs.cuts[item.id] ? (
                        <img className="diamond-atelier__thumb" src={thumbs.cuts[item.id]} alt="" aria-hidden="true" />
                      ) : (
                        <CutIcon id={item.id} />
                      )}
                    </span>
                    <span className="diamond-atelier__medallion-label">{item.name}</span>
                  </button>
                )
              })}
            </div>
          </div>
        </Reveal>

        {/* RIGHT: Editorial Stone Dossier */}
        <div className="diamond-atelier__dossier">
          <Reveal className="eyebrow eyebrow--static" variant="line">
            <span className="eyebrow__line" />
            <span className="eyebrow__text">{activeColor.eyebrow}</span>
          </Reveal>

          <Reveal as="h2" className="diamond-atelier__title" variant="blur" delay={90}>
            <span className="diamond-atelier__title-accent">{activeColor.headlinePrefix}</span>{' '}
            {activeCut.name} Cut Diamond
          </Reveal>

          <Reveal as="p" className="diamond-atelier__desc" variant="rise" delay={150}>
            {activeColor.note} {activeCut.note}
          </Reveal>

          <Reveal className="diamond-atelier__specs" variant="rise" delay={210}>
            <div className="diamond-atelier__spec">
              <svg viewBox="0 0 28 24" className="diamond-atelier__spec-icon" aria-hidden="true">
                <polygon points="6,2 22,2 26,8 14,22 2,8" />
                <path d="M2 8h24M6 2l4 6 4 14 4-14 4-6" />
              </svg>
              <div>
                <span className="diamond-atelier__spec-k">Carat</span>
                <strong className="diamond-atelier__spec-v">{activeColor.carat}</strong>
              </div>
            </div>

            <div className="diamond-atelier__spec">
              <svg viewBox="0 0 28 24" className="diamond-atelier__spec-icon" aria-hidden="true">
                <path d="M14 2l2.2 6.2L22 10l-5.8 1.8L14 18l-2.2-6.2L6 10l5.8-1.8z" />
                <path d="M22.5 14l1 2.8 2.8 1-2.8 1-1 2.8-1-2.8-2.8-1 2.8-1z" />
              </svg>
              <div>
                <span className="diamond-atelier__spec-k">Clarity</span>
                <strong className="diamond-atelier__spec-v">{activeColor.clarity}</strong>
              </div>
            </div>

            <div className="diamond-atelier__spec">
              <svg viewBox="0 0 28 24" className="diamond-atelier__spec-icon" aria-hidden="true">
                <polygon points="6,2 22,2 26,8 14,22 2,8" />
                <path d="M2 8h24M10 8l4 14 4-14" />
              </svg>
              <div>
                <span className="diamond-atelier__spec-k">Cut</span>
                <strong className="diamond-atelier__spec-v">{activeCut.name}</strong>
              </div>
            </div>
          </Reveal>

          <Reveal className="diamond-atelier__actions" variant="rise" delay={260}>
            <button
              type="button"
              className="diamond-atelier__cta"
              onClick={handleExplore}
              data-cursor
            >
              <span>EXPLORE STONE</span>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M4 12h15m-6-6 6 6-6 6" />
              </svg>
            </button>
            <span className="diamond-atelier__hint">Drag diamond to inspect facets</span>
          </Reveal>
        </div>
      </div>
    </section>
  )
}
