import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { DIAMOND_ATELIER } from '../content.js'

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v))
const lerp = (a, b, t) => a + (b - a) * t
const smoothstep = (t) => {
  const x = clamp(t)
  return x * x * (3 - 2 * x)
}

/** Exact razor-sharp studio CubeTexture from DiamondShapesBand. */
function createSharpDiamondCubeMap() {
  const size = 256
  const faces = []
  for (let f = 0; f < 6; f++) {
    const c = document.createElement('canvas')
    c.width = size
    c.height = size
    const ctx = c.getContext('2d')

    ctx.fillStyle = '#020305'
    ctx.fillRect(0, 0, size, size)

    const drawBar = (x, y, w, h, rot, color) => {
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(rot)
      ctx.fillStyle = color
      ctx.fillRect(-w / 2, -h / 2, w, h)
      ctx.restore()
    }

    if (f === 2) {
      drawBar(128, 128, 210, 44, 0.35, '#e8f4ff')
      drawBar(128, 128, 40, 210, -0.25, '#dceeff')
      drawBar(64, 64, 70, 26, 0.8, '#cde6ff')
      drawBar(192, 192, 70, 26, 0.8, '#e8f4ff')
    } else if (f === 3) {
      drawBar(128, 128, 190, 38, -0.4, '#e8f4ff')
      drawBar(70, 175, 110, 28, 0.5, '#d4ebff')
      drawBar(185, 80, 110, 28, 0.5, '#cde6ff')
    } else {
      drawBar(68, 72, 120, 32, -0.35, '#e8f4ff')
      drawBar(188, 96, 34, 130, 0.22, '#d4ebff')
      drawBar(110, 196, 145, 28, 0.18, '#dceeff')
      drawBar(42, 168, 28, 86, -0.5, '#e8f4ff')
    }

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

    vec3 reflDir = reflect(I, N);
    vec3 envRefl = textureCube(uEnvMap, reflDir).rgb;

    vec3 refr1 = sampleDispersed(I, N, 1.0);
    vec3 bounceDir = reflect(normalize(refract(I, N, 1.0 / 2.417) + reflDir * 0.35), -N);
    vec3 envBounce = textureCube(uEnvMap, bounceDir).rgb;

    float cosTheta = clamp(abs(dot(N, V)), 0.0, 1.0);
    float fresnel = 0.172 + (1.0 - 0.172) * pow(1.0 - cosTheta, 3.6);

    vec3 L1 = normalize(vec3(0.45, 0.85, 0.65));
    vec3 L2 = normalize(vec3(-0.65, 0.55, 0.55));
    vec3 L3 = normalize(vec3(0.15, -0.60, 0.80));
    float s1 = pow(max(dot(N, normalize(L1 + V)), 0.0), 160.0);
    float s2 = pow(max(dot(N, normalize(L2 + V)), 0.0), 140.0);
    float s3 = pow(max(dot(N, normalize(L3 + V)), 0.0), 120.0);
    float spec = (s1 + s2 * 0.85 + s3 * 0.75) * 1.55;

    vec3 jewelTint = mix(uBodyColor, uAttColor * 1.45 + uBodyColor * 0.35, 0.5);
    vec3 fireColor = mix(jewelTint, vec3(1.0), uIsColorless);

    if (uIsBack > 0.5) {
      vec3 internalLight = (refr1 * 0.75 + envBounce * 0.85 + envRefl * 0.35);
      vec3 deepCore = fireColor * (0.28 + 0.45 * cosTheta);
      vec3 col = deepCore + internalLight * mix(fireColor * 1.95, vec3(1.15), uIsColorless * 0.85);
      col += vec3(spec * 0.25) * mix(fireColor, vec3(0.75, 0.9, 1.0), 0.35);
      gl_FragColor = vec4(col, 1.0);
    } else {
      vec3 crownBase = fireColor * 0.28;
      vec3 crownBody = refr1 * mix(fireColor * 1.35, vec3(0.65), uIsColorless * 0.9);
      vec3 mirrorFlash = envRefl * (0.10 + fresnel * 0.34) * mix(fireColor * 1.15, vec3(1.0), uIsColorless);
      vec3 specTint = mix(fireColor, vec3(0.78, 0.92, 1.0), 0.35);
      vec3 col = crownBase + crownBody + mirrorFlash + vec3(spec * 0.42) * specTint;
      gl_FragColor = vec4(col, 0.94);
    }
  }
`

/**
 * 360° Photographic Jewellery Studio Environment for realistic sterling silver.
 * Eliminates harsh black voids and chalky plastic look by wrapping the metal in
 * smooth pearl-grey gradients and softbox diffusers from every angle.
 */
function createSilverStudioEnv(pmrem) {
  const envScene = new THREE.Scene()

  // Continuous 360° studio dome (never pure black, so inner ring curves stay silky silver)
  const domeCanvas = document.createElement('canvas')
  domeCanvas.width = 64
  domeCanvas.height = 256
  const dctx = domeCanvas.getContext('2d')
  const dg = dctx.createLinearGradient(0, 0, 0, 256)
  dg.addColorStop(0.0, '#d2d8e2')
  dg.addColorStop(0.28, '#9aa2b0')
  dg.addColorStop(0.52, '#6a7280')
  dg.addColorStop(0.76, '#505764')
  dg.addColorStop(1.0, '#454b56')
  dctx.fillStyle = dg
  dctx.fillRect(0, 0, 64, 256)
  const domeTex = new THREE.CanvasTexture(domeCanvas)
  domeTex.colorSpace = THREE.SRGBColorSpace

  const domeGeo = new THREE.SphereGeometry(24, 32, 24)
  const domeMat = new THREE.MeshBasicMaterial({ map: domeTex, side: THREE.BackSide })
  envScene.add(new THREE.Mesh(domeGeo, domeMat))

  // Softbox diffuser texture with feathered edges
  const boxCanvas = document.createElement('canvas')
  boxCanvas.width = 128
  boxCanvas.height = 128
  const bctx = boxCanvas.getContext('2d')
  const bg = bctx.createRadialGradient(64, 64, 8, 64, 64, 64)
  bg.addColorStop(0.0, 'rgba(255,255,255,1)')
  bg.addColorStop(0.55, 'rgba(244,248,255,0.85)')
  bg.addColorStop(1.0, 'rgba(255,255,255,0)')
  bctx.fillStyle = bg
  bctx.fillRect(0, 0, 128, 128)
  const boxTex = new THREE.CanvasTexture(boxCanvas)
  boxTex.colorSpace = THREE.SRGBColorSpace

  const boxMat = new THREE.MeshBasicMaterial({
    map: boxTex,
    transparent: true,
    side: THREE.DoubleSide,
  })
  const panels = [
    { pos: [0, 12, 6], rot: [Math.PI / 2.4, 0, 0], scale: [18, 10, 1] },
    { pos: [-11, 5, 7], rot: [0.3, 0.85, 0], scale: [11, 14, 1] },
    { pos: [11, 4, 6], rot: [0.25, -0.9, 0], scale: [11, 14, 1] },
    { pos: [0, -10, 6], rot: [-Math.PI / 2.6, 0, 0], scale: [16, 10, 1] },
    { pos: [0, 3, -12], rot: [0, 0, 0], scale: [18, 12, 1] },
  ]
  const panelGeo = new THREE.PlaneGeometry(1, 1)
  for (const p of panels) {
    const m = new THREE.Mesh(panelGeo, boxMat)
    m.position.set(...p.pos)
    m.rotation.set(...p.rot)
    m.scale.set(...p.scale)
    envScene.add(m)
  }

  const envTex = pmrem.fromScene(envScene, 0.025).texture
  domeGeo.dispose()
  domeMat.dispose()
  domeTex.dispose()
  panelGeo.dispose()
  boxMat.dispose()
  boxTex.dispose()
  return envTex
}

const CAUSTIC_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`

const CAUSTIC_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uScroll;
  uniform vec3 uGlowColor;
  uniform vec2 uPointer;
  varying vec2 vUv;

  void main() {
    vec2 uv = vUv - 0.5;
    float breathe = 0.88 + 0.12 * sin(uTime * 0.4 + uScroll * 2.0);
    // Upper-left origin sheen + broad atmospheric jewel ambiance across the frame
    vec2 origin = vec2(-0.36 + uPointer.x * 0.03, 0.42 - uPointer.y * 0.02);
    float dCorner = length((uv - origin) * vec2(0.9, 1.05));
    float dCenter = length(uv * vec2(0.75, 0.95));
    float glow = (exp(-dCorner * dCorner * 5.2) * 0.85 + exp(-dCenter * dCenter * 1.85) * 0.55) * breathe;
    gl_FragColor = vec4(uGlowColor * glow, 1.0);
  }
`

const PARTICLE_VERT = /* glsl */ `
  attribute float aSize;
  attribute float aPhase;
  attribute float aSpeed;
  attribute float aBlur;
  attribute vec3 aColor;

  uniform float uTime;
  uniform float uScroll;
  uniform float uPixelRatio;

  varying float vTwinkle;
  varying float vBlur;
  varying float vPhase;
  varying vec3 vColor;

  void main() {
    vec3 pos = position;
    // Gentle downward-diagonal cascade + smooth scroll parallax
    float drift = uTime * aSpeed * 0.065 + uScroll * 1.35;
    pos.y = 3.2 - mod(3.2 - pos.y + drift, 6.4);
    pos.x = mod(pos.x + drift * 0.28 + 4.4, 8.8) - 4.4;

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPos;

    float dist = max(0.8, -mvPos.z);
    gl_PointSize = clamp(aSize * uPixelRatio * (3.4 / dist), 1.2, 36.0);

    float tw = 0.5 + 0.5 * sin(uTime * (1.1 + aSpeed * 1.4) + aPhase);
    // Fade naturally near the bottom like the reference photo
    float topBias = smoothstep(-2.9, 1.6, pos.y);
    vTwinkle = mix(0.55, 1.0, pow(tw, 1.6)) * mix(0.38, 1.0, topBias);
    vBlur = aBlur;
    vPhase = aPhase;
    vColor = aColor;
  }
`

const PARTICLE_FRAG = /* glsl */ `
  uniform vec3 uFlareTint;
  varying float vTwinkle;
  varying float vBlur;
  varying float vPhase;
  varying vec3 vColor;

  float hash21(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float r = length(uv) * 2.0;
    if (r > 1.0) discard;

    // 1) Pinpoint sharp gold dust (vBlur < 0.15)
    float pinpoint = exp(-r * r * 12.0);

    // 2) Crisp-edged photographic bokeh disc (vBlur 0.15..0.75) with internal glitter grain
    float crispEdge = smoothstep(1.0, 0.88, r);
    float rim = 0.78 + 0.24 * smoothstep(0.55, 0.9, r);
    float cell = hash21(floor(gl_PointCoord * 16.0) + floor(vPhase * 10.0));
    float grain = mix(0.55, 1.25, step(0.45, cell));
    float texturedBokeh = crispEdge * rim * mix(1.0, grain, smoothstep(0.2, 0.55, 1.0 - vBlur));

    // 3) Soft creamy background bokeh (vBlur > 0.75)
    float softBokeh = smoothstep(1.0, 0.45, r) * 0.45;

    float shape = vBlur < 0.15
      ? pinpoint * 1.15
      : vBlur < 0.75
        ? texturedBokeh * mix(0.95, 0.58, vBlur)
        : softBokeh * 0.62;

    vec3 col = mix(vColor, vec3(1.0, 0.96, 0.82), pinpoint * (1.0 - vBlur) * 0.75);
    col *= uFlareTint;
    gl_FragColor = vec4(col * 1.45, shape * vTwinkle);
  }
`

function sampleTrack(keys, p) {
  if (p <= keys[0][0]) return keys[0][1]
  const last = keys[keys.length - 1]
  if (p >= last[0]) return last[1]
  for (let i = 0; i < keys.length - 1; i++) {
    const [p0, v0] = keys[i]
    const [p1, v1] = keys[i + 1]
    if (p >= p0 && p <= p1) {
      const t = smoothstep((p - p0) / Math.max(1e-5, p1 - p0))
      return lerp(v0, v1, t)
    }
  }
  return last[1]
}

function sampleColorTrack(stops, p, out) {
  if (p <= stops[0][0]) return out.copy(stops[0][1])
  const last = stops[stops.length - 1]
  if (p >= last[0]) return out.copy(last[1])
  for (let i = 0; i < stops.length - 1; i++) {
    const [p0, c0] = stops[i]
    const [p1, c1] = stops[i + 1]
    if (p >= p0 && p <= p1) {
      const t = smoothstep((p - p0) / Math.max(1e-5, p1 - p0))
      return out.copy(c0).lerp(c1, t)
    }
  }
  return out.copy(last[1])
}

/**
 * Split merged accent-diamond geometry by connected components (whole intact diamonds)
 * into top-facing halo diamonds (`cy > 0.022`) and static gallery/shank diamonds (`cy <= 0.022`).
 * Classifying per connected component guarantees no diamond is ever split in half.
 */
function splitAccentGeometry(geometry) {
  const nonIdx = geometry.index ? geometry.toNonIndexed() : geometry
  const pos = nonIdx.getAttribute('position')
  const vertCount = pos.count
  const triCount = Math.floor(vertCount / 3)

  // Weld coincident vertices to identify each individual diamond component
  const vMap = new Map()
  const vId = new Int32Array(vertCount)
  let nextV = 0
  for (let i = 0; i < vertCount; i++) {
    const key = `${pos.getX(i).toFixed(5)},${pos.getY(i).toFixed(5)},${pos.getZ(i).toFixed(5)}`
    let id = vMap.get(key)
    if (id === undefined) {
      id = nextV++
      vMap.set(key, id)
    }
    vId[i] = id
  }

  const parent = new Int32Array(nextV)
  for (let i = 0; i < nextV; i++) parent[i] = i
  const find = (x) => {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]]
      x = parent[x]
    }
    return x
  }
  const union = (a, b) => {
    const ra = find(a)
    const rb = find(b)
    if (ra !== rb) parent[rb] = ra
  }

  for (let t = 0; t < triCount; t++) {
    const i = t * 3
    union(vId[i], vId[i + 1])
    union(vId[i + 1], vId[i + 2])
  }

  // Compute centroid Y per connected diamond component
  const compSumY = new Map()
  const compCount = new Map()
  for (let t = 0; t < triCount; t++) {
    const i = t * 3
    const root = find(vId[i])
    const triY = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3
    compSumY.set(root, (compSumY.get(root) || 0) + triY)
    compCount.set(root, (compCount.get(root) || 0) + 1)
  }

  const top = []
  const staticArr = []
  for (let t = 0; t < triCount; t++) {
    const i = t * 3
    const root = find(vId[i])
    const cy = compSumY.get(root) / compCount.get(root)
    const target = cy > 0.022 ? top : staticArr
    target.push(
      pos.getX(i), pos.getY(i), pos.getZ(i),
      pos.getX(i + 1), pos.getY(i + 1), pos.getZ(i + 1),
      pos.getX(i + 2), pos.getY(i + 2), pos.getZ(i + 2),
    )
  }

  const makeGeo = (arr) => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3))
    return g
  }

  if (nonIdx !== geometry) nonIdx.dispose()
  return {
    topGeo: makeGeo(top),
    staticGeo: makeGeo(staticArr),
  }
}

/**
 * Luxury 3D Backdrop Stage for Home (`home-ring-1.glb`)
 *
 * • Deep midnight-sapphire studio backdrop (not flat black).
 * • Exact Fancy Vivid Blue Diamond shader from DiamondShapesBand + DIAMOND_ATELIER,
 *   tuned to eliminate silver washout on crown facets.
 * • Precision Setting: Diamond_Center extends along +Y and stays extended through
 *   the exit transition (retracting smoothly on return scroll).
 */
export default function HeroRings3D({
  progressRef,
  visibleRef,
  ready,
  onProgress,
  onReady,
}) {
  const rootRef = useRef(null)
  const tintRef = useRef(null)
  const canvasRef = useRef(null)
  const readyRef = useRef(ready)
  readyRef.current = ready

  useEffect(() => {
    const rootEl = rootRef.current
    const canvas = canvasRef.current
    if (!rootEl || !canvas) return undefined

    let disposed = false
    let raf = 0

    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.28
    renderer.outputColorSpace = THREE.SRGBColorSpace

    const scene = new THREE.Scene()
    const bgColor = new THREE.Color(0x020814)
    const pmrem = new THREE.PMREMGenerator(renderer)
    const envTex = createSilverStudioEnv(pmrem)
    scene.environment = envTex

    const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 100)
    camera.position.set(0, 0.18, 4.15)

    // ── Chiaroscuro Studio Lighting Rig ────────────────────────
    const keyLight = new THREE.DirectionalLight(0xfffaf4, 3.6)
    keyLight.position.set(-3.2, 5.2, 4.2)
    scene.add(keyLight)

    const rimLight = new THREE.DirectionalLight(0xdcebff, 3.4)
    rimLight.position.set(3.8, 3.6, -3.6)
    scene.add(rimLight)

    const bladeLight = new THREE.SpotLight(0xffffff, 4.2, 14, Math.PI / 7, 0.65, 1.2)
    bladeLight.position.set(-3.5, 4.5, 3.0)
    scene.add(bladeLight)
    scene.add(bladeLight.target)

    // ── Realistic Multi-Depth Glitter & Lens Bokeh Particles ───
    const particleCount = 520
    const pPos = new Float32Array(particleCount * 3)
    const pSize = new Float32Array(particleCount)
    const pPhase = new Float32Array(particleCount)
    const pSpeed = new Float32Array(particleCount)
    const pBlur = new Float32Array(particleCount)
    const pColor = new Float32Array(particleCount * 3)

    const palette = [
      new THREE.Color(0xc88a32), // rich amber-bronze gold
      new THREE.Color(0xebb452), // warm honey gold
      new THREE.Color(0xffe7aa), // bright champagne gold
      new THREE.Color(0xfff6d8), // warm ivory-gold highlight
    ]

    for (let i = 0; i < particleCount; i++) {
      // Bias cascade denser toward upper-left & top like the reference photo
      const u = Math.random()
      const v = Math.random()
      pPos[i * 3] = (Math.pow(u, 1.45) - 0.48) * 8.6
      pPos[i * 3 + 1] = (1.0 - Math.pow(v, 1.55)) * 6.4 - 3.2
      const layer = Math.random()
      let blur
      let size
      let z
      if (layer < 0.5) {
        // Tiny sharp gold specks
        blur = 0.04 + Math.random() * 0.08
        size = 2.5 + Math.random() * 4.5
        z = -3.6 + Math.random() * 3.0
      } else if (layer < 0.88) {
        // Smaller crisp-edged & glitter-textured circular bokeh flares
        blur = 0.22 + Math.random() * 0.42
        size = 9 + Math.random() * 13
        z = -4.5 + Math.random() * 3.5
      } else {
        // Soft creamy background bokeh
        blur = 0.8 + Math.random() * 0.2
        size = 16 + Math.random() * 18
        z = -5.2 + Math.random() * 4.5
      }
      pPos[i * 3 + 2] = z
      pSize[i] = size
      pBlur[i] = blur
      pPhase[i] = Math.random() * Math.PI * 2
      pSpeed[i] = 0.45 + Math.random() * 0.95

      const col = palette[Math.floor(Math.random() * palette.length)]
      pColor[i * 3] = col.r
      pColor[i * 3 + 1] = col.g
      pColor[i * 3 + 2] = col.b
    }

    const particleGeo = new THREE.BufferGeometry()
    particleGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3))
    particleGeo.setAttribute('aSize', new THREE.BufferAttribute(pSize, 1))
    particleGeo.setAttribute('aPhase', new THREE.BufferAttribute(pPhase, 1))
    particleGeo.setAttribute('aSpeed', new THREE.BufferAttribute(pSpeed, 1))
    particleGeo.setAttribute('aBlur', new THREE.BufferAttribute(pBlur, 1))
    particleGeo.setAttribute('aColor', new THREE.BufferAttribute(pColor, 3))

    const particleMat = new THREE.ShaderMaterial({
      vertexShader: PARTICLE_VERT,
      fragmentShader: PARTICLE_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uScroll: { value: 0 },
        uFlareTint: { value: new THREE.Color(1, 0.98, 0.94) },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      },
    })
    const glitterParticles = new THREE.Points(particleGeo, particleMat)
    glitterParticles.renderOrder = -1
    scene.add(glitterParticles)

    // ── Flowing Golden Caustic Light-Waves (Screen-Space Behind Ring) ──
    const causticGeo = new THREE.PlaneGeometry(2, 2)
    const causticMat = new THREE.ShaderMaterial({
      vertexShader: CAUSTIC_VERT,
      fragmentShader: CAUSTIC_FRAG,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uScroll: { value: 0 },
        uGlowColor: { value: new THREE.Color(0.03, 0.095, 0.2) },
        uPointer: { value: new THREE.Vector2(0, 0) },
      },
    })
    const causticMesh = new THREE.Mesh(causticGeo, causticMat)
    causticMesh.renderOrder = -2
    causticMesh.frustumCulled = false
    scene.add(causticMesh)

    // ── 4-Stage Fancy Diamond Color Progression (Blue -> Green -> Pink -> Red) ──
    const cubeTex = createSharpDiamondCubeMap()
    const getSpec = (id) =>
      DIAMOND_ATELIER.colors.find((c) => c.id === id) || DIAMOND_ATELIER.colors[0]
    const specToColors = (spec) => ({
      body: new THREE.Color(spec.hex),
      att: new THREE.Color().setRGB(
        spec.attenuationLinear[0],
        spec.attenuationLinear[1],
        spec.attenuationLinear[2],
      ),
    })

    const blueC = specToColors(getSpec('blue'))
    const greenC = specToColors(getSpec('green'))
    const pinkC = specToColors(getSpec('pink'))
    const redC = specToColors(getSpec('red'))

    const bodyStops = [
      [0.0, blueC.body],
      [0.18, blueC.body],
      [0.36, greenC.body],
      [0.54, pinkC.body],
      [0.74, redC.body],
    ]
    const attStops = [
      [0.0, blueC.att],
      [0.18, blueC.att],
      [0.36, greenC.att],
      [0.54, pinkC.att],
      [0.74, redC.att],
    ]
    const bgStops = [
      [0.0, new THREE.Color(0x0d3b7a)],
      [0.18, new THREE.Color(0x0d3b7a)],
      [0.36, new THREE.Color(0x0c5432)],
      [0.54, new THREE.Color(0x7c184c)],
      [0.74, new THREE.Color(0x6e0d20)],
    ]
    const glowStops = [
      [0.0, new THREE.Color(0.06, 0.18, 0.38)],
      [0.18, new THREE.Color(0.06, 0.18, 0.38)],
      [0.36, new THREE.Color(0.05, 0.28, 0.15)],
      [0.54, new THREE.Color(0.32, 0.06, 0.19)],
      [0.74, new THREE.Color(0.28, 0.03, 0.06)],
    ]
    const flareTintStops = [
      [0.0, new THREE.Color(1.0, 0.98, 0.94)],
      [0.18, new THREE.Color(1.0, 0.98, 0.94)],
      [0.36, new THREE.Color(0.92, 1.04, 0.94)],
      [0.54, new THREE.Color(1.08, 0.88, 0.96)],
      [0.74, new THREE.Color(1.08, 0.84, 0.82)],
    ]

    const bodyColor = blueC.body.clone()
    const attColor = blueC.att.clone()

    const backDiamondMat = new THREE.ShaderMaterial({
      vertexShader: DIAMOND_VERT,
      fragmentShader: DIAMOND_FRAG,
      side: THREE.BackSide,
      uniforms: {
        uEnvMap: { value: cubeTex },
        uBodyColor: { value: bodyColor },
        uAttColor: { value: attColor },
        uIsBack: { value: 1.0 },
        uIsColorless: { value: 0.0 },
      },
    })

    const frontDiamondMat = new THREE.ShaderMaterial({
      vertexShader: DIAMOND_VERT,
      fragmentShader: DIAMOND_FRAG,
      side: THREE.FrontSide,
      transparent: true,
      blending: THREE.NormalBlending,
      depthWrite: true,
      uniforms: {
        uEnvMap: { value: cubeTex },
        uBodyColor: { value: bodyColor },
        uAttColor: { value: attColor },
        uIsBack: { value: 0.0 },
        uIsColorless: { value: 0.0 },
      },
    })

    const silverMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0xd8dde6),
      metalness: 1.0,
      roughness: 0.045,
      clearcoat: 0.4,
      clearcoatRoughness: 0.03,
      envMapIntensity: 1.28,
      side: THREE.DoubleSide,
    })

    // ── Stage Group (Ring + Diamond Box share X / Rotation frame) ──
    const stageGroup = new THREE.Group()
    stageGroup.position.set(0, -0.04, 0)
    scene.add(stageGroup)

    const pivot = new THREE.Group()
    stageGroup.add(pivot)

    const boxGroup = new THREE.Group()
    boxGroup.visible = false
    stageGroup.add(boxGroup)

    let centerDiamondMesh = null
    let centerBaseY = 0
    let accentTopMesh = null
    let accentTopBaseY = 0
    let boxLidPivot = null
    const splitGeos = []

    const loader = new GLTFLoader()
    const modelUrl = `${import.meta.env.BASE_URL}videos/home-ring-1.glb`
    const boxUrl = `${import.meta.env.BASE_URL}videos/Diamond-Box.glb`

    loader.load(boxUrl, (gltf) => {
      if (disposed) return
      const boxRoot = gltf.scene
      boxRoot.scale.setScalar(0.017)
      boxRoot.traverse((obj) => {
        if (obj.name === 'Box_Lid_Pivot') {
          boxLidPivot = obj
          boxLidPivot.rotation.x = -1.8326
        }
        if (obj.isMesh && obj.material) {
          const mat = obj.material
          if (mat.name === 'Navy_Velvet') {
            // Preserve embedded #0A1D3E baseColorTexture, 512px normalMap, roughness 0.85, and KHR_materials_sheen
            mat.color.setHex(0xffffff)
            mat.roughness = 0.85
            mat.envMapIntensity = 0.25
          } else {
            mat.envMapIntensity = 1.15
          }
          mat.needsUpdate = true
          obj.castShadow = true
          obj.receiveShadow = true
        }
      })
      boxGroup.add(boxRoot)
    })

    loader.load(
      modelUrl,
      (gltf) => {
        if (disposed) return
        const root = gltf.scene

        const box = new THREE.Box3().setFromObject(root)
        const size = new THREE.Vector3()
        const center = new THREE.Vector3()
        box.getSize(size)
        box.getCenter(center)
        const maxDim = Math.max(size.x, size.y, size.z) || 1
        const scale = 1.38 / maxDim
        root.scale.setScalar(scale)
        root.position.sub(center.multiplyScalar(scale))

        const gemMeshes = []
        let accentSrcObj = null
        root.traverse((obj) => {
          if (!obj.isMesh || !obj.material) return
          const name = `${obj.name || ''}`.toLowerCase()
          const matName = `${obj.material?.name || ''}`.toLowerCase()
          const isGem =
            name.includes('diamond') ||
            matName.includes('diamond') ||
            name.includes('gem') ||
            name.includes('stone')

          if (isGem) {
            if (name.includes('diamonds_accent')) {
              accentSrcObj = obj
            } else {
              gemMeshes.push(obj)
              if (name.includes('diamond_center')) {
                centerDiamondMesh = obj
                centerBaseY = obj.position.y
              }
            }
          } else {
            obj.material = silverMat
            obj.renderOrder = 0
          }
        })

        if (accentSrcObj && accentSrcObj.parent) {
          const { topGeo, staticGeo } = splitAccentGeometry(accentSrcObj.geometry)
          splitGeos.push(topGeo, staticGeo)

          const makeAccentPart = (geo) => {
            const m = new THREE.Mesh(geo, backDiamondMat)
            m.position.copy(accentSrcObj.position)
            m.rotation.copy(accentSrcObj.rotation)
            m.scale.copy(accentSrcObj.scale)
            m.renderOrder = 1
            const ov = new THREE.Mesh(geo, frontDiamondMat)
            ov.renderOrder = 2
            ov.raycast = () => {}
            m.add(ov)
            return m
          }

          accentTopMesh = makeAccentPart(topGeo)
          accentTopBaseY = accentTopMesh.position.y
          const accentStaticMesh = makeAccentPart(staticGeo)

          const parent = accentSrcObj.parent
          parent.add(accentTopMesh, accentStaticMesh)
          parent.remove(accentSrcObj)
        }

        for (const gem of gemMeshes) {
          gem.material = backDiamondMat
          gem.renderOrder = 1
          const overlay = new THREE.Mesh(gem.geometry, frontDiamondMat)
          overlay.renderOrder = 2
          overlay.raycast = () => {}
          gem.add(overlay)
        }

        pivot.add(root)
        onProgress?.(1)
        onReady?.()
      },
      (evt) => {
        if (disposed) return
        if (evt.lengthComputable && evt.total > 0) {
          onProgress?.(clamp(evt.loaded / evt.total))
        }
      },
      () => {
        if (disposed) return
        onProgress?.(1)
        onReady?.()
      },
    )

    // ── Resize ─────────────────────────────────────────────────
    const resize = () => {
      const rect = rootEl.getBoundingClientRect()
      const w = Math.max(1, rect.width)
      const h = Math.max(1, rect.height)
      renderer.setSize(w, h, false)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
    }
    resize()
    window.addEventListener('resize', resize)

    // ── Subtle Pointer Parallax ────────────────────────────────
    const pointer = { tx: 0, ty: 0, cx: 0, cy: 0 }
    const onPointerMove = (e) => {
      pointer.tx = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2
      pointer.ty = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2
    }
    window.addEventListener('pointermove', onPointerMove, { passive: true })

    // ── Explode -> Macro Diamond -> Settle into Diamond Box -> Box Closes before next section (0.75) ──
    const posXKeys = [
      [0.0, 0.0],
      [0.16, 0.56],
      [0.30, 0.32],
      [0.45, -0.32],
      [0.58, 0.0],
      [1.0, 0.0],
    ]
    const liftKeys = [
      [0.0, 0.0],
      [0.05, 0.0],
      [0.16, 0.0044],
      [0.24, 0.0115],
      [0.46, 0.0115],
      [0.58, 0.0],
      [1.0, 0.0],
    ]
    const accentLiftKeys = [
      [0.0, 0.0],
      [0.05, 0.0],
      [0.16, 0.0044],
      [0.24, 0.0],
      [1.0, 0.0],
    ]
    const camYKeys = [
      [0.0, 0.02],
      [0.16, 0.14],
      [0.24, 1.04],
      [0.46, 1.04],
      [0.60, 0.12],
      [1.0, 0.12],
    ]
    const camZKeys = [
      [0.0, 4.15],
      [0.16, 4.35],
      [0.24, 1.75],
      [0.46, 1.75],
      [0.60, 4.35],
      [1.0, 4.35],
    ]
    const lookYKeys = [
      [0.0, -0.02],
      [0.16, 0.06],
      [0.24, 0.94],
      [0.46, 0.94],
      [0.60, -0.12],
      [1.0, -0.12],
    ]
    const rotXKeys = [
      [0.0, 0.36],
      [0.16, 0.42],
      [0.46, 0.42],
      [0.60, 0.34],
      [1.0, 0.34],
    ]
    // Two clean 360-degree spins during macro close-up (no shaking)
    const rotYKeys = [
      [0.0, -0.35],
      [0.18, 0.0],
      [0.32, Math.PI * 2],
      [0.46, Math.PI * 4],
      [0.60, Math.PI * 4 - 0.32],
      [1.0, Math.PI * 4 - 0.32],
    ]
    // Compact Diamond Box rises from bottom (0.48 -> 0.62), ring & box scaled down cleanly, lid closes (0.63 -> 0.75)
    const boxYKeys = [
      [0.0, -4.8],
      [0.48, -4.8],
      [0.62, -0.42],
      [1.0, -0.42],
    ]
    const ringSettleYKeys = [
      [0.0, 0.0],
      [0.50, 0.0],
      [0.63, -0.03],
      [1.0, -0.03],
    ]
    const ringBoxScaleKeys = [
      [0.0, 1.0],
      [0.50, 1.0],
      [0.63, 0.4],
      [1.0, 0.4],
    ]
    const lidRotXKeys = [
      [0.0, -1.8326],
      [0.63, -1.8326],
      [0.75, 0.0],
      [1.0, 0.0],
    ]

    let smoothP = clamp(progressRef?.current ?? 0)
    let entryEase = 0
    let lastTime = performance.now()
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    const animate = (now) => {
      if (disposed) return
      raf = requestAnimationFrame(animate)

      const dt = Math.min(0.05, (now - lastTime) / 1000) || 0.016
      lastTime = now

      if (visibleRef && !visibleRef.current && readyRef.current) return

      const targetP = clamp(progressRef?.current ?? 0)
      const damp = reduced ? 1 : 1 - Math.pow(1 - 0.14, dt * 60)
      smoothP += (targetP - smoothP) * damp
      if (Math.abs(targetP - smoothP) < 0.0001) smoothP = targetP

      const entryTarget = readyRef.current ? 1 : 0.2
      entryEase += (entryTarget - entryEase) * (1 - Math.pow(1 - 0.06, dt * 60))

      pointer.cx += (pointer.tx - pointer.cx) * 0.05
      pointer.cy += (pointer.ty - pointer.cy) * 0.05

      const mobile = window.innerWidth <= 768
      const xSpread = mobile ? 0.36 : 1.0
      const targetX = sampleTrack(posXKeys, smoothP) * xSpread

      camera.position.set(
        targetX * 0.45 + pointer.cx * 0.08,
        sampleTrack(camYKeys, smoothP) - pointer.cy * 0.05,
        sampleTrack(camZKeys, smoothP) * (mobile ? 1.24 : 1.0) + (1 - entryEase) * 0.7,
      )
      camera.lookAt(targetX * 0.65, sampleTrack(lookYKeys, smoothP), 0)

      const lift = sampleTrack(liftKeys, smoothP)
      const explodeEase = clamp(lift / 0.0115)
      stageGroup.position.set(targetX, (mobile ? 0.02 : -0.04) - explodeEase * 0.18, 0)
      stageGroup.scale.setScalar((mobile ? 0.82 : 1.0) * (0.88 + 0.12 * entryEase))
      stageGroup.rotation.set(
        sampleTrack(rotXKeys, smoothP) + pointer.cy * 0.03,
        sampleTrack(rotYKeys, smoothP) + pointer.cx * 0.05,
        0,
      )

      pivot.position.y = sampleTrack(ringSettleYKeys, smoothP)
      pivot.scale.setScalar(sampleTrack(ringBoxScaleKeys, smoothP))

      boxGroup.visible = smoothP >= 0.47
      boxGroup.position.y = sampleTrack(boxYKeys, smoothP)
      if (boxLidPivot) {
        boxLidPivot.rotation.x = sampleTrack(lidRotXKeys, smoothP)
      }

      // Top-facing halo diamonds lift intact during initial explode, then return to settled before macro
      // while gallery & side-band shank diamonds remain seated in the ring metal
      const accentLift = sampleTrack(accentLiftKeys, smoothP)
      if (centerDiamondMesh) {
        centerDiamondMesh.position.y = centerBaseY + lift
      }
      if (accentTopMesh) {
        accentTopMesh.position.y = accentTopBaseY + accentLift * 0.45
      }

      const bladeX = lerp(-3.6, 3.6, smoothP) + pointer.cx * 0.85
      const bladeY = 4.6 - pointer.cy * 0.55
      bladeLight.position.set(bladeX, bladeY, 3.2)
      bladeLight.target.position.set(lerp(-0.3, 0.4, smoothP), 0.15, 0)

      keyLight.position.set(lerp(-2.8, 3.4, smoothP) + pointer.cx * 0.6, 5.2, 3.8)
      rimLight.position.set(lerp(3.6, -3.6, smoothP), 3.4, -3.6)

      // Smoothly morph diamond & background tint across Blue -> Green -> Pink -> Red
      sampleColorTrack(bodyStops, smoothP, bodyColor)
      sampleColorTrack(attStops, smoothP, attColor)
      sampleColorTrack(bgStops, smoothP, bgColor)
      if (tintRef.current) {
        const hex = `#${bgColor.getHexString()}`
        tintRef.current.style.background = `radial-gradient(ellipse at 50% 45%, ${hex} 0%, #050508 100%)`
      }
      sampleColorTrack(glowStops, smoothP, causticMat.uniforms.uGlowColor.value)
      sampleColorTrack(flareTintStops, smoothP, particleMat.uniforms.uFlareTint.value)

      causticMat.uniforms.uTime.value = reduced ? 0 : now * 0.001
      causticMat.uniforms.uScroll.value = smoothP
      causticMat.uniforms.uPointer.value.set(pointer.cx, pointer.cy)

      particleMat.uniforms.uTime.value = reduced ? 0 : now * 0.001
      particleMat.uniforms.uScroll.value = smoothP
      glitterParticles.rotation.y = pointer.cx * 0.05

      renderer.render(scene, camera)
    }

    raf = requestAnimationFrame(animate)

    return () => {
      disposed = true
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', resize)
      window.removeEventListener('pointermove', onPointerMove)
      for (const g of splitGeos) g.dispose()
      causticGeo.dispose()
      causticMat.dispose()
      particleGeo.dispose()
      particleMat.dispose()
      cubeTex.dispose()
      backDiamondMat.dispose()
      frontDiamondMat.dispose()
      silverMat.dispose()
      envTex.dispose()
      pmrem.dispose()
      renderer.dispose()
    }
  }, [progressRef, visibleRef, onProgress, onReady])

  return (
    <div className="hero3d" ref={rootRef} aria-hidden="true">
      <img
        src={`${import.meta.env.BASE_URL}hero-backdrop.jpg`}
        alt=""
        className="hero3d__bg-img"
      />
      <div className="hero3d__tint" ref={tintRef} />
      <canvas className="hero3d__canvas" ref={canvasRef} />
    </div>
  )
}
