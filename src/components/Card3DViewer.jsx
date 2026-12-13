import { useEffect, useRef, useState } from 'react'
import { GemMark } from './Logo'

// A card you can turn in 3D: drag to rotate (it keeps spinning a little when you let go),
// double-click or "Flip" to see the back, zoom in to check corners and edges.
// Faces are the vendor's scans when they have them, otherwise the stock image and a drawn back.
// Rendered with CSS 3D transforms; the motion runs outside React for smoothness.

const EDGE_LAYERS = 7 // thin slices that give the card a visible edge when turned
const THICKNESS = 3 // px

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n))

export default function Card3DViewer({ front, back, alt, holo = false, label }) {
  const stageRef = useRef(null)
  const cardRef = useRef(null)
  const glareRef = useRef(null)
  const foilRef = useRef(null)
  const motion = useRef({ rx: -6, ry: -18, vx: 0, vy: 0, zoom: 1, targetRy: null, dragging: false, idle: true, t: 0 })
  const [zoom, setZoom] = useState(1)
  const [frontFailed, setFrontFailed] = useState(false)

  // Animation loop: inertia, idle sway, flips, and the light that follows the angle
  useEffect(() => {
    const m = motion.current
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let frame
    let last = performance.now()
    const tick = (now) => {
      const dt = Math.min(48, now - last) / 16.67
      last = now
      if (!m.dragging) {
        if (m.targetRy !== null) {
          const d = m.targetRy - m.ry
          m.ry += d * 0.14 * dt
          if (Math.abs(d) < 0.3) {
            m.ry = m.targetRy
            m.targetRy = null
          }
        } else if (Math.abs(m.vx) + Math.abs(m.vy) > 0.02) {
          m.ry += m.vy * dt
          m.rx = clamp(m.rx + m.vx * dt, -70, 70)
          m.vx *= 0.94 ** dt
          m.vy *= 0.94 ** dt
        } else if (m.idle && !reduced) {
          m.t += 0.012 * dt
          m.ry = -18 + Math.sin(m.t) * 16
          m.rx = -6 + Math.sin(m.t * 0.7) * 5
        }
      }
      const card = cardRef.current
      if (card) card.style.transform = `scale(${m.zoom}) rotateX(${m.rx}deg) rotateY(${m.ry}deg)`
      // Light: a glare spot that slides across the face as it turns
      const ry = ((((m.ry + 180) % 360) + 360) % 360) - 180
      const gx = 50 - (ry / 90) * 60
      const gy = 50 + (m.rx / 70) * 50
      if (glareRef.current) glareRef.current.style.background = `radial-gradient(circle at ${gx}% ${gy}%, rgba(255,255,255,.38), rgba(255,255,255,.08) 28%, transparent 55%)`
      if (foilRef.current) foilRef.current.style.backgroundPosition = `${50 + ry * 1.2}% ${50 + m.rx}%`
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [])

  const stopIdle = () => {
    motion.current.idle = false
  }

  // Drag to rotate
  const onPointerDown = (e) => {
    const m = motion.current
    stopIdle()
    m.dragging = true
    m.targetRy = null
    m.lastX = e.clientX
    m.lastY = e.clientY
    m.vx = m.vy = 0
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const onPointerMove = (e) => {
    const m = motion.current
    if (!m.dragging) return
    const dx = e.clientX - m.lastX
    const dy = e.clientY - m.lastY
    m.lastX = e.clientX
    m.lastY = e.clientY
    m.ry += dx * 0.5
    m.rx = clamp(m.rx - dy * 0.5, -70, 70)
    m.vy = dx * 0.5
    m.vx = -dy * 0.5
  }
  const onPointerUp = () => {
    motion.current.dragging = false
  }

  const turnTo = (fn) => {
    const m = motion.current
    stopIdle()
    m.vx = m.vy = 0
    m.targetRy = fn(m.ry)
  }
  // Flip to the nearest face that isn't the one showing
  const flip = () => turnTo((ry) => Math.round(ry / 180) * 180 + 180)
  const reset = () => {
    turnTo((ry) => Math.round(ry / 360) * 360)
    motion.current.rx = 0
  }
  const setZoomLevel = (z) => {
    stopIdle()
    const next = clamp(Math.round(z * 100) / 100, 0.8, 1.8)
    motion.current.zoom = next
    setZoom(next)
  }

  // Ctrl/Cmd + scroll (or a trackpad pinch) zooms; plain scrolling still scrolls the page
  useEffect(() => {
    const el = stageRef.current
    const onWheel = (e) => {
      if (!e.ctrlKey && !e.metaKey) return
      e.preventDefault()
      setZoomLevel(motion.current.zoom - e.deltaY * 0.004)
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])

  const onKeyDown = (e) => {
    const m = motion.current
    const keys = {
      ArrowLeft: () => (m.ry -= 15),
      ArrowRight: () => (m.ry += 15),
      ArrowUp: () => (m.rx = clamp(m.rx + 10, -70, 70)),
      ArrowDown: () => (m.rx = clamp(m.rx - 10, -70, 70)),
      f: flip,
      r: reset,
      '+': () => setZoomLevel(m.zoom + 0.2),
      '=': () => setZoomLevel(m.zoom + 0.2),
      '-': () => setZoomLevel(m.zoom - 0.2),
    }
    const action = keys[e.key]
    if (!action) return
    e.preventDefault()
    stopIdle()
    m.targetRy = null
    m.vx = m.vy = 0
    action()
  }

  const face = 'absolute inset-0 overflow-hidden rounded-[4.5%/3.2%] [backface-visibility:hidden]'

  return (
    <div className="select-none">
      <div
        ref={stageRef}
        tabIndex={0}
        role="img"
        aria-label={`${alt}. 3D view: drag or use the arrow keys to turn it, F to flip, R to reset, plus and minus to zoom.`}
        className="relative mx-auto flex aspect-[5/6] w-full max-w-md cursor-grab touch-none items-center justify-center rounded-2xl bg-[radial-gradient(ellipse_at_center,rgba(58,75,140,.35),transparent_70%)] active:cursor-grabbing"
        style={{ perspective: '1400px' }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onDoubleClick={flip}
        onKeyDown={onKeyDown}
      >
        {/* floor shadow */}
        <div className="pointer-events-none absolute bottom-[6%] h-6 w-1/2 rounded-[50%] bg-black/50 blur-xl" />

        <div ref={cardRef} className="relative aspect-[5/7] w-[62%] will-change-transform [transform-style:preserve-3d]">
          {/* edge */}
          {Array.from({ length: EDGE_LAYERS }, (_, i) => (
            <div
              key={i}
              className="absolute inset-0 rounded-[4.5%/3.2%] bg-[#d9d4c7]"
              style={{ transform: `translateZ(${-THICKNESS / 2 + (THICKNESS * i) / (EDGE_LAYERS - 1)}px)` }}
            />
          ))}

          {/* front */}
          <div className={`${face} bg-navy-800`} style={{ transform: `translateZ(${THICKNESS / 2 + 0.1}px)` }}>
            {front && !frontFailed ? (
              <img src={front} alt="" draggable={false} onError={() => setFrontFailed(true)} className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-navy-600 to-navy-900 p-6 text-center text-sm text-slate-300">
                {alt}
              </div>
            )}
            {holo && (
              <div
                ref={foilRef}
                className="pointer-events-none absolute inset-0 opacity-60 mix-blend-color-dodge"
                style={{
                  backgroundImage:
                    'linear-gradient(115deg, transparent 25%, rgba(255,120,200,.28) 38%, rgba(120,220,255,.3) 46%, rgba(140,255,170,.26) 54%, rgba(255,240,140,.24) 62%, transparent 75%)',
                  backgroundSize: '260% 260%',
                }}
              />
            )}
            <div ref={glareRef} className="pointer-events-none absolute inset-0 mix-blend-overlay" />
          </div>

          {/* back */}
          <div className={face} style={{ transform: `rotateY(180deg) translateZ(${THICKNESS / 2 + 0.1}px)` }}>
            {back ? <img src={back} alt="" draggable={false} className="h-full w-full object-cover" /> : <DrawnBack />}
          </div>
        </div>

        {label && (
          <span className="pointer-events-none absolute left-3 top-3 rounded-full bg-navy-950/80 px-2.5 py-1 text-[11px] font-semibold text-slate-200 ring-1 ring-navy-500">
            {label}
          </span>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
        <button type="button" className="btn-ghost px-3 py-1.5 text-xs" onClick={flip}>↻ Flip</button>
        <button type="button" className="btn-ghost px-3 py-1.5 text-xs" onClick={reset}>Reset</button>
        <button type="button" className="btn-ghost px-3 py-1.5 text-xs" onClick={() => setZoomLevel(zoom - 0.2)} disabled={zoom <= 0.8} aria-label="Zoom out">−</button>
        <span className="w-12 text-center text-xs tabular-nums text-slate-400">{Math.round(zoom * 100)}%</span>
        <button type="button" className="btn-ghost px-3 py-1.5 text-xs" onClick={() => setZoomLevel(zoom + 0.2)} disabled={zoom >= 1.8} aria-label="Zoom in">+</button>
      </div>
      <p className="mt-2 text-center text-xs text-slate-500">Drag to turn · double-click to flip · Ctrl + scroll to zoom</p>
    </div>
  )
}

// Shown when the vendor hasn't scanned the back: a plain Gempack back, not the official one
function DrawnBack() {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-3 border-[6px] border-navy-700 bg-[radial-gradient(circle_at_50%_40%,#26356f,#0a1230_70%)]">
      <div className="absolute inset-[8%] rounded-[6%] border border-white/10 bg-[repeating-linear-gradient(45deg,rgba(255,255,255,.03)_0_6px,transparent_6px_12px)]" />
      <GemMark className="relative h-16 w-16 opacity-90" />
      <p className="relative font-display text-sm font-bold uppercase tracking-[0.2em] text-white/80">Gempack TCG</p>
      <p className="relative text-[10px] uppercase tracking-wider text-slate-400">No back scan</p>
    </div>
  )
}
