import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import * as THREE from 'three'
import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision'
import { loadProductGltf, setupProductScene } from './Product360Viewer.jsx'

const clamp = (v, min, max) => Math.max(min, Math.min(max, v))

/**
 * Maps raw video normalized coordinates (0..1) into container normalized coordinates (0..1)
 * accounting for `object-fit: cover` and horizontal mirror, writing into `out` to avoid allocations.
 */
function mapVideoToScreenInto(nx, ny, vidW, vidH, boxW, boxH, mirrored, out) {
  const scale = Math.max(boxW / vidW, boxH / vidH)
  const dispW = vidW * scale
  const dispH = vidH * scale
  const offX = (dispW - boxW) * 0.5
  const offY = (dispH - boxH) * 0.5

  const rx = mirrored ? 1 - nx : nx
  out[0] = (rx * dispW - offX) / boxW
  out[1] = (ny * dispH - offY) / boxH
}

export default function VirtualTryOn({ initialProduct, onClose }) {
  const activeProduct = initialProduct
  const [cameraOn, setCameraOn] = useState(true)
  const [sizeAdjust, setSizeAdjust] = useState(1.0)
  const [fingerOffset, setFingerOffset] = useState(0.0)
  const [status, setStatus] = useState('Initializing hand tracking & camera…')
  const [handDetected, setHandDetected] = useState(false)
  const [modelLoading, setModelLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState(null)
  const [savedNotice, setSavedNotice] = useState(false)

  const stageRef = useRef(null)
  const videoRef = useRef(null)
  const canvasRef = useRef(null)
  const streamRef = useRef(null)
  const landmarkerRef = useRef(null)
  const rendererRef = useRef(null)
  const sceneRef = useRef(null)
  const cameraRef = useRef(null)

  const sizeAdjustRef = useRef(sizeAdjust)
  sizeAdjustRef.current = sizeAdjust
  const fingerOffsetRef = useRef(fingerOffset)
  fingerOffsetRef.current = fingerOffset
  const lastDetectedRef = useRef(false)

  const ringHolderRef = useRef(null)

  // Close on Escape
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  // Load MediaPipe HandLandmarker once
  useEffect(() => {
    let cancelled = false
    async function initHandLandmarker() {
      try {
        const base = import.meta.env.BASE_URL
        const vision = await FilesetResolver.forVisionTasks(`${base}mediapipe/wasm`)
        let lm
        try {
          lm = await HandLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: `${base}mediapipe/hand_landmarker.task`,
              delegate: 'GPU',
            },
            runningMode: 'VIDEO',
            numHands: 1,
            minHandDetectionConfidence: 0.5,
            minHandPresenceConfidence: 0.5,
            minTrackingConfidence: 0.5,
          })
        } catch {
          lm = await HandLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: `${base}mediapipe/hand_landmarker.task`,
              delegate: 'CPU',
            },
            runningMode: 'VIDEO',
            numHands: 1,
          })
        }
        if (cancelled) {
          lm.close()
          return
        }
        landmarkerRef.current = lm
        setStatus('Show your hand to the camera')
      } catch {
        if (!cancelled) {
          setErrorMsg('Could not initialize hand tracking in this browser.')
        }
      }
    }
    initHandLandmarker()
    return () => {
      cancelled = true
      landmarkerRef.current?.close()
      landmarkerRef.current = null
    }
  }, [])

  // Manage Camera Stream cleanly (640x480 ideal for ultra-low latency 60fps tracking)
  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) track.stop()
      streamRef.current = null
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    if (!cameraOn) {
      stopCameraStream()
      lastDetectedRef.current = false
      setHandDetected(false)
      setStatus('Camera paused')
      return
    }

    async function acquireStream() {
      const constraintsList = [
        { video: { facingMode: { ideal: 'user' }, width: { ideal: 640 }, height: { ideal: 480 } }, audio: false },
        { video: true, audio: false },
      ]

      let lastErr = null
      for (const constraints of constraintsList) {
        for (let attempt = 0; attempt < 2; attempt++) {
          if (cancelled) return null
          try {
            return await navigator.mediaDevices.getUserMedia(constraints)
          } catch (err) {
            lastErr = err
            if (err?.name === 'NotReadableError' || err?.name === 'AbortError') {
              await new Promise((r) => setTimeout(r, 180))
            } else {
              break
            }
          }
        }
      }
      throw lastErr
    }

    async function startCamera() {
      setErrorMsg(null)
      stopCameraStream()
      await new Promise((r) => setTimeout(r, 40))
      if (cancelled) return

      try {
        const stream = await acquireStream()
        if (!stream || cancelled) {
          stream?.getTracks().forEach((t) => t.stop())
          return
        }
        streamRef.current = stream
        const video = videoRef.current
        if (video) {
          video.srcObject = stream
          try {
            await video.play()
          } catch (playErr) {
            if (cancelled || playErr?.name === 'AbortError') return
          }
        }
        if (!cancelled) setStatus('Place your ring finger in view')
      } catch (err) {
        if (!cancelled) {
          const msg =
            err?.name === 'NotAllowedError'
              ? 'Camera permission denied. Please allow camera access and click Start Camera.'
              : 'Camera is busy or unavailable. Close other apps using the camera and retry.'
          setErrorMsg(msg)
          setCameraOn(false)
        }
      }
    }

    startCamera()
    return () => {
      cancelled = true
      stopCameraStream()
    }
  }, [cameraOn, stopCameraStream])

  // Three.js + Real-Time Hand Tracking rAF Loop
  useEffect(() => {
    const stage = stageRef.current
    const canvas = canvasRef.current
    const video = videoRef.current
    if (!stage || !canvas || !video) return

    let disposed = false
    let raf = 0

    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25))
    rendererRef.current = renderer

    const { scene, disposeEnv } = setupProductScene(renderer)
    sceneRef.current = scene

    const FOV = 40
    const DEPTH = 2.6
    const TAN_HALF_FOV = Math.tan(THREE.MathUtils.degToRad(FOV * 0.5))
    const camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 50)
    camera.position.set(0, 0, 0)
    cameraRef.current = camera

    // Root transform group driven by ring finger tracking
    const ringGroup = new THREE.Group()
    ringGroup.visible = false
    scene.add(ringGroup)

    // Invisible 3D Finger Occluder Cylinder: writes depth only so back of ring band wraps behind finger
    const occluderGeo = new THREE.CylinderGeometry(0.46, 0.48, 3.8, 24)
    occluderGeo.rotateX(Math.PI / 2)
    occluderGeo.scale(1.06, 1.0, 1.0)
    const occluderMat = new THREE.MeshBasicMaterial({
      colorWrite: false,
      depthWrite: true,
    })
    const occluderMesh = new THREE.Mesh(occluderGeo, occluderMat)
    occluderMesh.renderOrder = 0
    ringGroup.add(occluderMesh)

    // Wrapper offset aligns the ring band hole center (not gemstone top) to finger axis (0,0,0)
    const ringHolder = new THREE.Group()
    ringHolder.position.y = 0.22
    ringGroup.add(ringHolder)
    ringHolderRef.current = ringHolder

    let boxW = 1
    let boxH = 1
    let halfH = DEPTH * TAN_HALF_FOV
    let halfW = halfH
    const resize = () => {
      const rect = stage.getBoundingClientRect()
      boxW = Math.max(1, rect.width)
      boxH = Math.max(1, rect.height)
      halfH = DEPTH * TAN_HALF_FOV
      halfW = halfH * (boxW / boxH)
      renderer.setSize(boxW, boxH, false)
      camera.aspect = boxW / boxH
      camera.updateProjectionMatrix()
    }
    resize()
    window.addEventListener('resize', resize)

    // Smoothing state (60fps interpolation)
    const smoothPos = new THREE.Vector3(0, 0, -DEPTH)
    const smoothQuat = new THREE.Quaternion()
    let smoothScale = 0.2
    let hasInitPose = false
    let hasTargetPose = false
    let lostFrames = 0
    let lastVideoTime = -1

    // Preallocated math temporaries (zero per-frame allocations)
    const sRing = [0, 0]
    const s9 = [0, 0]
    const s13 = [0, 0]
    const s17 = [0, 0]
    const vWrist = new THREE.Vector3()
    const vIndex = new THREE.Vector3()
    const vPinky = new THREE.Vector3()
    const vMcp = new THREE.Vector3()
    const vPip = new THREE.Vector3()
    const vDir = new THREE.Vector3()
    const vHandNormal = new THREE.Vector3()
    const vX = new THREE.Vector3()
    const vY = new THREE.Vector3()
    const basisMat = new THREE.Matrix4()
    const targetQuat = new THREE.Quaternion()
    const targetPos = new THREE.Vector3()
    let targetScale = 0.2

    const setToThree = (out, lm) => out.set(-lm.x, -lm.y, -lm.z)

    const animate = () => {
      if (disposed) return
      raf = requestAnimationFrame(animate)

      const lm = landmarkerRef.current
      if (
        lm &&
        video.readyState >= 2 &&
        video.videoWidth > 0 &&
        video.currentTime !== lastVideoTime
      ) {
        lastVideoTime = video.currentTime
        const res = lm.detectForVideo(video, performance.now())

        if (res?.landmarks?.length > 0 && res?.worldLandmarks?.length > 0) {
          lostFrames = 0
          if (!lastDetectedRef.current) {
            lastDetectedRef.current = true
            setHandDetected(true)
          }

          const lms = res.landmarks[0]
          const wms = res.worldLandmarks[0]
          const rawHand = res.handednesses?.[0]?.[0]?.categoryName || 'Right'

          // 1. Ring finger placement cleanly above knuckle/webbing on proximal phalanx (13 -> 14)
          const t = clamp(0.54 + fingerOffsetRef.current, 0.25, 0.85)
          const rnx = lms[13].x + (lms[14].x - lms[13].x) * t
          const rny = lms[13].y + (lms[14].y - lms[13].y) * t

          const vw = video.videoWidth
          const vh = video.videoHeight
          mapVideoToScreenInto(rnx, rny, vw, vh, boxW, boxH, true, sRing)
          mapVideoToScreenInto(lms[9].x, lms[9].y, vw, vh, boxW, boxH, true, s9)
          mapVideoToScreenInto(lms[13].x, lms[13].y, vw, vh, boxW, boxH, true, s13)
          mapVideoToScreenInto(lms[17].x, lms[17].y, vw, vh, boxW, boxH, true, s17)

          targetPos.set(
            (sRing[0] - 0.5) * 2 * halfW,
            (0.5 - sRing[1]) * 2 * halfH,
            -DEPTH,
          )

          // Finger width in 3D camera space from knuckle spacing
          const d1 = Math.hypot((s13[0] - s9[0]) * 2 * halfW, (s13[1] - s9[1]) * 2 * halfH)
          const d2 = Math.hypot((s17[0] - s13[0]) * 2 * halfW, (s17[1] - s13[1]) * 2 * halfH)
          const knuckleSpan = Math.min(d1, d2) * 0.55 + Math.max(d1, d2) * 0.45
          targetScale = clamp(((knuckleSpan * 0.78) / 0.88) * sizeAdjustRef.current, 0.04, 1.4)

          // 2. 3D Orthonormal Finger Basis from World Landmarks
          setToThree(vWrist, wms[0])
          setToThree(vIndex, wms[5]).sub(vWrist)
          setToThree(vPinky, wms[17]).sub(vWrist)
          setToThree(vMcp, wms[13])
          setToThree(vPip, wms[14])

          vDir.copy(vPip).sub(vMcp).normalize()

          if (rawHand === 'Left') {
            vHandNormal.crossVectors(vPinky, vIndex).normalize()
          } else {
            vHandNormal.crossVectors(vIndex, vPinky).normalize()
          }

          vX.crossVectors(vHandNormal, vDir).normalize()
          vY.crossVectors(vDir, vX).normalize()

          basisMat.makeBasis(vX, vY, vDir)
          targetQuat.setFromRotationMatrix(basisMat)
          hasTargetPose = true
        } else {
          lostFrames++
          if (lostFrames > 8) {
            ringGroup.visible = false
            if (lastDetectedRef.current) {
              lastDetectedRef.current = false
              setHandDetected(false)
            }
            hasInitPose = false
            hasTargetPose = false
            renderer.clear()
          }
        }
      }

      if (hasTargetPose) {
        if (!hasInitPose) {
          smoothPos.copy(targetPos)
          smoothQuat.copy(targetQuat)
          smoothScale = targetScale
          hasInitPose = true
        } else {
          const moveDist = smoothPos.distanceTo(targetPos)
          const rotAngle = smoothQuat.angleTo(targetQuat)
          const alphaPos = moveDist < 0.005 ? 0.14 : clamp(0.26 + moveDist * 1.4, 0.26, 0.75)
          const alphaRot = rotAngle < 0.018 ? 0.14 : clamp(0.24 + rotAngle * 0.85, 0.24, 0.7)
          smoothPos.lerp(targetPos, alphaPos)
          smoothQuat.slerp(targetQuat, alphaRot)
          smoothScale += (targetScale - smoothScale) * 0.24
        }

        ringGroup.position.copy(smoothPos)
        ringGroup.quaternion.copy(smoothQuat)
        ringGroup.scale.setScalar(smoothScale)
        ringGroup.visible = true
        renderer.render(scene, camera)
      }
    }

    raf = requestAnimationFrame(animate)

    return () => {
      disposed = true
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', resize)
      while (ringHolder.children.length > 0) ringHolder.remove(ringHolder.children[0])
      occluderGeo.dispose()
      occluderMat.dispose()
      disposeEnv()
      renderer.dispose()
      rendererRef.current = null
      sceneRef.current = null
      cameraRef.current = null
    }
  }, [])

  // Attach selected 3D GLB ring inside ringHolder with per-model axis alignment
  useEffect(() => {
    const holder = ringHolderRef.current
    if (!holder || !activeProduct?.glb) return

    let cancelled = false
    setModelLoading(true)
    while (holder.children.length > 0) holder.remove(holder.children[0])

    holder.rotation.y = activeProduct.glb.includes('product-glb-1') ? Math.PI / 2 : 0

    loadProductGltf(activeProduct.glb)
      .then((root) => {
        if (cancelled) return
        while (holder.children.length > 0) holder.remove(holder.children[0])
        root.traverse((obj) => {
          if (obj.isMesh) obj.renderOrder = 1
        })
        holder.add(root)
        setModelLoading(false)
      })
      .catch(() => {
        if (!cancelled) setModelLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [activeProduct])

  const handleCapture = () => {
    const video = videoRef.current
    const webglCanvas = canvasRef.current
    const stage = stageRef.current
    if (!video || !webglCanvas || !stage || video.videoWidth === 0) return

    // Render a fresh frame right before capture so we don't need preserveDrawingBuffer
    if (rendererRef.current && sceneRef.current && cameraRef.current) {
      rendererRef.current.render(sceneRef.current, cameraRef.current)
    }

    const rect = stage.getBoundingClientRect()
    const dpr = Math.min(window.devicePixelRatio || 1, 1.25)
    const w = Math.round(rect.width * dpr)
    const h = Math.round(rect.height * dpr)

    const out = document.createElement('canvas')
    out.width = w
    out.height = h
    const ctx = out.getContext('2d')

    const vidW = video.videoWidth
    const vidH = video.videoHeight
    const scale = Math.max(w / vidW, h / vidH)
    const dw = vidW * scale
    const dh = vidH * scale
    const dx = (w - dw) * 0.5
    const dy = (h - dh) * 0.5

    ctx.save()
    ctx.translate(w, 0)
    ctx.scale(-1, 1)
    ctx.drawImage(video, dx, dy, dw, dh)
    ctx.restore()

    ctx.drawImage(webglCanvas, 0, 0, w, h)
    const dataUrl = out.toDataURL('image/png')

    const link = document.createElement('a')
    link.href = dataUrl
    link.download = `lalitha-tryon-${activeProduct?.slug || 'ring'}.png`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)

    setSavedNotice(true)
    setTimeout(() => setSavedNotice(false), 2200)
  }

  const stepSize = (delta) =>
    setSizeAdjust((v) => Number(clamp(v + delta, 0.65, 1.45).toFixed(2)))
  const stepFinger = (delta) =>
    setFingerOffset((v) => Number(clamp(v + delta, -0.25, 0.25).toFixed(2)))

  return createPortal(
    <div
      className="vtryon"
      role="dialog"
      aria-modal="true"
      aria-label="Virtual Diamond Ring Try-On"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="vtryon__top">
        <div className="vtryon__brand">
          <span className="vtryon__eyebrow">Lalitha AR Atelier</span>
          <h2 className="vtryon__title">{activeProduct?.name} — {activeProduct?.diamond}</h2>
        </div>

        <div className="vtryon__top-actions">
          <span className={`vtryon__status ${handDetected ? 'is-locked' : ''}`}>
            {savedNotice
              ? 'Photo Downloaded ✓'
              : errorMsg || (modelLoading ? 'Loading 3D Ring…' : handDetected ? 'Ring Finger Locked' : status)}
          </span>
          <button type="button" className="vtryon__close" onClick={onClose} aria-label="Exit Virtual Try-On">
            Exit Try-On ×
          </button>
        </div>
      </div>

      <div className="vtryon__stage" ref={stageRef}>
        <video
          ref={videoRef}
          className="vtryon__video is-mirrored"
          playsInline
          muted
          autoPlay
        />
        <canvas ref={canvasRef} className="vtryon__canvas" />

        {!cameraOn && (
          <div className="vtryon__paused">
            <p>{errorMsg || 'Camera is stopped'}</p>
            <button type="button" className="btn btn--solid" onClick={() => setCameraOn(true)}>
              <span>Start Camera</span>
            </button>
          </div>
        )}

        {!handDetected && cameraOn && !errorMsg && (
          <div className="vtryon__guide">
            <span>Hold your hand naturally in front of the camera — the ring will automatically fit your ring finger</span>
          </div>
        )}
      </div>

      <div className="vtryon__controls">
        <div className="vtryon__sliders">
          <div className="vtryon__slider">
            <span>Ring Size ({sizeAdjust.toFixed(2)}x)</span>
            <div className="vtryon__stepper">
              <button type="button" className="vtryon__step" onClick={() => stepSize(-0.04)} aria-label="Decrease ring size">
                −
              </button>
              <input
                type="range"
                min="0.65"
                max="1.45"
                step="0.01"
                value={sizeAdjust}
                onChange={(e) => setSizeAdjust(parseFloat(e.target.value))}
              />
              <button type="button" className="vtryon__step" onClick={() => stepSize(0.04)} aria-label="Increase ring size">
                +
              </button>
            </div>
          </div>

          <div className="vtryon__slider">
            <span>Finger Position</span>
            <div className="vtryon__stepper">
              <button type="button" className="vtryon__step" onClick={() => stepFinger(-0.03)} aria-label="Move ring down finger">
                −
              </button>
              <input
                type="range"
                min="-0.25"
                max="0.25"
                step="0.01"
                value={fingerOffset}
                onChange={(e) => setFingerOffset(parseFloat(e.target.value))}
              />
              <button type="button" className="vtryon__step" onClick={() => stepFinger(0.03)} aria-label="Move ring up finger">
                +
              </button>
            </div>
          </div>
        </div>

        <div className="vtryon__actions">
          <button type="button" className="vtryon__btn" onClick={() => setCameraOn((v) => !v)}>
            {cameraOn ? 'Stop Camera' : 'Start Camera'}
          </button>
          <button type="button" className="btn btn--solid" onClick={handleCapture} disabled={!cameraOn}>
            <span>Capture Photo</span>
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
