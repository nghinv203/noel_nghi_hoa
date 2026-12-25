import * as THREE from 'three'
import { gsap } from 'gsap'

export interface Shot {
  /** Điểm camera nhìn vào. */
  target: THREE.Vector3
  /** Hướng từ target tới camera (không cần chuẩn hoá). */
  dir: THREE.Vector3
  /** Bán kính khối cầu phải nằm gọn trong khung hình. */
  radius: number
}

export const shot = (target: [number, number, number], dir: [number, number, number], radius: number): Shot => ({
  target: new THREE.Vector3(...target),
  dir: new THREE.Vector3(...dir).normalize(),
  radius,
})

/** Khớp với media query `(orientation: landscape) and (max-height: 540px)` trong CSS. */
const COMPACT_HEIGHT = 540

interface MoveOptions {
  duration: number
  ease?: string
  /** Độ vồng của đường bay (đơn vị world, theo trục y). */
  arc?: number
}

/**
 * Camera điện ảnh: vị trí được tính từ shot + tỉ lệ màn hình để chủ thể
 * không bao giờ bị cắt trên màn hình dọc.
 */
export class CameraRig {
  readonly pos = new THREE.Vector3(0, 6, 20)
  readonly look = new THREE.Vector3(0, 2, 0)
  private current: Shot | null = null
  private moving = false
  private pointer = new THREE.Vector2()
  private pointerSmooth = new THREE.Vector2()
  private tmp = new THREE.Vector3()
  /** Biên độ "thở" của camera khi đứng yên. */
  drift = 1
  /**
   * Dời khung hình theo tỉ lệ màn hình để chủ thể không bị khu chữ che:
   * x dương = chủ thể lệch sang trái, y dương = chủ thể nằm cao hơn.
   */
  readonly frameTarget = new THREE.Vector2()
  private frame = new THREE.Vector2()
  private frameVel = new THREE.Vector2()
  /** Hệ số zoom trên FOV gốc (1 = không zoom); giữ nguyên khi đổi kích thước màn hình. */
  private zoomLevel = { value: 1 }
  /** Vị trí/điểm nhìn thật của frame trước và vận tốc của chúng, để chuyển động mới nối tiếp chuyển động cũ. */
  private lastPos = new THREE.Vector3()
  private lastLook = new THREE.Vector3()
  private velPos = new THREE.Vector3()
  private velLook = new THREE.Vector3()
  /** Đà còn lại của chuyển động bị thay thế: v0·t·e^(−t/τ), khởi đầu đúng vận tốc cũ rồi tắt dần về 0. */
  private carryPos = new THREE.Vector3()
  private carryLook = new THREE.Vector3()
  private carryT = 0
  private appliedFrame = new THREE.Vector2(NaN, NaN)
  private size = { w: 1, h: 1 }

  constructor(readonly camera: THREE.PerspectiveCamera) {}

  /** dọc (điện thoại, tablet) · rộng (máy tính) · thấp (điện thoại xoay ngang: chữ nằm bên phải, chủ thể bên trái). */
  get format(): 'portrait' | 'wide' | 'compact' {
    if (this.size.w < this.size.h) return 'portrait'
    return this.size.h <= COMPACT_HEIGHT ? 'compact' : 'wide'
  }

  baseFov(aspect: number) {
    return aspect < 1 ? 56 : 42
  }

  positionFor(s: Shot, out = new THREE.Vector3()): THREE.Vector3 {
    const cam = this.camera
    // dùng FOV gốc (không phải FOV đang zoom) để zoom không bị khoảng cách bù trừ
    const vfov = THREE.MathUtils.degToRad(this.baseFov(cam.aspect))
    const hfov = 2 * Math.atan(Math.tan(vfov / 2) * cam.aspect)
    // màn dọc: cho phép tràn ngang một chút, nếu không camera phải lùi quá xa
    // màn ngang: khu chữ chiếm phần đáy, nên chủ thể chỉ được dùng ~2/3 chiều cao
    // (màn dọc gần vuông như tablet cũng bị chữ chiếm trên/dưới nên chỉ dùng ~78%)
    // màn thấp: chữ nằm bên cạnh nên được dùng gần hết chiều cao, nhưng chỉ nửa chiều ngang
    const [v, h] = { portrait: [0.78, 1.35], wide: [0.64, 1], compact: [0.86, 0.52] }[this.format]
    const fit = Math.min(vfov * v, hfov * h)
    const distance = s.radius / Math.sin(fit / 2)
    return out.copy(s.dir).normalize().multiplyScalar(distance).add(s.target)
  }

  /** Chuyển động đang chạy: chuyển động mới (hoặc cắt cảnh) thay thế nó thay vì giằng co. */
  private active: gsap.core.Tween | null = null

  cut(s: Shot) {
    this.active?.kill()
    this.active = null
    this.moving = false
    this.current = s
    this.positionFor(s, this.pos)
    this.look.copy(s.target)
    gsap.killTweensOf(this.zoomLevel)
    this.zoomLevel.value = 1
    // cắt cảnh: không mang theo đà của cảnh cũ
    for (const v of [this.velPos, this.velLook, this.carryPos, this.carryLook]) v.set(0, 0, 0)
    this.lastPos.copy(this.pos)
    this.lastLook.copy(this.look)
  }

