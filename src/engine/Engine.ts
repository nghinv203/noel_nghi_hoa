import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { CameraRig } from './CameraRig'
import { createFrameMonitor, type QualitySettings } from './quality'
import { disposeTree, sharedTime } from './shared'

export type FrameFn = (t: number, dt: number) => void

/** Renderer + scene + camera + vòng lặp. Chỉ có một Engine trong suốt vòng đời trang. */
export class Engine {
  readonly renderer: THREE.WebGLRenderer
  readonly scene = new THREE.Scene()
  readonly camera: THREE.PerspectiveCamera
  readonly rig: CameraRig
  private composer: EffectComposer | null = null
  private bloom: UnrealBloomPass | null = null
  private frameFns = new Set<FrameFn>()
  private timer = new THREE.Timer()
  private running = false
  private dpr: number
  private monitor: (dt: number) => void
  private ro: ResizeObserver
  onContextLost: (() => void) | null = null
  onDprChange: ((dpr: number) => void) | null = null
  debugEl: HTMLElement | null = null
  private debugAcc = 0
  private debugFrames = 0

  constructor(
    readonly canvas: HTMLCanvasElement,
    readonly quality: QualitySettings,
  ) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: quality.antialias,
      powerPreference: 'high-performance',
      alpha: false,
      stencil: false,
    })
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.toneMapping = THREE.NeutralToneMapping
    this.renderer.toneMappingExposure = 0.92
    this.renderer.shadowMap.enabled = quality.shadows
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    this.dpr = Math.min(window.devicePixelRatio || 1, quality.maxDpr)
    this.renderer.setPixelRatio(this.dpr)

    this.camera = new THREE.PerspectiveCamera(45, 1, 0.1, 1200)
    this.rig = new CameraRig(this.camera)

    if (quality.bloom) {
      try {
        this.composer = new EffectComposer(this.renderer)
        this.composer.addPass(new RenderPass(this.scene, this.camera))
        this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.6, 0.5, 1.5)
        this.composer.addPass(this.bloom)
        this.composer.addPass(new OutputPass())
      } catch {
        this.composer = null
        this.bloom = null
      }
    }

    this.monitor = createFrameMonitor(() => this.degrade())

    canvas.addEventListener('webglcontextlost', this.handleContextLost)
    document.addEventListener('visibilitychange', this.handleVisibility)
    this.ro = new ResizeObserver(() => this.resize())
    this.ro.observe(canvas)
    this.resize()
  }

  get pixelRatio() {
    return this.dpr
  }

  onFrame(fn: FrameFn) {
    this.frameFns.add(fn)
    return () => this.frameFns.delete(fn)
  }

  /** Biên dịch shader trước để tránh giật khi object xuất hiện lần đầu. */
  async precompile() {
    try {
      await this.renderer.compileAsync(this.scene, this.camera)
    } catch {
      /* không bắt buộc */
    }
  }

  start() {
    if (this.running) return
    this.running = true
    this.timer.reset()
    this.renderer.setAnimationLoop(this.tick)
  }

  stop() {
    this.running = false
    this.renderer.setAnimationLoop(null)
  }

  private tick = (timestamp: number) => {
    this.timer.update(timestamp)
    const dt = Math.min(this.timer.getDelta(), 1 / 20)
    const t = this.timer.getElapsed()
    sharedTime.value = t
    for (const fn of this.frameFns) fn(t, dt)
    this.rig.update(t, dt)
    if (this.composer) this.composer.render(dt)
    else this.renderer.render(this.scene, this.camera)
    this.monitor(dt)
    if (this.debugEl) this.updateDebug(dt)
  }

  private updateDebug(dt: number) {
    this.debugAcc += dt
    this.debugFrames++
    if (this.debugAcc < 0.5) return
    const fps = this.debugFrames / this.debugAcc
    this.debugAcc = 0
    this.debugFrames = 0
    const info = this.renderer.info
    this.debugEl!.textContent =
      `${fps.toFixed(0)} fps · ${this.quality.tier} · dpr ${this.dpr.toFixed(2)}` +
      ` · bloom ${this.composer ? 'on' : 'off'} · shadows ${this.renderer.shadowMap.enabled ? 'on' : 'off'}` +
      ` · calls ${info.render.calls} · geo ${info.memory.geometries} · tex ${info.memory.textures}`
  }

  /** Hạ chất lượng từng bậc khi máy chạy chậm. Trả về false khi không còn gì để hạ. */
  private degrade(): boolean {
    // bloom tốn nhất và ít ảnh hưởng tới độ nét → bỏ trước, rồi mới giảm DPR
    if (this.composer) {
      this.composer.dispose()
      this.composer = null
      this.bloom = null
      return true
    }
    if (this.dpr > 1) {
      this.dpr = Math.max(1, this.dpr - 0.25)
      this.renderer.setPixelRatio(this.dpr)
      this.resize()
      this.onDprChange?.(this.dpr)
      return true
    }
    if (this.renderer.shadowMap.enabled) {
      this.renderer.shadowMap.enabled = false
      this.scene.traverse((o) => {
        const m = (o as THREE.Mesh).material as THREE.Material | undefined
        if (m) m.needsUpdate = true
      })
      return true
    }
    return false
  }

  resize() {
    const w = this.canvas.clientWidth || window.innerWidth
    const h = this.canvas.clientHeight || window.innerHeight
    this.renderer.setSize(w, h, false)
    this.composer?.setSize(w, h)
    this.bloom?.resolution.set(w / 2, h / 2)
    this.rig.resize(w, h)
  }

  private handleVisibility = () => {
    if (document.hidden) this.renderer.setAnimationLoop(null)
    else if (this.running) {
      this.timer.reset()
      this.renderer.setAnimationLoop(this.tick)
    }
  }

  private handleContextLost = (e: Event) => {
    e.preventDefault()
    this.stop()
    this.onContextLost?.()
  }

  dispose() {
    this.stop()
    this.ro.disconnect()
    this.canvas.removeEventListener('webglcontextlost', this.handleContextLost)
    document.removeEventListener('visibilitychange', this.handleVisibility)
    this.frameFns.clear()
    this.composer?.dispose()
    disposeTree(this.scene)
    this.scene.environment?.dispose()
    this.renderer.dispose()
  }
}
