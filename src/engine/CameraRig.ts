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
   * Đẩy khung hình theo chiều dọc (tỉ lệ chiều cao, dương = chủ thể nằm cao hơn)
   * để chủ thể không bị khu chữ phía dưới (hoặc phía trên) che.
   */
  liftTarget = 0
  private lift = 0
  private appliedLift = NaN
  private size = { w: 1, h: 1 }

  constructor(readonly camera: THREE.PerspectiveCamera) {}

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
    const portrait = cam.aspect < 1
    const fit = Math.min(vfov * (portrait ? 0.78 : 0.64), hfov * (portrait ? 1.35 : 1))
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
    return gsap.to(this.camera, {
      fov: this.baseFov(this.camera.aspect) * factor,
      duration,
      ease,
      onUpdate: () => this.camera.updateProjectionMatrix(),
    })
  }

  /** Gọi khi timeline bị huỷ giữa chừng. */
  settle() {
    this.moving = false
  }

  setPointer(x: number, y: number) {
    this.pointer.set(x, y)
  }

  resize(width: number, height: number) {
    const aspect = width / height
    this.size.w = width
    this.size.h = height
    this.appliedLift = NaN
    this.camera.aspect = aspect
    this.camera.fov = this.baseFov(aspect)
    this.camera.updateProjectionMatrix()
    if (this.current && !this.moving) this.positionFor(this.current, this.pos)
  }

  private applyLift(dt: number) {
    this.lift = dt > 0 ? THREE.MathUtils.damp(this.lift, this.liftTarget, 2.5, dt) : this.liftTarget
    if (Math.abs(this.lift - this.appliedLift) < 1e-4) return
    this.appliedLift = this.lift
    const { w, h } = this.size
    if (Math.abs(this.lift) < 1e-4) this.camera.clearViewOffset()
    else this.camera.setViewOffset(w, h, 0, this.lift * h, w, h)
  }

  update(t: number, dt: number) {
    this.applyLift(dt)
    this.pointerSmooth.lerp(this.pointer, 1 - Math.exp(-dt * 2))
    const d = this.drift
    this.tmp.set(
      Math.sin(t * 0.21) * 0.18 * d + this.pointerSmooth.x * 0.35 * d,
      Math.sin(t * 0.17 + 1.3) * 0.12 * d + this.pointerSmooth.y * 0.2 * d,
      0,
    )
    this.camera.position.copy(this.pos)
    this.camera.position.x += this.tmp.x
    this.camera.position.y += this.tmp.y
    this.camera.lookAt(this.look)
  }
}
