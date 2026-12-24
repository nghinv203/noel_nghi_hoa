import * as THREE from 'three'
import { gsap } from 'gsap'
import { watch } from 'vue'
import { audio } from '../audio/audio'
import type { BeatId, Director } from '../state/director'
import { beats, type BeatCtx } from './beats'
import { Engine } from './Engine'
import { detectTier, parseTier, readDeviceInfo, settingsFor } from './quality'
import { buildWorld } from './world/world'

export interface ExperienceOptions {
  canvas: HTMLCanvasElement
  veil: HTMLElement
  director: Director
  reducedMotion: boolean
  debugEl?: HTMLElement | null
  onFatal: () => void
}

export interface Experience {
  dispose(): void
}

/** Kiểm tra nhanh WebGL trước khi tải engine. */
export function probeWebGL(): WebGLRenderingContext | WebGL2RenderingContext | null {
  try {
    const c = document.createElement('canvas')
    return (c.getContext('webgl2') ?? c.getContext('webgl')) as WebGLRenderingContext | null
  } catch {
    return null
  }
}

export async function createExperience(opts: ExperienceOptions): Promise<Experience> {
  const { canvas, veil, director, reducedMotion } = opts
  const params = new URLSearchParams(location.search)

  const probe = probeWebGL()
  if (!probe) throw new Error('WebGL không khả dụng')
  const tier = parseTier(params.get('tier')) ?? detectTier(readDeviceInfo(probe))
  probe.getExtension('WEBGL_lose_context')?.loseContext()
  const quality = settingsFor(tier)

  const engine = new Engine(canvas, quality)
  engine.onContextLost = opts.onFatal
  if (params.has('debug') && opts.debugEl) engine.debugEl = opts.debugEl
  director.setLoadProgress(0.1)

  const world = await buildWorld(engine.scene, engine.renderer, quality, engine.pixelRatio, (p) =>
    director.setLoadProgress(0.1 + p * 0.8),
  )
  engine.onDprChange = (dpr) => world.snow.setPixelRatio(dpr)
  engine.onFrame((t, dt) => world.update(t, dt, engine.camera))
  // dành cho QA: soi renderer.info / camera / world từ console khi bật ?debug
  if (params.has('debug')) Object.assign(window, { __noel: { engine, world } })

  /* ------------------ Beat runner ------------------ */
  let current: BeatId = director.state.beat
  let animations: gsap.core.Animation[] = []
  const track = <T extends gsap.core.Animation>(a: T): T => {
    animations.push(a)
    return a
  }
  const killAll = () => {
    for (const a of animations) a.kill()
    animations = []
    gsap.killTweensOf(engine.camera)
    engine.rig.settle()
  }

  const ctx: BeatCtx = {
    world,
    rig: engine.rig,
    director,
    reduced: reducedMotion,
    veil,
    tl: (vars) => track(gsap.timeline(vars)),
    track,
    phase: (p) => director.setPhase(p),
    next: () => director.advance(true),
    move(s, duration, ease = 'power2.inOut', arc = 0) {
      if (!reducedMotion) return engine.rig.moveTo(s, { duration, ease, arc })
      // Giảm chuyển động: mờ dần → cắt cảnh → hiện lại
      const tl = gsap.timeline()
      tl.to(veil, { opacity: 0.85, duration: 0.35 })
      tl.call(() => engine.rig.cut(s))
      tl.to(veil, { opacity: 0, duration: 0.45 })
      return tl
    },
    veilTo(opacity, duration) {
      return gsap.to(veil, { opacity, duration, ease: 'sine.inOut' })
    },
  }

  const offBeat = director.onBeat((beat) => {
    killAll()
    current = beat
    engine.camera.fov = engine.rig.baseFov(engine.camera.aspect)
    engine.camera.updateProjectionMatrix()
    engine.rig.drift = reducedMotion ? 0 : 1
    world.pose(beat)
    audio.setBeat(beat)
    // gift/garden tự điều khiển màn che; các beat khác luôn bắt đầu với màn che mở
    if (beat !== 'gift' && beat !== 'garden') track(ctx.veilTo(0, 0.8))
    beats[beat].enter(ctx)
  })
  const offInteract = director.onInteract(() => beats[current].interact?.(ctx))

  // Khi khu chữ hiện, đẩy chủ thể lên (hoặc xuống ở màn kết) để chữ không che
  const stopLift = watch(
    () => [director.state.beat, director.state.phase] as const,
    ([beat, phase]) => {
      const portrait = engine.camera.aspect < 1
      const textShown = phase !== 'cinematic'
      // trang đầu: chữ ở cả trên lẫn dưới, quả cầu nằm ở khoảng trống giữa (lệch xuống một chút)
      engine.rig.liftTarget = !textShown
        ? 0
        : beat === 'gift'
          ? (portrait ? -0.08 : -0.06)
          : beat === 'finale'
            ? -0.12
            : portrait
              ? 0.17
              : 0.16
    },
    { immediate: true },
  )

  /* ------------------ Chạm vào vật thể 3D ------------------ */
  const raycaster = new THREE.Raycaster()
  const ndc = new THREE.Vector2()
  let down: { x: number; y: number; t: number } | null = null
  const toNdc = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect()
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
  }
  const hit = () => {
    if (!world.pickables.length) return false
    raycaster.setFromCamera(ndc, engine.camera)
    return raycaster.intersectObjects(world.pickables, true).length > 0
  }
  const onDown = (e: PointerEvent) => {
    down = { x: e.clientX, y: e.clientY, t: performance.now() }
  }
  const onUp = (e: PointerEvent) => {
    if (!down) return
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y)
    const quick = performance.now() - down.t < 900
    down = null
    if (moved > 12 || !quick || director.state.phase !== 'await') return
    toNdc(e)
    if (hit()) {
      void audio.init() // cú chạm là cử chỉ người dùng → được phép khởi tạo âm thanh
      director.interact()
    }
  }
  const onMove = (e: PointerEvent) => {
    toNdc(e)
    engine.rig.setPointer(ndc.x, ndc.y)
    if (e.pointerType === 'mouse') canvas.style.cursor = director.state.phase === 'await' && hit() ? 'pointer' : 'default'
  }
  canvas.addEventListener('pointerdown', onDown)
  canvas.addEventListener('pointerup', onUp)
  canvas.addEventListener('pointermove', onMove)

  /* ------------------ Khởi động ------------------ */
  // compile shader của mọi object (kể cả đang ẩn) trước khi hiện, rồi đưa world về beat đầu
  engine.scene.traverse((o) => (o.visible = true))
  engine.rig.cut({ target: new THREE.Vector3(0, 0.6, 0), dir: new THREE.Vector3(0, 0.4, 1).normalize(), radius: 2.4 })
  engine.rig.update(0, 0)
  await engine.precompile()
  world.pose(director.state.beat)
  director.setLoadProgress(1)
  engine.start()

  const jump = params.get('beat') as BeatId | null
  if (jump && jump in beats) director.jump(jump)
  else director.start()

  return {
    dispose() {
      killAll()
      offBeat()
      offInteract()
      stopLift()
      canvas.removeEventListener('pointerdown', onDown)
      canvas.removeEventListener('pointerup', onUp)
      canvas.removeEventListener('pointermove', onMove)
      world.env.dispose()
      engine.dispose()
    },
  }
}
