import * as THREE from 'three'
import type { QualitySettings } from '../quality'
import { glowSprite, palette, seeded, setShadows, sharedTime } from '../shared'

export interface ChristmasTree {
  group: THREE.Group
  /** 0..1: phần đèn dây được thắp tuần tự từ gốc lên ngọn. */
  lit: { value: number }
  /** Độ sáng tổng của đèn dây. */
  boost: { value: number }
  star: THREE.Group
  starGlow: THREE.Sprite
  light: THREE.PointLight
  topY: number
}

function starShape(outer: number, inner: number) {
  const s = new THREE.Shape()
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outer : inner
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2
    const x = Math.cos(a) * r
    const y = Math.sin(a) * r
    if (i === 0) s.moveTo(x, y)
    else s.lineTo(x, y)
  }
  s.closePath()
  return s
}

export function createStarMesh(size: number, material: THREE.Material) {
  const geo = new THREE.ExtrudeGeometry(starShape(size, size * 0.45), {
    depth: size * 0.25,
    bevelEnabled: true,
    bevelThickness: size * 0.12,
    bevelSize: size * 0.08,
    bevelSegments: 3,
  })
  geo.center()
  return new THREE.Mesh(geo, material)
}

/** Cây thông lớn ở trung tâm khu vườn. */
export function createChristmasTree(q: QualitySettings, height = 11): ChristmasTree {
  const group = new THREE.Group()
  const rand = seeded(21)

  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.45, 0.6, 1.6, 12),
    new THREE.MeshStandardMaterial({ color: palette.wood, roughness: 0.9 }),
  )
  trunk.position.y = 0.8
  group.add(trunk)

  // Các tầng lá: cone có mép gợn sóng + phủ tuyết bằng vertex color
  const tiers = 6
  const pineMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, flatShading: false })
  const pineA = new THREE.Color('#2F5D50')
  const pineB = new THREE.Color('#3E7465')
  const snowC = new THREE.Color('#F4F1F6')
  const tierMeshes: THREE.Mesh[] = []
  for (let i = 0; i < tiers; i++) {
    const t = i / (tiers - 1)
    const radius = THREE.MathUtils.lerp(4.2, 1.1, t)
    const h = THREE.MathUtils.lerp(3.2, 2.2, t)
    const y = 1.4 + t * (height - 3.6)
    // đủ hàng đỉnh theo chiều cao để viền tuyết ở đầu cành gọn, không bị nội suy kéo thành vệt dài
    const geo = new THREE.ConeGeometry(radius, h, 64, 18, true)
    const pos = geo.attributes.position as THREE.BufferAttribute
    const colors = new Float32Array(pos.count * 3)
    const c = new THREE.Color()
    for (let v = 0; v < pos.count; v++) {
      const px = pos.getX(v)
      const py = pos.getY(v)
      const pz = pos.getZ(v)
      const ang = Math.atan2(pz, px)
      const edge = (py + h / 2) / h // 0 ở mép dưới, 1 ở đỉnh
      // mép dưới lượn tròn như cành lá rủ (sóng mềm, không có mũi nhọn)
      const lobe = Math.pow(0.5 + 0.5 * Math.sin(ang * 9 + i), 1.6)
      const wave = 1 + (lobe - 0.5) * 0.08 * (1 - edge)
      pos.setX(v, px * wave)
      pos.setZ(v, pz * wave)
      pos.setY(v, py - lobe * 0.2 * (1 - edge))
      // tuyết chỉ đọng thành mảng ở đầu cành (dải sát mép dưới), không chạy dọc thân thành vệt
      const n = Math.sin(ang * 7 + i * 2.3) * 0.6 + Math.sin(ang * 13 + i) * 0.4
      const snowy = THREE.MathUtils.smoothstep(n, 0.25, 0.95) * (1 - THREE.MathUtils.smoothstep(edge, 0.04, 0.16))
      c.copy(pineA).lerp(pineB, rand() * 0.6).lerp(snowC, snowy * 0.7)
      colors.set([c.r, c.g, c.b], v * 3)
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    // pháp tuyến của hình nón trơn (bỏ qua gợn mép): ánh sáng trải đều, không thành dải sáng chạy dọc thân
    const nrm = geo.attributes.normal as THREE.BufferAttribute
    const slope = Math.atan2(radius, h)
    for (let v = 0; v < pos.count; v++) {
      const ang = Math.atan2(pos.getZ(v), pos.getX(v))
      nrm.setXYZ(v, Math.cos(ang) * Math.cos(slope), Math.sin(slope), Math.sin(ang) * Math.cos(slope))
    }
    const m = new THREE.Mesh(geo, pineMat)
    m.position.y = y + h / 2
    group.add(m)
    tierMeshes.push(m)
  }
  setShadows(group, q, true, true)

  // Quả châu (instanced)
  const ornColors = [palette.gold, palette.pink, palette.lavender, palette.babyBlue, palette.rose, palette.champagne]
  const ornCount = 70
  const orn = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.2, 16, 12),
    new THREE.MeshPhysicalMaterial({ roughness: 0.18, metalness: 0.55, clearcoat: 1, clearcoatRoughness: 0.1 }),
    ornCount,
  )
  const mtx = new THREE.Matrix4()
  const v3 = new THREE.Vector3()
  for (let i = 0; i < ornCount; i++) {
    const t = rand()
    const y = 1.6 + t * (height - 4.2)
    const r = THREE.MathUtils.lerp(3.7, 0.8, t) * 0.92
    const a = rand() * Math.PI * 2
    v3.set(Math.cos(a) * r, y, Math.sin(a) * r)
    const s = 0.8 + rand() * 0.7
    mtx.makeScale(s, s, s).setPosition(v3)
    orn.setMatrixAt(i, mtx)
    orn.setColorAt(i, ornColors[i % ornColors.length])
  }
  group.add(orn)

  // Đèn dây xoắn quanh cây: shader riêng để bật tuần tự và nhấp nháy
  const bulbCount = q.tier === 'low' ? 140 : 220
  const lit = { value: 1 }
  const boost = { value: 1 }
  const bulbGeo = new THREE.SphereGeometry(0.075, 8, 6)
  const order = new Float32Array(bulbCount)
  const phase = new Float32Array(bulbCount)
  const bulbs = new THREE.InstancedMesh(
    bulbGeo,
    new THREE.ShaderMaterial({
      uniforms: { uTime: sharedTime, uLit: lit, uBoost: boost },
      vertexShader: /* glsl */ `
        attribute float aOrder; attribute float aPhase;
        varying vec3 vColor; varying float vOn;
        uniform float uTime, uLit, uBoost;
        void main() {
          vColor = instanceColor;
          float on = smoothstep(aOrder - 0.03, aOrder, uLit);
          float blink = 0.7 + 0.3 * sin(uTime * (1.2 + aPhase) + aPhase * 30.0);
          vOn = mix(0.18, blink * uBoost, on);
          gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vColor; varying float vOn;
        void main() {
          gl_FragColor = vec4(vColor * vOn * 2.2, 1.0);
          #include <colorspace_fragment>
        }`,
    }),
    bulbCount,
  )
  const bulbColors = [new THREE.Color('#FFE4B0'), new THREE.Color('#FFC2D1'), new THREE.Color('#D9CCFF'), new THREE.Color('#FFF6E8')]
  const turns = 7
  for (let i = 0; i < bulbCount; i++) {
    const t = i / bulbCount
    const y = 1.5 + t * (height - 4)
    const r = THREE.MathUtils.lerp(4.0, 0.9, t) * 0.97
    const a = t * Math.PI * 2 * turns
    v3.set(Math.cos(a) * r, y + Math.sin(a * 3) * 0.08, Math.sin(a) * r)
    mtx.makeTranslation(v3.x, v3.y, v3.z)
    bulbs.setMatrixAt(i, mtx)
    bulbs.setColorAt(i, bulbColors[i % bulbColors.length])
    order[i] = t
    phase[i] = rand()
  }
  bulbGeo.setAttribute('aOrder', new THREE.InstancedBufferAttribute(order, 1))
  bulbGeo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phase, 1))
  group.add(bulbs)

  // Ngôi sao trên ngọn
  const topY = height + 0.2
  const star = new THREE.Group()
  const starMesh = createStarMesh(
    0.75,
    new THREE.MeshStandardMaterial({
      color: palette.gold,
      emissive: new THREE.Color('#FFD98A'),
      emissiveIntensity: 1.2,
      metalness: 0.6,
      roughness: 0.25,
    }),
  )
  star.add(starMesh)
  const starGlow = glowSprite('#FFE3A8', 4.5, 0.85, 0.9)
  star.add(starGlow)
  star.position.y = topY
  group.add(star)

  const light = new THREE.PointLight('#FFC98A', 14, 22, 1.2)
  light.position.set(0, height * 0.4, 6.5)
  group.add(light)

  return { group, lit, boost, star, starGlow, light, topY }
}
