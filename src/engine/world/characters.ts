import * as THREE from 'three'
import { gsap } from 'gsap'
import type { QualitySettings } from '../quality'
import { blobShadow, glowSprite, setShadows } from '../shared'

export type Species = 'bear' | 'bunny'

/** Các giá trị animation được GSAP tween; animator đọc mỗi frame. */
export interface AnimState {
  walk: number
  wave: number
  offer: number
  hop: number
  lean: number
  happy: number
  blush: number
  /** Hướng nhìn (world), null = nhìn thẳng. */
  lookAt: THREE.Vector3 | null
  lookUp: number
}

export interface Character {
  species: Species
  root: THREE.Group
  anim: AnimState
  /** Trái tim nhỏ phát sáng gấu cầm (chỉ gấu). */
  smallHeart: THREE.Group | null
  update(t: number, dt: number): void
  reset(position: THREE.Vector3, heading: number): void
  /** Đi theo đường cong; trả về timeline. */
  walkAlong(points: THREE.Vector3[], duration: number): gsap.core.Timeline
  face(target: THREE.Vector3, duration?: number): gsap.core.Tween
}

const EYE_MAT = new THREE.MeshPhysicalMaterial({ color: '#2B1F2A', roughness: 0.15, clearcoat: 1 })
const SPARK_MAT = new THREE.MeshBasicMaterial({ color: '#ffffff' })

function fur(color: string, sheen: string) {
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness: 0.78,
    sheen: 1,
    sheenRoughness: 0.6,
    sheenColor: new THREE.Color(sheen),
  })
}

function heartGeometry(size: number) {
  const s = new THREE.Shape()
  s.moveTo(0, -0.9)
  s.bezierCurveTo(-0.2, -0.6, -1, -0.25, -1, 0.25)
  s.bezierCurveTo(-1, 0.75, -0.45, 0.95, 0, 0.55)
  s.bezierCurveTo(0.45, 0.95, 1, 0.75, 1, 0.25)
  s.bezierCurveTo(1, -0.25, 0.2, -0.6, 0, -0.9)
  const g = new THREE.ExtrudeGeometry(s, {
    depth: 0.35,
    bevelEnabled: true,
    bevelThickness: 0.25,
    bevelSize: 0.2,
    bevelSegments: 6,
    curveSegments: 24,
  })
  g.center()
  g.scale(size, size, size)
  return g
}