  /** Điểm xuất phát được lấy khi tween thực sự bắt đầu (an toàn khi đặt trễ trong timeline). */
  moveTo(s: Shot, { duration, ease = 'power2.inOut', arc = 0 }: MoveOptions): gsap.core.Tween {
    const fromLook = new THREE.Vector3()
    const curve = new THREE.QuadraticBezierCurve3()
    const p = { t: 0 }
    let started = false
    // GSAP bỏ qua onStart khi lần render đầu của tween bị chặn sự kiện (vd. timeline nhảy thời gian),
    // nên điểm xuất phát được chốt ở lần cập nhật đầu tiên nếu onStart chưa chạy.
    const begin = () => {
      started = true
      if (this.active && this.active !== tween) this.active.kill()
      this.active = tween
      this.current = s
      this.moving = true
      this.handOff()
      fromLook.copy(this.look)
      curve.v0.copy(this.pos)
      this.positionFor(s, curve.v2)
      curve.v1.copy(curve.v0).lerp(curve.v2, 0.5)
      curve.v1.y += arc
    }
    const tween: gsap.core.Tween = gsap.to(p, {
      t: 1,
      duration,
      ease,
      onStart: () => {
        if (!started) begin()
      },
      onUpdate: () => {
        if (!started) begin()
        // shot có thể đổi theo resize giữa chừng → luôn đọc điểm đích mới nhất
        this.positionFor(s, curve.v2)
        curve.getPoint(p.t, this.pos)
        this.look.lerpVectors(fromLook, s.target, p.t)
      },
      onComplete: () => {
        if (this.active === tween) this.moving = false
      },
      onInterrupt: () => {
        if (this.active === tween) this.moving = false
      },
    })
    return tween
  }

  /** Dolly/zoom bằng FOV, tính theo FOV gốc của tỉ lệ màn hình. */
  zoom(factor: number, duration: number, ease = 'sine.inOut') {
    return gsap.to(this.zoomLevel, { value: factor, duration, ease, overwrite: 'auto' })
  }

  /** Gọi khi timeline bị huỷ giữa chừng: camera trôi chậm dần thay vì đứng khựng. */
  settle() {
    if (this.moving) this.handOff()
    this.moving = false
  }

  /** Chốt chỗ camera đang đứng làm gốc mới và giữ lại vận tốc đang có. */
  private handOff() {
    this.pos.copy(this.lastPos)
    this.look.copy(this.lastLook)
    this.carryPos.copy(this.velPos)
    this.carryLook.copy(this.velLook)
    this.carryT = 0
  }

  setPointer(x: number, y: number) {
    this.pointer.set(x, y)
  }

  resize(width: number, height: number) {
    const aspect = width / height
    this.size.w = width
    this.size.h = height
    this.appliedFrame.set(NaN, NaN)
    this.camera.aspect = aspect
    this.camera.fov = this.baseFov(aspect) * this.zoomLevel.value
    this.camera.updateProjectionMatrix()
    if (this.current && !this.moving) {
      this.positionFor(this.current, this.pos)
      this.lastPos.copy(this.pos)
    }
  }

  private applyFrame(dt: number) {
    // lò xo tắt dần tới hạn: khởi động từ vận tốc 0 nên khung hình không giật khi chữ vừa hiện
    const w0 = 2.8
    for (const k of ['x', 'y'] as const) {
      this.frameVel[k] += (w0 * w0 * (this.frameTarget[k] - this.frame[k]) - 2 * w0 * this.frameVel[k]) * dt
      this.frame[k] += this.frameVel[k] * dt
    }
    if (this.frame.distanceTo(this.appliedFrame) < 1e-4) return // NaN lần đầu nên luôn chạy
    this.appliedFrame.copy(this.frame)
    const { w, h } = this.size
    if (this.frame.length() < 1e-4) this.camera.clearViewOffset()
    else this.camera.setViewOffset(w, h, this.frame.x * w, this.frame.y * h, w, h)
  }

  /** Tính vị trí thật = đường bay + đà còn lại, rồi đo vận tốc cho lần chuyển động kế tiếp. */
  private applyCarry(dt: number) {
    this.carryT += dt
    const k = this.carryT * Math.exp(-this.carryT / 0.45)
    const measure = (base: THREE.Vector3, carry: THREE.Vector3, last: THREE.Vector3, vel: THREE.Vector3) => {
      this.tmp.copy(base).addScaledVector(carry, k)
      if (dt > 0) vel.copy(this.tmp).sub(last).divideScalar(dt)
      last.copy(this.tmp)
    }
    measure(this.pos, this.carryPos, this.lastPos, this.velPos)
    measure(this.look, this.carryLook, this.lastLook, this.velLook)
  }

  update(t: number, dt: number) {
    const fov = this.baseFov(this.camera.aspect) * this.zoomLevel.value
    if (Math.abs(fov - this.camera.fov) > 1e-4) {
      this.camera.fov = fov
      this.camera.updateProjectionMatrix()
    }
    this.applyFrame(dt)
    this.applyCarry(dt)
    this.pointerSmooth.lerp(this.pointer, 1 - Math.exp(-dt * 2))
    const d = this.drift
    this.tmp.set(
      Math.sin(t * 0.21) * 0.18 * d + this.pointerSmooth.x * 0.35 * d,
      Math.sin(t * 0.17 + 1.3) * 0.12 * d + this.pointerSmooth.y * 0.2 * d,
      0,
    )
    this.camera.position.copy(this.lastPos)
    this.camera.position.x += this.tmp.x
    this.camera.position.y += this.tmp.y
    this.camera.lookAt(this.lastLook)
  }
}
