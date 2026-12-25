import * as THREE from 'three'
import { gsap } from 'gsap'
import { audio } from '../audio/audio'
import type { BeatId, Director } from '../state/director'
import { beats, type BeatCtx } from './beats'
import { Engine } from './Engine'
import { detectTier, parseTier, readDeviceInfo, settingsFor } from './quality'
import { buildWorld } from './world/world'

export interface ExperienceOptions {
  canvas: HTMLCanvasElement
  veil: HTMLElement
  /** Canvas 2D phủ trên cảnh 3D, giữ khung hình cũ khi hoà cảnh. */
  dissolve: HTMLCanvasElement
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
  const { canvas, veil, dissolve, director, reducedMotion } = opts
  const params = new URLSearchParams(location.search)

  const probe = probeWebGL()
  if (!probe) throw new Error('WebGL không khả dụng')
  const tier = parseTier(params.get('tier')) ?? detectTier(readDeviceInfo(probe))
  probe.getExtension('WEBGL_lose_context')?.loseContext()
  const quality = settingsFor(tier)

  const engine = new Engine(canvas, quality)
  engine.onContextLost = opts.onFatal
  if (params.has('debug') && opts.debugEl) engine.debugEl = opts.debugEl
  await engine.enableBloom()
  director.setLoadProgress(0.1)

  const world = await buildWorld(engine.scene, engine.renderer, quality, (p) => director.setLoadProgress(0.1 + p * 0.5))
  engine.onFrame((t, dt) => world.update(t, dt, engine.camera))
  engine.onContextRestored = () => world.env.refresh()
  // dành cho QA: soi renderer.info / camera / world từ console khi bật ?debug
  if (params.has('debug')) Object.assign(window, { __noel: { engine, world, director, gsap } })

  // máy khựng thì chuyển động chậm lại một nhịp (cùng ngưỡng với dt của Engine), không nhảy cóc để đuổi kịp
  gsap.ticker.lagSmoothing(50, 50)

