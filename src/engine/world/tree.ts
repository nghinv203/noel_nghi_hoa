import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { QualitySettings } from '../quality'
import { auraSprite, palette, seeded, setShadows, sharedTime } from '../shared'
import { foliageMaterial, tierGeometry } from './foliage'
import { createGlows } from './glows'

export interface ChristmasTree {
  group: THREE.Group
  /** 0..1: phần đèn dây được thắp tuần tự từ gốc lên ngọn. */
  lit: { value: number }
  /** Độ sáng tổng của đèn dây. */
  boost: { value: number }
  star: THREE.Group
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

const LOBES = 9

/** Cây thông lớn ở trung tâm khu vườn. */
export function createChristmasTree(q: QualitySettings, height = 11): ChristmasTree {
  const group = new THREE.Group()
  const rand = seeded(21)

  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.45, 0.62, 1.8, 20),
    new THREE.MeshStandardMaterial({ color: '#8A6552', roughness: 0.9 }),
  )
  trunk.position.y = 0.9

  const tiers = Array.from({ length: 7 }, (_, i) => {
    const t = i / 6
    return {
      radius: THREE.MathUtils.lerp(4.25, 0.95, Math.pow(t, 0.92)),
      height: THREE.MathUtils.lerp(2.9, 2.1, t),
      y: 1.25 + t * (height - 3.3),
      tier: i,
      lobes: LOBES,
    }
  })
  const foliage = new THREE.Mesh(
    mergeGeometries(tiers.map((t, i) => tierGeometry({ ...t, segments: 126, rows: 5, top: i === tiers.length - 1 })))!,
    foliageMaterial(LOBES, 0.15),
  )
  group.add(trunk, foliage)
  setShadows(group, q, true, true)

  /** Điểm nằm ngay trên mặt lá: `edge` = 0 ở mép dưới của tầng, 1 ở đỉnh tầng. */
  const onTier = (i: number, ang: number, edge: number, out = 0) => {
    const t = tiers[i]
    const r = t.radius * (1 - edge) + out
    return new THREE.Vector3(Math.cos(ang) * r, t.y + edge * t.height, Math.sin(ang) * r)
  }

  // Quả châu treo ở đầu các cành (đỉnh sóng của mép lá), đều quanh thân nên góc nhìn nào cũng đẹp
  const ornColors = ['#EBCB8B', '#F6BFCF', '#CBB9EE', '#B5D2F0', '#DE8BA0', '#F6E8D2'].map((c) => new THREE.Color(c))
  const spots: { pos: THREE.Vector3; s: number }[] = []
  tiers.forEach((tier, i) => {
    if (i === tiers.length - 1) return
    for (let k = 0; k < LOBES; k++) {
      // sin(ang·LOBES + tier) = 1 → đầu cành thứ k
      const ang = (Math.PI / 2 - tier.tier + k * Math.PI * 2) / LOBES
      spots.push({ pos: onTier(i, ang, 0.02, 0.06).setY(tier.y - 0.32), s: THREE.MathUtils.lerp(0.6, 1.1, tier.radius / 4.25) + rand() * 0.25 })
      if (tier.radius > 2) spots.push({ pos: onTier(i, ang + Math.PI / LOBES, 0.3, 0.1), s: 0.6 + rand() * 0.3 })
    }
  })
  const orn = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.19, 18, 12),
    new THREE.MeshPhysicalMaterial({ roughness: 0.2, metalness: 0.35, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 2.2 }),
    spots.length,
  )
  const mtx = new THREE.Matrix4()
  spots.forEach((o, i) => {
    orn.setMatrixAt(i, mtx.makeScale(o.s, o.s, o.s).setPosition(o.pos))
    orn.setColorAt(i, ornColors[(i * 5 + Math.floor(i / 7)) % ornColors.length])
  })
  group.add(orn)

  // Đèn dây võng giữa các cành, thắp tuần tự từ gốc lên ngọn. Mỗi bóng = một hạt sáng + một quầng mềm.
  const lit = { value: 1 }
  const boost = { value: 1 }
  const bulbColors = ['#FFDD9E', '#FFB0C6', '#CBB8FF', '#FFF1D6'].map((c) => new THREE.Color(c))
  const bulbs: { pos: THREE.Vector3; color: THREE.Color; order: number }[] = []
  const spacing = q.tier === 'low' ? 0.62 : 0.42
  tiers.forEach((tier, i) => {
    const swags = Math.max(4, Math.round(tier.radius * 2))
    const n = Math.round((tier.radius * 0.62 * Math.PI * 2) / spacing)
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2
      const sag = Math.abs(Math.sin((a * swags) / 2 + i)) // 0 ở chỗ móc, 1 ở giữa dây võng
      bulbs.push({
        pos: onTier(i, a, 0.5 - sag * 0.14, 0.05),
        color: bulbColors[k % bulbColors.length],
        order: (i + k / n) / tiers.length,
      })
    }
  })
  const bulbGeo = new THREE.SphereGeometry(0.06, 8, 6)
  const bulbMesh = new THREE.InstancedMesh(
    bulbGeo,
    new THREE.ShaderMaterial({
      uniforms: { uTime: sharedTime, uLit: lit, uBoost: boost },
      vertexShader: /* glsl */ `
        attribute vec2 aLamp;
        varying vec3 vColor;
        uniform float uTime, uLit, uBoost;
        void main() {
          float on = smoothstep(aLamp.x - 0.03, aLamp.x, uLit);
          float blink = 0.75 + 0.25 * sin(uTime * (1.2 + aLamp.y) + aLamp.y * 30.0);
          vColor = instanceColor * mix(0.2, blink * uBoost, on) * 2.2;
          gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vColor;
        void main() {
          gl_FragColor = vec4(vColor, 1.0);
          #include <colorspace_fragment>
        }`,
    }),
    bulbs.length,
  )
  const lamp = new Float32Array(bulbs.length * 2)
  bulbs.forEach((b, i) => {
    bulbMesh.setMatrixAt(i, mtx.makeTranslation(b.pos.x, b.pos.y, b.pos.z))
    bulbMesh.setColorAt(i, b.color)
    lamp.set([b.order, rand()], i * 2)
  })
  bulbGeo.setAttribute('aLamp', new THREE.InstancedBufferAttribute(lamp, 2))
  const halo = createGlows(
    bulbs.map((b) => ({ pos: b.pos.clone().multiply(new THREE.Vector3(1.03, 1, 1.03)), size: 0.62, color: b.color, opacity: 0.62, order: b.order })),
    { twinkle: 1.6, depth: 0.45, level: boost, lit },
  )
  group.add(bulbMesh, halo.mesh)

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
  star.add(auraSprite('#FFE3A0', 5, 0.85, 0.9))
  star.position.y = topY
  group.add(star)

  const light = new THREE.PointLight('#FFC98A', 14, 22, 1.2)
  light.position.set(0, height * 0.4, 6.5)
  group.add(light)

  return { group, lit, boost, star, topY }
}