export function createCharacter(species: Species, q: QualitySettings): Character {
  const isBear = species === 'bear'
  const body = isBear ? fur('#D7A47E', '#FFE3CC') : fur('#FBF6F4', '#FFFFFF')
  const cream = fur(isBear ? '#F6E3CC' : '#FFFFFF', '#FFFFFF')
  const inner = fur(isBear ? '#B98563' : '#F7C9D4', '#FFE3EA')
  const scarfMat = new THREE.MeshPhysicalMaterial({
    color: isBear ? '#C9566F' : '#B9A3E3',
    roughness: 0.7,
    sheen: 1,
    sheenColor: new THREE.Color('#ffffff'),
  })
  const blushMat = new THREE.MeshBasicMaterial({ color: '#F49AB2', transparent: true, opacity: 0.55, depthWrite: false })

  const root = new THREE.Group()
  const bodyPivot = new THREE.Group()
  root.add(bodyPivot)

  // Thân
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.5, 28, 20), body)
  torso.scale.set(1, 1.12, 0.92)
  torso.position.y = 0.72
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.36, 24, 16), cream)
  belly.scale.set(1, 1.1, 0.6)
  belly.position.set(0, 0.68, 0.27)
  bodyPivot.add(torso, belly)

  // Khăn quàng
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.1, 12, 28), scarfMat)
  scarf.rotation.x = Math.PI / 2
  scarf.position.y = 1.18
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.42, 0.07), scarfMat)
  tail.position.set(0.18, 0.98, 0.36)
  tail.rotation.set(0.25, 0, 0.18)
  bodyPivot.add(scarf, tail)

  // Đầu
  const headPivot = new THREE.Group()
  headPivot.position.y = 1.22
  bodyPivot.add(headPivot)
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.5, 32, 24), body)
  head.scale.set(1.05, 0.95, 0.95)
  head.position.y = 0.38
  headPivot.add(head)

  // Mắt to có điểm sáng
  const eyes: THREE.Group[] = []
  for (const sx of [-1, 1]) {
    const eye = new THREE.Group()
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.075, 16, 12), EYE_MAT)
    ball.scale.set(1, 1.15, 0.6)
    const spark = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), SPARK_MAT)
    spark.position.set(0.025, 0.03, 0.04)
    eye.add(ball, spark)
    eye.position.set(sx * 0.18, 0.43, 0.44)
    headPivot.add(eye)
    eyes.push(eye)
  }
  // Má hồng
  const blushes: THREE.Mesh[] = []
  for (const sx of [-1, 1]) {
    const b = new THREE.Mesh(new THREE.CircleGeometry(0.075, 16), blushMat)
    b.position.set(sx * 0.29, 0.31, 0.43)
    b.rotation.y = sx * 0.55
    b.scale.set(1.3, 0.8, 1)
    headPivot.add(b)
    blushes.push(b)
  }

  const ears: THREE.Group[] = []
  if (isBear) {
    const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.17, 20, 14), cream)
    muzzle.scale.set(1.25, 0.85, 0.8)
    muzzle.position.set(0, 0.27, 0.43)
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 10), EYE_MAT)
    nose.scale.set(1.3, 0.9, 0.8)
    nose.position.set(0, 0.33, 0.56)
    headPivot.add(muzzle, nose)
    for (const sx of [-1, 1]) {
      const ear = new THREE.Group()
      const outer = new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 12), body)
      outer.scale.set(1, 1, 0.6)
      const inEar = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 10), inner)
      inEar.scale.set(1, 1, 0.4)
      inEar.position.z = 0.05
      ear.add(outer, inEar)
      ear.position.set(sx * 0.33, 0.78, 0)
      headPivot.add(ear)
      ears.push(ear)
    }
  } else {
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.04, 12, 10), inner)
    nose.position.set(0, 0.32, 0.49)
    const snout = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 12), cream)
    snout.scale.set(1.3, 0.8, 0.7)
    snout.position.set(0, 0.26, 0.42)
    headPivot.add(snout, nose)
    for (const sx of [-1, 1]) {
      const ear = new THREE.Group()
      const outer = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.55, 8, 16), body)
      outer.position.y = 0.32
      outer.scale.set(1, 1, 0.55)
      const inEar = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.45, 6, 12), inner)
      inEar.position.set(0, 0.32, 0.045)
      inEar.scale.set(1, 1, 0.4)
      ear.add(outer, inEar)
      ear.position.set(sx * 0.17, 0.78, -0.02)
      ear.rotation.z = -sx * 0.18
      headPivot.add(ear)
      ears.push(ear)
    }
    // mũ len nhỏ (earmuff/beret) màu lavender
    const beret = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), scarfMat)
    beret.scale.set(1.3, 0.55, 1.2)
    beret.position.set(-0.24, 0.74, 0.05)
    beret.rotation.z = 0.4
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 10), cream)
    pom.position.set(-0.3, 0.86, 0.05)
    headPivot.add(beret, pom)
  }

  // Tay
  const arms: THREE.Group[] = []
  for (const sx of [-1, 1]) {
    const arm = new THREE.Group()
    const limb = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.3, 6, 12), body)
    limb.position.y = -0.2
    arm.add(limb)
    arm.position.set(sx * 0.44, 1.0, 0.02)
    arm.rotation.z = sx * 0.35
    bodyPivot.add(arm)
    arms.push(arm)
  }
  // Chân
  const legs: THREE.Group[] = []
  for (const sx of [-1, 1]) {
    const leg = new THREE.Group()
    const limb = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.16, 6, 12), body)
    limb.position.y = -0.14
    const foot = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 10), isBear ? body : cream)
    foot.scale.set(1, 0.6, 1.35)
    foot.position.set(0, -0.28, 0.06)
    leg.add(limb, foot)
    leg.position.set(sx * 0.22, 0.36, 0)
    root.add(leg)
    legs.push(leg)
  }
  // Đuôi
  const tailBall = new THREE.Mesh(new THREE.SphereGeometry(isBear ? 0.1 : 0.14, 12, 10), isBear ? body : cream)
  tailBall.position.set(0, 0.45, -0.46)
  bodyPivot.add(tailBall)

  setShadows(root, q, true, false)
  const shadow = blobShadow(1.5)
  root.add(shadow)

  // Trái tim nhỏ của gấu
  let smallHeart: THREE.Group | null = null
  if (isBear) {
    smallHeart = new THREE.Group()
    const hm = new THREE.Mesh(
      heartGeometry(0.16),
      new THREE.MeshStandardMaterial({ color: '#FFB3C8', emissive: new THREE.Color('#FF7FA2'), emissiveIntensity: 1.6, roughness: 0.3 }),
    )
    smallHeart.add(hm, glowSprite('#FF9DB8', 1.4, 0.8, 0.2))
    smallHeart.position.set(0, 0.95, 0.75)
    smallHeart.scale.setScalar(0.001)
    smallHeart.visible = false
    root.add(smallHeart)
  }

  const scale = isBear ? 1.05 : 0.95
  root.scale.setScalar(scale)

  const anim: AnimState = { walk: 0, wave: 0, offer: 0, hop: 0, lean: 0, happy: 0, blush: 0, lookAt: null, lookUp: 0 }
  let walkPhase = 0
  let nextBlink = 1 + Math.random() * 3
  let blinkT = -1
  const tmp = new THREE.Vector3()
  const inv = new THREE.Matrix4()
  let headYaw = 0
  // chuyển động phụ: tai trễ theo quán tính khi nhảy
  let prevHop = 0
  let earLag = 0
  const off = isBear ? 0 : 2.4 // lệch pha để hai bạn không cử động đồng bộ như máy

  const character: Character = {
    species,
    root,
    anim,
    smallHeart,
    update(t, dt) {
      const a = anim
      // thở
      const breathe = Math.sin(t * 2.1 + (isBear ? 0 : 1.7))
      bodyPivot.scale.set(1 - breathe * 0.008, 1 + breathe * 0.015, 1)
      // đi bộ
      walkPhase += dt * 7.5 * a.walk
      const sw = Math.sin(walkPhase)
      legs[0].rotation.x = sw * 0.6 * a.walk
      legs[1].rotation.x = -sw * 0.6 * a.walk
      const bob = Math.abs(Math.cos(walkPhase)) * 0.07 * a.walk
      const hopY = a.hop * 0.45
      bodyPivot.position.y = bob + hopY
      // khi đứng yên: dồn trọng tâm qua lại thật chậm thay vì đứng im như tượng
      const idle = Math.max(0, 1 - a.walk * 2)
      bodyPivot.rotation.z =
        Math.sin(walkPhase) * 0.05 * a.walk + Math.sin(t * 4) * 0.04 * a.happy + Math.sin(t * 0.75 + off) * 0.035 * idle
      bodyPivot.rotation.x = a.lean * 0.18
      for (const leg of legs) leg.position.y = 0.36 + hopY * 0.6
      // tay: đung đưa khi đi, vẫy, đưa ra phía trước
      const armSwing = sw * 0.55 * a.walk
      arms[0].rotation.x = armSwing - a.offer * 1.25
      arms[1].rotation.x = -armSwing - a.offer * 1.25
      const armIdle = Math.sin(t * 1.1 + off) * 0.06 * idle
      arms[0].rotation.z = -0.35 - armIdle + a.offer * 0.25 - a.happy * 0.5 * (0.6 + 0.4 * Math.sin(t * 9))
      arms[1].rotation.z = 0.35 + armIdle - a.offer * 0.25 + a.wave * (2.3 + Math.sin(t * 9) * 0.35) + a.happy * 0.5 * (0.6 + 0.4 * Math.sin(t * 9 + 1))
      // tai
      const hopVel = dt > 0 ? (a.hop - prevHop) / dt : 0
      prevHop = a.hop
      earLag = THREE.MathUtils.damp(earLag, THREE.MathUtils.clamp(-hopVel * 0.25, -0.6, 0.6), 7, dt)
      for (let i = 0; i < ears.length; i++) {
        const side = i === 0 ? -1 : 1
        const wig = Math.sin(t * (isBear ? 2 : 3) + i) * (isBear ? 0.04 : 0.08) + a.happy * Math.sin(t * 12 + i) * 0.15
        ears[i].rotation.x = wig + (isBear ? 0 : -0.1 * a.walk + earLag)
        if (!isBear) ears[i].rotation.z = -side * 0.18 + side * a.happy * 0.12
      }
      // nhìn
      // không nhìn ai thì thỉnh thoảng ngó quanh khu vườn
      let targetYaw = (Math.sin(t * 0.31 + off) * 0.28 + Math.sin(t * 0.83 + off * 2) * 0.1) * idle
      if (a.lookAt) {
        root.updateMatrixWorld()
        inv.copy(root.matrixWorld).invert()
        tmp.copy(a.lookAt).applyMatrix4(inv)
        targetYaw = THREE.MathUtils.clamp(Math.atan2(tmp.x, tmp.z), -1.0, 1.0)
      }
      headYaw = THREE.MathUtils.damp(headYaw, targetYaw, 5, dt)
      headPivot.rotation.y = headYaw
      headPivot.rotation.x = -a.lookUp * 0.45 + Math.sin(t * 1.3) * 0.02
      headPivot.rotation.z = Math.sin(t * 0.9 + (isBear ? 0 : 2)) * 0.05 + a.happy * 0.12 * Math.sin(t * 5)
      // chớp mắt
      nextBlink -= dt
      if (nextBlink <= 0 && blinkT < 0) {
        blinkT = 0
        nextBlink = 2 + Math.random() * 3.5
      }
      let eyeY = 1
      if (blinkT >= 0) {
        blinkT += dt
        eyeY = blinkT < 0.07 ? 1 - blinkT / 0.07 : blinkT < 0.14 ? (blinkT - 0.07) / 0.07 : 1
        if (blinkT >= 0.14) blinkT = -1
      }
      // cười tít mắt khi vui
      eyeY = Math.max(0.12, eyeY * (1 - a.happy * 0.55))
      for (const e of eyes) e.scale.y = eyeY
      blushMat.opacity = 0.45 + a.blush * 0.45
      for (const b of blushes) b.scale.set(1.3 + a.blush * 0.3, 0.8 + a.blush * 0.15, 1)
      // trái tim nhỏ lơ lửng
      if (smallHeart && smallHeart.visible) {
        smallHeart.position.y = 0.95 + Math.sin(t * 2.4) * 0.05
        smallHeart.rotation.y = Math.sin(t * 1.5) * 0.4
      }
    },
    reset(position, heading) {
      gsap.killTweensOf(anim)
      gsap.killTweensOf(root.position)
      gsap.killTweensOf(root.rotation)
      Object.assign(anim, { walk: 0, wave: 0, offer: 0, hop: 0, lean: 0, happy: 0, blush: 0, lookAt: null, lookUp: 0 })
      root.position.copy(position)
      root.rotation.set(0, heading, 0)
      if (smallHeart) {
        gsap.killTweensOf(smallHeart.scale)
        smallHeart.visible = false
        smallHeart.scale.setScalar(0.001)
      }
    },
    walkAlong(points, duration) {
      // đường đi bắt đầu từ vị trí lúc timeline thực sự chạy
      let curve = new THREE.CatmullRomCurve3([root.position.clone(), ...points])
      const p = { t: 0 }
      const tan = new THREE.Vector3()
      const tl = gsap.timeline({
        onStart: () => {
          curve = new THREE.CatmullRomCurve3([root.position.clone(), ...points])
        },
      })
      tl.to(anim, { walk: 1, duration: 0.35, ease: 'sine.out' }, 0)
      tl.to(
        p,
        {
          t: 1,
          duration,
          ease: 'sine.inOut',
          onUpdate: () => {
            curve.getPointAt(p.t, root.position)
            curve.getTangentAt(Math.min(p.t, 0.999), tan)
            const target = Math.atan2(tan.x, tan.z)
            root.rotation.y = lerpAngle(root.rotation.y, target, 0.15)
          },
        },
        0,
      )
      tl.to(anim, { walk: 0, duration: 0.4, ease: 'sine.in' }, duration - 0.35)
      return tl
    },
    face(target, duration = 0.6) {
      // giá trị dạng hàm được tính ở lần render đầu của tween (lúc nó bắt đầu)
      return gsap.to(root.rotation, {
        y: () => {
          const desired = Math.atan2(target.x - root.position.x, target.z - root.position.z)
          const start = root.rotation.y
          return start + Math.atan2(Math.sin(desired - start), Math.cos(desired - start))
        },
        duration,
        ease: 'sine.inOut',
      })
    },
  }
  return character
}

function lerpAngle(a: number, b: number, t: number) {
  const d = Math.atan2(Math.sin(b - a), Math.cos(b - a))
  return a + d * t
}

/** Đặt nhân vật lên mặt đất và lấy vị trí cho beat. */
export function v(x: number, y: number, z: number) {
  return new THREE.Vector3(x, y, z)
}
