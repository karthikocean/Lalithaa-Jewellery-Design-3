import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'

const clamp = (v, min, max) => Math.max(min, Math.min(max, v))

/**
 * 360° Luxury Jewellery Studio Environment for PBR metals & gemstones.
 */
function createProductStudioEnv() {
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = 512
  const ctx = c.getContext('2d')

  const base = ctx.createLinearGradient(0, 0, 0, 512)
  base.addColorStop(0.0, '#2a2b34')
  base.addColorStop(0.28, '#5a5c68')
  base.addColorStop(0.5, '#1e1f26')
  base.addColorStop(0.76, '#48443c')
  base.addColorStop(1.0, '#18181f')
  ctx.fillStyle = base
  ctx.fillRect(0, 0, 1024, 512)

  // Overhead warm-white softbox
  const topBox = ctx.createRadialGradient(512, 72, 10, 512, 72, 320)
  topBox.addColorStop(0.0, 'rgba(255, 252, 245, 1.0)')
  topBox.addColorStop(0.4, 'rgba(255, 246, 232, 0.7)')
  topBox.addColorStop(1.0, 'rgba(255, 246, 232, 0.0)')
  ctx.fillStyle = topBox
  ctx.fillRect(140, 0, 744, 340)

  // Left cool diamond key strip
  const leftStrip = ctx.createLinearGradient(110, 60, 290, 400)
  leftStrip.addColorStop(0.0, 'rgba(240, 248, 255, 0.0)')
  leftStrip.addColorStop(0.35, 'rgba(240, 248, 255, 0.95)')
  leftStrip.addColorStop(0.65, 'rgba(255, 255, 255, 0.85)')
  leftStrip.addColorStop(1.0, 'rgba(240, 248, 255, 0.0)')
  ctx.fillStyle = leftStrip
  ctx.fillRect(110, 60, 180, 340)

  // Right warm champagne gold bounce
  const rightStrip = ctx.createLinearGradient(730, 80, 910, 410)
  rightStrip.addColorStop(0.0, 'rgba(245, 224, 185, 0.0)')
  rightStrip.addColorStop(0.4, 'rgba(245, 224, 185, 0.88)')
  rightStrip.addColorStop(0.7, 'rgba(255, 238, 210, 0.78)')
  rightStrip.addColorStop(1.0, 'rgba(245, 224, 185, 0.0)')
  ctx.fillStyle = rightStrip
  ctx.fillRect(730, 80, 180, 330)

  const tex = new THREE.CanvasTexture(c)
  tex.mapping = THREE.EquirectangularReflectionMapping
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/**
 * High-contrast studio facet cubemap matching DiamondShapesBand / HeroRings3D.
 */
function createSharpDiamondCubeMap() {
  const size = 256
  const faces = []
  for (let f = 0; f < 6; f++) {
    const c = document.createElement('canvas')
    c.width = size
    c.height = size
    const ctx = c.getContext('2d')
    ctx.fillStyle = '#06070c'
    ctx.fillRect(0, 0, size, size)

    if (f === 2) {
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(28, 28, 200, 72)
      ctx.fillRect(28, 156, 200, 72)
    } else if (f === 0 || f === 1) {
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(24, 24, 62, 208)
      ctx.fillStyle = '#d4e9ff'
      ctx.fillRect(156, 54, 48, 148)
    } else if (f === 4 || f === 5) {
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(76, 18, 104, 118)
      ctx.fillStyle = '#fff0da'
      ctx.fillRect(28, 166, 200, 32)
    } else {
      ctx.fillStyle = '#282d3d'
      ctx.fillRect(48, 48, 160, 160)
    }

    for (let i = 0; i < 18; i++) {
      const x = ((i * 73 + f * 41) % (size - 28)) + 14
      const y = ((i * 119 + f * 67) % (size - 28)) + 14
      const r = 3 + ((i + f) % 6) * 2
      const g = ctx.createRadialGradient(x, y, 0, x, y, r)
      g.addColorStop(0, 'rgba(255,255,255,1)')
      g.addColorStop(0.5, 'rgba(220,242,255,0.65)')
      g.addColorStop(1, 'rgba(255,255,255,0)')
      ctx.fillStyle = g
      ctx.fillRect(x - r, y - r, r * 2, r * 2)
    }
    faces.push(c)
  }
  const cube = new THREE.CubeTexture(faces)
  cube.needsUpdate = true
  return cube
}

let sharedDiamondCube = null
function getSharedDiamondCube() {
  if (!sharedDiamondCube) sharedDiamondCube = createSharpDiamondCubeMap()
  return sharedDiamondCube
}

/**
 * Enhances the main green diamond on product-glb-1.glb so it renders with
 * the website's faceted emerald-green diamond brilliance (#0e6e3e / #36c278).
 */
function applyRealisticGreenDiamondShader(mat) {
  if (mat.userData.__greenDiamondPatched) return
  mat.userData.__greenDiamondPatched = true
  const cube = getSharedDiamondCube()

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uDiamondCube = { value: cube }

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vDWorldPos;
        varying vec3 vDWorldNorm;`,
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vec4 dWp = modelMatrix * vec4(transformed, 1.0);
        vDWorldPos = dWp.xyz;
        vDWorldNorm = normalize(mat3(modelMatrix) * objectNormal);`,
      )

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform samplerCube uDiamondCube;
        varying vec3 vDWorldPos;
        varying vec3 vDWorldNorm;`,
      )
      .replace(
        '#include <dithering_fragment>',
        `#include <dithering_fragment>
        // Detect baked dark-green main gemstone in baseColorTexture
        float gDom = diffuseColor.g - max(diffuseColor.r, diffuseColor.b);
        float greenMask = smoothstep(0.018, 0.055, gDom) * step(diffuseColor.r, 0.28);
        if (greenMask > 0.01) {
          vec3 N = normalize(vDWorldNorm);
          if (!gl_FrontFacing) N = -N;
          vec3 V = normalize(cameraPosition - vDWorldPos);
          float ndv = clamp(dot(N, V), 0.0, 1.0);

          // Schlick Fresnel for diamond (IOR 2.417 -> F0 ~ 0.17)
          float fresnel = 0.17 + 0.83 * pow(1.0 - ndv, 4.0);

          vec3 reflDir = reflect(-V, N);
          vec3 envRefl = textureCube(uDiamondCube, reflDir).rgb;

          // Dispersive internal refraction rays
          vec3 refrR = refract(-V, N, 1.0 / 2.39);
          vec3 refrG = refract(-V, N, 1.0 / 2.42);
          vec3 refrB = refract(-V, N, 1.0 / 2.46);
          if (length(refrG) < 0.001) refrG = reflect(-V, -N);
          if (length(refrR) < 0.001) refrR = refrG;
          if (length(refrB) < 0.001) refrB = refrG;

          vec3 bounceDir = normalize(reflect(refrG, -N) + vec3(0.0, 0.25, 0.0));
          vec3 fireSample = vec3(
            textureCube(uDiamondCube, refrR).r,
            textureCube(uDiamondCube, refrG).g,
            textureCube(uDiamondCube, refrB).b
          );
          vec3 internalBounce = textureCube(uDiamondCube, bounceDir).rgb;

          // Exact website Green Diamond palette (#0e6e3e body, #36c278 fire)
          vec3 bodyCol = vec3(0.055, 0.431, 0.243);
          vec3 attCol  = vec3(0.212, 0.761, 0.471);

          vec3 internalLight = mix(bodyCol * 0.65, attCol * 1.45, clamp(fireSample * 0.72 + internalBounce * 0.55, 0.0, 1.0));
          vec3 facetGlint = pow(max(envRefl, vec3(0.0)), vec3(1.8)) * (0.45 + 1.15 * fresnel);
          vec3 emeraldDiamond = internalLight * 0.92 + envRefl * (0.28 + 0.62 * fresnel) + facetGlint * 0.58;

          // Crisp pavilion/table star sparkle
          float star = pow(clamp(max(envRefl.r, max(envRefl.g, envRefl.b)), 0.0, 1.0), 4.0);
          emeraldDiamond += vec3(0.75, 1.0, 0.88) * star * 0.42;

          gl_FragColor.rgb = mix(gl_FragColor.rgb, emeraldDiamond, greenMask);
        }`,
      )
  }
  mat.needsUpdate = true
}

export function setupProductScene(renderer) {
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.28

  const scene = new THREE.Scene()
  const envTex = createProductStudioEnv()
  const pmrem = new THREE.PMREMGenerator(renderer)
  const envRT = pmrem.fromEquirectangular(envTex)
  scene.environment = envRT.texture

  scene.add(new THREE.AmbientLight(0xf6f0e6, 0.85))

  const keyLight = new THREE.DirectionalLight(0xfff8ee, 2.4)
  keyLight.position.set(3.2, 4.4, 3.6)
  scene.add(keyLight)

  const rimLight = new THREE.DirectionalLight(0xdceaff, 1.9)
  rimLight.position.set(-3.4, 2.8, -3.2)
  scene.add(rimLight)

  const goldFill = new THREE.PointLight(0xe6c896, 1.7, 12)
  goldFill.position.set(2.4, -1.6, 2.6)
  scene.add(goldFill)

  return {
    scene,
    disposeEnv: () => {
      envTex.dispose()
      envRT.dispose()
      pmrem.dispose()
    },
  }
}

function prepareProductRoot(root, glbPath) {
  const box = new THREE.Box3().setFromObject(root)
  const size = new THREE.Vector3()
  const center = new THREE.Vector3()
  box.getSize(size)
  box.getCenter(center)
  const maxDim = Math.max(size.x, size.y, size.z) || 1
  const scale = 1.65 / maxDim
  root.scale.setScalar(scale)
  root.position.sub(center.multiplyScalar(scale))

  const isGreenRing = glbPath.includes('product-glb-1') || glbPath.includes('product-glb-3')
  root.traverse((obj) => {
    if (!obj.isMesh || !obj.material) return
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material]
    for (const mat of mats) {
      mat.envMapIntensity = 1.75
      if (isGreenRing) applyRealisticGreenDiamondShader(mat)
      mat.needsUpdate = true
    }
  })
}

// ── Shared GLTF & Thumbnail Cache (loads each GLB only once) ───────────────
const gltfCache = new Map()
const sharedLoader = new GLTFLoader()

export function loadProductGltf(glbPath) {
  if (gltfCache.has(glbPath)) return gltfCache.get(glbPath)
  const url = `${import.meta.env.BASE_URL}${glbPath}`
  const promise = new Promise((resolve, reject) => {
    sharedLoader.load(
      url,
      (gltf) => {
        prepareProductRoot(gltf.scene, glbPath)
        resolve(gltf.scene)
      },
      undefined,
      (err) => {
        gltfCache.delete(glbPath)
        reject(err)
      },
    )
  })
  gltfCache.set(glbPath, promise)
  return promise
}

const thumbCache = new Map()
const thumbListeners = new Map()
let thumbQueue = Promise.resolve()

function renderGlbThumbnail(glbPath) {
  if (thumbCache.has(glbPath)) return Promise.resolve(thumbCache.get(glbPath))
  if (thumbListeners.has(glbPath)) return thumbListeners.get(glbPath)

  const job = thumbQueue.then(async () => {
    let root
    try {
      root = await loadProductGltf(glbPath)
    } catch {
      return null
    }

    const size = 512
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size

    let renderer
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: true,
        preserveDrawingBuffer: true,
      })
    } catch {
      return null
    }

    renderer.setSize(size, size, false)
    const { scene, disposeEnv } = setupProductScene(renderer)
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 50)
    camera.position.set(0, 0.25, 3.6)
    camera.lookAt(0, 0, 0)

    const pivot = new THREE.Group()
    pivot.rotation.set(0.22, -0.35, 0)
    pivot.add(root)
    scene.add(pivot)

    renderer.render(scene, camera)
    const dataUrl = canvas.toDataURL('image/webp', 0.92)
    thumbCache.set(glbPath, dataUrl)

    pivot.remove(root)
    disposeEnv()
    renderer.dispose()
    return dataUrl
  })

  thumbQueue = job.catch(() => {})
  thumbListeners.set(glbPath, job)
  return job
}

export function useGlbThumbnail(glbPath, enabled = true) {
  const [src, setSrc] = useState(() => (glbPath ? thumbCache.get(glbPath) || null : null))

  useEffect(() => {
    if (!glbPath || !enabled) return
    if (thumbCache.has(glbPath)) {
      setSrc(thumbCache.get(glbPath))
      return
    }
    let cancelled = false
    renderGlbThumbnail(glbPath).then((url) => {
      if (!cancelled && url) setSrc(url)
    })
    return () => {
      cancelled = true
    }
  }, [glbPath, enabled])

  return src
}

export default function Product360Viewer({ glbPath, zoom = 1 }) {
  const wrapRef = useRef(null)
  const canvasRef = useRef(null)
  const zoomRef = useRef(zoom)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    zoomRef.current = zoom
  }, [zoom])

  useEffect(() => {
    const wrap = wrapRef.current
    const canvas = canvasRef.current
    if (!wrap || !canvas || !glbPath) return

    let disposed = false
    let raf = 0
    setLoading(true)

    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))

    const { scene, disposeEnv } = setupProductScene(renderer)
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 50)
    camera.position.set(0, 0.25, 3.6)

    const pivot = new THREE.Group()
    scene.add(pivot)

    let attachedRoot = null
    loadProductGltf(glbPath)
      .then((root) => {
        if (disposed) return
        attachedRoot = root
        pivot.add(root)
        setLoading(false)
      })
      .catch(() => {
        if (!disposed) setLoading(false)
      })

    const resize = () => {
      const rect = wrap.getBoundingClientRect()
      const w = Math.max(1, rect.width)
      const h = Math.max(1, rect.height)
      renderer.setSize(w, h, false)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
    }
    resize()
    window.addEventListener('resize', resize)

    // Drag-to-orbit 360° state
    let rotY = -0.35
    let rotX = 0.22
    let velY = 0
    let velX = 0
    let dragging = false
    let lastX = 0
    let lastY = 0

    const onPointerDown = (e) => {
      dragging = true
      lastX = e.clientX
      lastY = e.clientY
      velY = 0
      velX = 0
      canvas.setPointerCapture?.(e.pointerId)
    }
    const onPointerMove = (e) => {
      if (!dragging) return
      const dx = e.clientX - lastX
      const dy = e.clientY - lastY
      lastX = e.clientX
      lastY = e.clientY
      velY = dx * 0.011
      velX = dy * 0.008
      rotY += velY
      rotX = clamp(rotX + velX, -0.95, 1.05)
    }
    const onPointerUp = (e) => {
      dragging = false
      canvas.releasePointerCapture?.(e.pointerId)
    }

    canvas.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)

    let lastTime = performance.now()
    const animate = (now) => {
      if (disposed) return
      raf = requestAnimationFrame(animate)

      const dt = Math.min(0.05, (now - lastTime) / 1000) || 0.016
      lastTime = now

      if (!dragging) {
        rotY += velY + dt * 0.42
        rotX = clamp(rotX + velX, -0.95, 1.05)
        velY *= 0.92
        velX *= 0.92
      }

      pivot.rotation.y = rotY
      pivot.rotation.x = rotX

      const targetZ = 3.6 / clamp(zoomRef.current || 1, 0.8, 2.8)
      camera.position.z += (targetZ - camera.position.z) * 0.14
      camera.lookAt(0, 0, 0)

      renderer.render(scene, camera)
    }

    raf = requestAnimationFrame(animate)

    return () => {
      disposed = true
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', resize)
      canvas.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
      if (attachedRoot) pivot.remove(attachedRoot)
      disposeEnv()
      renderer.dispose()
    }
  }, [glbPath])

  return (
    <div className="pmodal__360" ref={wrapRef}>
      <canvas ref={canvasRef} className="pmodal__360-canvas" />
      {loading && <div className="pmodal__360-loading">Loading 3D Model…</div>}
      <div className="pmodal__360-hint">360° Interactive View · Drag to Rotate</div>
    </div>
  )
}
