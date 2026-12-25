import * as THREE from 'three'
import { gsap } from 'gsap'
import type { QualitySettings } from '../quality'
import { blobShadow, glowSprite, mergeParts, setShadows, type Part } from '../shared'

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
  /** Phản ứng vui khi được chạm vào. */
  react(): void
  reset(position: THREE.Vector3, heading: number): void
  /** Đi theo đường cong; trả về timeline. */
  walkAlong(points: THREE.Vector3[], duration: number): gsap.core.Timeline
  face(target: THREE.Vector3, duration?: number): gsap.core.Tween
}

/** Mắt, mũi, miệng: bóng ướt nhẹ. Màu nằm ở đỉnh nên cả hai bạn dùng chung. */
const GLOSS = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.18, clearcoat: 1 })

/** Vải nhung: viền lông bắt sáng mềm quanh người (thay lớp sheen vốn tốn thêm một lượt tra môi trường). */
function plush(rim: THREE.ColorRepresentation) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88 })
  const uRim = { value: new THREE.Color(rim) }
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uRim = uRim
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uRim;').replace(
      '#include <opaque_fragment>',
      `float fuzz = pow(1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0), 2.6);
      outgoingLight += uRim * fuzz * (0.12 + 0.5 * dot(totalDiffuse, vec3(0.333)));
      #include <opaque_fragment>`,
    )
  }
  return m
}