  /* ------------------ Hoà cảnh ------------------ */
  // Giữ lại khung hình cuối của cảnh cũ rồi cho nó tan dần: mọi thay đổi tức thời của world
  // (chỗ đứng nhân vật, ánh sáng, cắt máy quay) xảy ra bên dưới, người xem chỉ thấy cảnh hoà vào nhau.
  const still = dissolve.getContext('2d')!
  const mix = { value: 0 }
  const showMix = () => {
    dissolve.style.opacity = String(mix.value)
    dissolve.style.visibility = mix.value > 0 ? 'visible' : 'hidden'
  }
  const fitDissolve = () => {
    if (dissolve.width === canvas.width && dissolve.height === canvas.height) return
    dissolve.width = canvas.width
    dissolve.height = canvas.height
    mix.value = 0
  }
  const dissolveThrough = (change: () => void, duration = 1.1) => {
    fitDissolve()
    // đang hoà dở thì trộn tiếp lên ảnh cũ đúng theo độ mờ hiện tại, không bị giật
    engine.snapshot(still, 1 - mix.value)
    mix.value = 1
    showMix()
    change()
    gsap.to(mix, { value: 0, duration, ease: 'sine.inOut', overwrite: true, onUpdate: showMix })
  }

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
      // Giảm chuyển động: cắt máy quay dưới lớp hoà cảnh thay vì bay
      return gsap.delayedCall(0, () => dissolveThrough(() => engine.rig.cut(s)))
    },
    veilTo(opacity, duration) {
      return gsap.to(veil, { opacity, duration, ease: 'sine.inOut' })
    },
  }

  const enterBeat = (beat: BeatId) => {
    killAll()
    current = beat
    engine.rig.drift = reducedMotion ? 0 : 1
    world.pose(beat)
    audio.setBeat(beat)
    track(engine.rig.zoom(1, 1.6)) // thả zoom của cảnh trước (thư, trái tim) ra từ từ
    // gift/garden tự điều khiển màn che; các beat khác luôn bắt đầu với màn che mở
    if (beat !== 'gift' && beat !== 'garden') track(ctx.veilTo(0, 0.8))
    beats[beat].enter(ctx)
  }
  const offBeat = director.onBeat((beat) => {
    // màn che đang kín (mở đầu, chui vào hộp quà) thì không có gì để hoà
    if (Number(veil.style.opacity || 1) > 0.95) enterBeat(beat)
    else dissolveThrough(() => enterBeat(beat))
  })
  const offInteract = director.onInteract(() => beats[current].interact?.(ctx))

  // Khi khu chữ hiện, dời chủ thể sang phần màn hình còn trống
  engine.onFrame(() => {
    const { beat, phase } = director.state
    const target = engine.rig.frameTarget
    const format = engine.rig.format
    if (phase === 'cinematic') target.set(0, 0)
    else if (format === 'compact') target.set(0.23, 0)
    // trang đầu: chữ ở cả trên lẫn dưới, quả cầu nằm ở khoảng trống giữa (lệch xuống một chút)
    else if (beat === 'gift') target.set(0, format === 'portrait' ? -0.08 : -0.06)
    else if (beat === 'finale') target.set(0, format === 'portrait' ? -0.1 : -0.12)
    else target.set(0, format === 'portrait' ? 0.12 : 0.14)
  })

  /* ------------------ Chạm vào vật thể 3D ------------------ */
  const raycaster = new THREE.Raycaster()
  const ndc = new THREE.Vector2()
  const point = new THREE.Vector3()
  const snowPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
  const friends = [world.bear, world.bunny]
  let mouseMoved = false
  let hovering = false
  let down: { x: number; y: number; t: number } | null = null
  const toNdc = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect()
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
  }
  const aim = () => raycaster.setFromCamera(ndc, engine.camera)
  const story = () => director.state.phase === 'await'
  /** Lúc câu chuyện dừng lại chờ thì hai bạn nhỏ cũng chơi được. */
  const playful = () => ['ready', 'await', 'end'].includes(director.state.phase)
  const hitStory = () => story() && raycaster.intersectObjects(world.pickables, true).length > 0
  const hitFriend = () => (playful() ? friends.find((f) => f.root.visible && raycaster.intersectObject(f.root, true).length > 0) : undefined)

  const sparkle = () => {
    // chỗ chạm trên mặt tuyết; chạm lên trời thì nở ra giữa không trung
    const far = current === 'gift' ? 7 : 14
    const hit = raycaster.ray.intersectPlane(snowPlane, point)
    if (!hit || hit.distanceTo(raycaster.ray.origin) > far * 3) raycaster.ray.at(far, point)
    world.touch.fire(point.setY(point.y + 0.15), '#FFE3A8', '#FFB3CB')
  }
  const onDown = (e: PointerEvent) => {
    down = { x: e.clientX, y: e.clientY, t: performance.now() }
  }
  const onUp = (e: PointerEvent) => {
    // nhấc ngón tay: khung nhìn trôi về giữa (chuột thì vẫn theo con trỏ)
    if (e.pointerType !== 'mouse') engine.rig.setPointer(0, 0)
    if (!down) return
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y)
    const quick = performance.now() - down.t < 900
    down = null
    if (moved > 12 || !quick) return
    toNdc(e)
    aim()
    if (hitStory()) {
      void audio.init() // cú chạm là cử chỉ người dùng → được phép khởi tạo âm thanh
      director.interact()
      return
    }
    const friend = hitFriend()
    if (friend) {
      friend.react()
      audio.sfx.heart()
      world.touch.fire(friend.root.position.clone().setY(2), '#FFB3CB', '#FFE3A8')
    } else sparkle()
  }
  const onMove = (e: PointerEvent) => {
    toNdc(e)
    engine.rig.setPointer(ndc.x, ndc.y)
    mouseMoved = e.pointerType === 'mouse'
  }
  // chuột bắn sự kiện dày hơn khung hình: chỉ dò tối đa một lần mỗi frame, và chỉ khi có thứ để chạm
  engine.onFrame((_t, dt) => {
    if (!playful()) hovering = false
    else if (mouseMoved) {
      aim()
      hovering = hitStory()
      canvas.style.cursor = hovering || hitFriend() ? 'pointer' : ''
    }
    if (!playful() && canvas.style.cursor) canvas.style.cursor = ''
    mouseMoved = false
    world.hover.value = THREE.MathUtils.damp(world.hover.value, hovering ? 1 : 0, 9, dt)
  })
  const onCancel = () => {
    down = null
    engine.rig.setPointer(0, 0)
  }
  canvas.addEventListener('pointercancel', onCancel)
  canvas.addEventListener('pointerleave', onCancel)
  canvas.addEventListener('pointerdown', onDown)
  canvas.addEventListener('pointerup', onUp)
  canvas.addEventListener('pointermove', onMove)

  /* ------------------ Khởi động ------------------ */
  engine.rig.cut({ target: new THREE.Vector3(0, 0.6, 0), dir: new THREE.Vector3(0, 0.4, 1).normalize(), radius: 2.4 })
  engine.rig.update(0, 0)
  world.pose(director.state.beat) // bộ đèn phải đúng như lúc chạy thật trước khi biên dịch
  await engine.compile()
  director.setLoadProgress(0.9)
  // ba beat này gộp lại chứa đủ mọi vật thể của câu chuyện
  for (const beat of ['gift', 'letter', 'crystal'] as const) {
    world.pose(beat)
    engine.prime()
    await new Promise(requestAnimationFrame) // nhường một frame cho màn loading
  }
  world.pose(director.state.beat)
  // chép thử một lần: cấp phát lớp ảnh phủ tốn 200–300 ms, để lần hoà cảnh đầu tiên khỏi khựng
  fitDissolve()
  engine.snapshot(still, 1)
  director.setLoadProgress(1)
  engine.start()

  const jump = params.get('beat') as BeatId | null
  if (jump && jump in beats) director.jump(jump)
  else director.start()

  return {
    dispose() {
      killAll()
      gsap.killTweensOf(mix)
      offBeat()
      offInteract()
      canvas.removeEventListener('pointerdown', onDown)
      canvas.removeEventListener('pointerup', onUp)
      canvas.removeEventListener('pointermove', onMove)
      canvas.removeEventListener('pointercancel', onCancel)
      canvas.removeEventListener('pointerleave', onCancel)
      world.env.dispose()
      engine.dispose()
    },
  }
}