/** Thân có mảng bụng sáng tô thẳng lên mặt cầu, mép mềm (hai khối cầu lồng nhau sẽ cắt nhau thành mép xé). */
function bellyTorsoGeometry(fur: THREE.Color, belly: THREE.Color) {
  const g = new THREE.SphereGeometry(0.5, 64, 48)
  const p = g.attributes.position
  const colors = new Float32Array(p.count * 3)
  const c = new THREE.Color()
  for (let i = 0; i < p.count; i++) {
    const d = p.getZ(i) > 0 ? Math.hypot(p.getX(i) / 0.36, (p.getY(i) + 0.05) / 0.37) : 2
    c.copy(belly).lerp(fur, THREE.MathUtils.smoothstep(d, 0.88, 1.04))
    colors.set([c.r, c.g, c.b], i * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  return g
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
  const fur = isBear ? '#B98B6E' : '#EFE1E8'
  const cream = isBear ? '#F7E4CD' : '#FFFFFF'
  const inner = isBear ? '#A97755' : '#F3AFC1'
  const scarf = isBear ? '#CB5A72' : '#AE98E0'
  const scarfDark = isBear ? '#B2475F' : '#977FD1'
  const dark = '#2B1F2A'
  const plushMat = plush(isBear ? '#FFD9B8' : '#FFFFFF')
  const ball = (r: number, w = 20, h = 14) => new THREE.SphereGeometry(r, w, h)
  const soft = (parts: Part[], mat: THREE.Material = plushMat) => new THREE.Mesh(mergeParts(parts), mat)

  const root = new THREE.Group()
  const bodyPivot = new THREE.Group()
  root.add(bodyPivot)

  // Thân + khăn quàng (hai đuôi khăn có sọc) + đuôi
  bodyPivot.add(
    soft([
      { geo: bellyTorsoGeometry(new THREE.Color(fur), new THREE.Color(cream)), color: fur, pos: [0, 0.72, 0], scale: [1, 1.12, 0.92] },
      { geo: new THREE.TorusGeometry(0.36, 0.105, 16, 40), color: scarf, pos: [0, 1.18, 0], rot: [Math.PI / 2, 0, 0], scale: [1, 1, 1.15] },
      { geo: new THREE.CapsuleGeometry(0.085, 0.3, 6, 12), color: scarf, pos: [0.2, 0.98, 0.4], rot: [-0.2, 0, 0.16], scale: [1, 1, 0.5] },
      { geo: new THREE.CapsuleGeometry(0.08, 0.2, 6, 12), color: scarfDark, pos: [0.08, 1.02, 0.42], rot: [-0.2, 0, -0.14], scale: [1, 1, 0.5] },
      { geo: ball(0.1), color: scarfDark, pos: [0.15, 1.15, 0.43], scale: [1, 0.85, 0.7] },
      { geo: ball(isBear ? 0.1 : 0.15), color: isBear ? fur : cream, pos: [0, 0.45, -0.46] },
    ]),
  )

  // Đầu
  const headPivot = new THREE.Group()
  headPivot.position.y = 1.22
  bodyPivot.add(headPivot)
  const headParts: Part[] = [{ geo: ball(0.5, 48, 36), color: fur, pos: [0, 0.38, 0], scale: [1.05, 0.95, 0.95] }]
  /** Miệng cười chữ "ω" nhỏ: hai cung tròn cạnh nhau. */
  const smile = (y: number, z: number, r: number): Part[] =>
    [-1, 1].map((sx) => ({ geo: new THREE.TorusGeometry(r, r * 0.2, 6, 12, Math.PI), color: '#6B4350', pos: [sx * r, y, z], rot: [0.15, 0, Math.PI] }))
  const faceParts: Part[] = isBear
    ? [{ geo: ball(0.055), color: dark, pos: [0, 0.34, 0.565], scale: [1.35, 0.9, 0.8] }, ...smile(0.265, 0.565, 0.036)]
    : [{ geo: ball(0.04), color: '#EE8FA8', pos: [0, 0.33, 0.505], scale: [1.25, 0.85, 0.8] }, ...smile(0.275, 0.507, 0.03)]
  if (isBear) headParts.push({ geo: ball(0.17), color: cream, pos: [0, 0.27, 0.43], scale: [1.25, 0.85, 0.8] })
  else {
    headParts.push({ geo: ball(0.13), color: cream, pos: [0, 0.26, 0.42], scale: [1.3, 0.8, 0.7] })
    // mũ nồi lavender có quả bông
    headParts.push({ geo: new THREE.SphereGeometry(0.2, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), color: scarf, pos: [-0.24, 0.74, 0.05], rot: [0, 0, 0.4], scale: [1.3, 0.55, 1.2] })
    headParts.push({ geo: ball(0.07), color: cream, pos: [-0.3, 0.86, 0.05] })
  }
  headPivot.add(soft(headParts), soft(faceParts, GLOSS))

  // Mắt to có hai điểm sáng
  const eyes: THREE.Object3D[] = []
  for (const sx of [-1, 1]) {
    const eye = soft(
      [
        { geo: ball(0.078, 24, 18), color: dark, scale: [1, 1.15, 0.6] },
        { geo: ball(0.024, 10, 8), color: '#ffffff', pos: [0.024, 0.034, 0.036] },
        { geo: ball(0.012, 8, 6), color: '#ffffff', pos: [-0.022, -0.03, 0.04] },
      ],
      GLOSS,
    )
    eye.position.set(sx * 0.18, 0.43, 0.44)
    headPivot.add(eye)
    eyes.push(eye)
  }
  // Má hồng
  const blushMat = new THREE.MeshBasicMaterial({ color: '#F58BA8', transparent: true, opacity: 0.55, depthWrite: false })
  const blushes: THREE.Mesh[] = []
  for (const sx of [-1, 1]) {
    const b = new THREE.Mesh(new THREE.CircleGeometry(0.075, 32), blushMat)
    b.position.set(sx * 0.29, 0.31, 0.43)
    b.rotation.y = sx * 0.55
    b.scale.set(1.3, 0.8, 1)
    headPivot.add(b)
    blushes.push(b)
  }

  // Tai
  const ears: THREE.Object3D[] = []
  for (const sx of [-1, 1]) {
    const ear = isBear
      ? soft([
          { geo: ball(0.15), color: fur, scale: [1, 1, 0.6] },
          { geo: ball(0.09), color: inner, pos: [0, 0, 0.055], scale: [1, 1, 0.45] },
        ])
      : soft([
          { geo: new THREE.CapsuleGeometry(0.11, 0.55, 8, 20), color: fur, pos: [0, 0.32, 0], scale: [1, 1, 0.55] },
          { geo: new THREE.CapsuleGeometry(0.06, 0.45, 6, 14), color: inner, pos: [0, 0.32, 0.045], scale: [1, 1, 0.4] },
        ])
    ear.position.set(sx * (isBear ? 0.33 : 0.17), 0.78, isBear ? 0 : -0.02)
    ear.rotation.z = isBear ? 0 : -sx * 0.18
    headPivot.add(ear)
    ears.push(ear)
  }

  // Tay (đầu tay sáng màu) và chân
  const arms: THREE.Object3D[] = []
  const legs: THREE.Object3D[] = []
  for (const sx of [-1, 1]) {
    const arm = soft([
      { geo: new THREE.CapsuleGeometry(0.115, 0.3, 8, 18), color: fur, pos: [0, -0.2, 0] },
      { geo: ball(0.1), color: cream, pos: [0, -0.39, 0.035], scale: [0.95, 0.8, 0.95] },
    ])
    arm.position.set(sx * 0.44, 1.0, 0.02)
    arm.rotation.z = sx * 0.35
    bodyPivot.add(arm)
    arms.push(arm)
    const leg = soft([
      { geo: new THREE.CapsuleGeometry(0.135, 0.16, 6, 18), color: fur, pos: [0, -0.14, 0] },
      { geo: ball(0.155), color: isBear ? fur : cream, pos: [0, -0.28, 0.06], scale: [1, 0.6, 1.35] },
    ])
    leg.position.set(sx * 0.22, 0.36, 0)
    root.add(leg)
    legs.push(leg)
  }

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
        // gấu đứng nghiêng với người xem: quay mặt tim ra ngoài, nếu không chỉ thấy cạnh dày
        smallHeart.rotation.y = -Math.PI / 2 + Math.sin(t * 1.5) * 0.4
      }
    },
    react() {
      if (gsap.isTweening(anim)) return // đang diễn theo câu chuyện thì không chen ngang
      const { happy, blush } = anim
      gsap
        .timeline()
        .to(anim, { happy: 1, blush: 1, duration: 0.25 }, 0)
        .to(anim, { hop: 0.8, duration: 0.24, ease: 'power2.out', yoyo: true, repeat: 3 }, 0)
        .to(anim, { happy, blush, duration: 0.8, ease: 'sine.inOut' }, 1.3)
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
