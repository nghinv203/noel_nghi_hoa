import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import type { QualitySettings } from '../quality'
import { mergeParts, setShadows, type Part } from '../shared'
import { createGlows, createSmoke, type GlowPoint } from './glows'
import { layout, paths } from './layout'
import { groundHeight } from './terrain'

const SNOW = '#FBF8FC'
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d)
const soft = (w: number, h: number, d: number, r: number) => new RoundedBoxGeometry(w, h, d, 2, r)

/* ---------------- Nhà gỗ ---------------- */
const W = 3.2
const D = 2.8
const EAVE = 2.1
const RIDGE = 3.7

function houseParts(wall: string, roof: string): Part[] {
  const front = new THREE.Shape([
    new THREE.Vector2(-W / 2, 0),
    new THREE.Vector2(W / 2, 0),
    new THREE.Vector2(W / 2, EAVE),
    new THREE.Vector2(0, RIDGE),
    new THREE.Vector2(-W / 2, EAVE),
  ])
  const walls = new THREE.ExtrudeGeometry(front, { depth: D, bevelEnabled: false }).translate(0, 0, -D / 2)
  const trim = new THREE.Color(wall).lerp(new THREE.Color('#ffffff'), 0.65)
  const parts: Part[] = [
    { geo: walls, color: wall },
    { geo: soft(W + 0.5, 0.2, D + 0.5, 0.09), color: SNOW, pos: [0, 0.05, 0] },
    // cửa vòm + tay nắm + bậc thềm
    { geo: box(0.72, 1.1, 0.1), color: '#8F5F4E', pos: [0, 0.65, D / 2] },
    { geo: new THREE.CylinderGeometry(0.36, 0.36, 0.1, 20, 1, false, -Math.PI / 2, Math.PI), color: '#8F5F4E', pos: [0, 1.2, D / 2], rot: [-Math.PI / 2, 0, 0] },
    { geo: new THREE.SphereGeometry(0.04, 8, 6), color: '#E9D3A6', pos: [0.22, 0.7, D / 2 + 0.07] },
    // vòng nguyệt quế trên cửa
    { geo: new THREE.TorusGeometry(0.17, 0.055, 8, 18), color: '#4C8168', pos: [0, 1.17, D / 2 + 0.08] },
    { geo: new THREE.SphereGeometry(0.06, 8, 6), color: '#C2526B', pos: [0, 1.01, D / 2 + 0.13] },
    // ống khói
    { geo: box(0.44, 1.3, 0.44), color: roof, pos: [0.85, 3.45, -0.45] },
    { geo: soft(0.6, 0.18, 0.6, 0.08), color: SNOW, pos: [0.85, 4.14, -0.45] },
  ]
  // hai mái dốc, mỗi bên một tấm ngói + một lớp tuyết dày mép tròn
  const pitch = Math.atan2(RIDGE - EAVE, W / 2)
  const len = Math.hypot(RIDGE - EAVE, W / 2) + 0.42
  for (const side of [-1, 1]) {
    const at = (along: number, lift: number): [number, number, number] => [
      side * (Math.cos(pitch) * along + Math.sin(pitch) * lift),
      RIDGE - Math.sin(pitch) * along + Math.cos(pitch) * lift,
      0,
    ]
    parts.push({ geo: box(len, 0.13, D + 0.6), color: roof, pos: at(len / 2 - 0.03, 0.06), rot: [0, 0, -side * pitch] })
    parts.push({ geo: soft(len * 0.86, 0.24, D + 0.5, 0.11), color: SNOW, pos: at(len * 0.41, 0.2), rot: [0, 0, -side * pitch] })
  }
  // khung + song cửa sổ
  for (const [x, z, turn] of [[-0.98, D / 2, 0], [0.98, D / 2, 0], [W / 2, 0, Math.PI / 2], [-W / 2, 0, -Math.PI / 2]]) {
    const out = (dx: number, dy: number, dz: number): [number, number, number] =>
      turn === 0 ? [x + dx, 1.3 + dy, z + dz] : [x + Math.sign(turn) * dz, 1.3 + dy, z + dx]
    const rot: [number, number, number] = [0, turn, 0]
    parts.push({ geo: box(0.06, 0.7, 0.08), color: trim, pos: out(0, 0, 0.05), rot })
    parts.push({ geo: box(0.62, 0.05, 0.08), color: trim, pos: out(0, 0.02, 0.05), rot })
    parts.push({ geo: box(0.8, 0.07, 0.1), color: trim, pos: out(0, 0.37, 0.05), rot })
    for (const s of [-1, 1]) parts.push({ geo: box(0.07, 0.76, 0.1), color: trim, pos: out(s * 0.36, 0, 0.05), rot })
    parts.push({ geo: soft(0.86, 0.13, 0.22, 0.055), color: SNOW, pos: out(0, -0.39, 0.1), rot })
  }
  return parts
}

/** Ô kính phát sáng (tách riêng vì độ sáng đổi theo cảnh). */
function windowParts(): Part[] {
  const glass = '#FFD9A0'
  const parts: Part[] = [{ geo: new THREE.CircleGeometry(0.24, 24), color: glass, pos: [0, 2.55, D / 2 + 0.015] }]
  for (const [x, z, turn] of [[-0.98, D / 2, 0], [0.98, D / 2, 0], [W / 2, 0, Math.PI / 2], [-W / 2, 0, -Math.PI / 2]]) {
    const n = 0.02
    parts.push({
      geo: new THREE.PlaneGeometry(0.68, 0.72),
      color: glass,
      pos: [x + (turn === 0 ? 0 : Math.sign(turn) * n), 1.3, z + (turn === 0 ? n : 0)],
      rot: [0, turn, 0],
    })
  }
  return parts
}

/* ---------------- Ghế gỗ ---------------- */
function benchParts(): Part[] {
  const wood = '#B98663'
  const iron = '#6F5668'
  const parts: Part[] = [{ geo: soft(2.3, 0.12, 0.52, 0.055), color: SNOW, pos: [0, 0.63, 0] }]
  for (let i = 0; i < 3; i++) parts.push({ geo: soft(2.4, 0.07, 0.17, 0.025), color: wood, pos: [0, 0.55, -0.2 + i * 0.2] })
  for (let i = 0; i < 3; i++) parts.push({ geo: soft(2.4, 0.13, 0.06, 0.025), color: wood, pos: [0, 0.78 + i * 0.19, -0.33 - i * 0.025], rot: [-0.12, 0, 0] })
  parts.push({ geo: soft(2.42, 0.1, 0.14, 0.045), color: SNOW, pos: [0, 1.25, -0.39] })
  for (const x of [-1.05, 1.05]) {
    parts.push({ geo: box(0.08, 0.55, 0.5), color: iron, pos: [x, 0.27, -0.1] })
    parts.push({ geo: box(0.08, 0.75, 0.06), color: iron, pos: [x, 0.87, -0.38], rot: [-0.12, 0, 0] })
    parts.push({ geo: soft(0.09, 0.07, 0.6, 0.03), color: wood, pos: [x, 0.86, -0.08] })
  }
  return parts
}

/* ---------------- Đèn lồng ---------------- */
function lanternParts(): Part[] {
  const iron = '#6B5166'
  const parts: Part[] = [
    { geo: new THREE.CylinderGeometry(0.13, 0.17, 0.12, 12), color: iron, pos: [0, 0.06, 0] },
    { geo: new THREE.CylinderGeometry(0.04, 0.055, 1.4, 10), color: iron, pos: [0, 0.75, 0] },
    { geo: new THREE.CylinderGeometry(0.2, 0.1, 0.07, 4, 1).rotateY(Math.PI / 4), color: iron, pos: [0, 1.48, 0] },
    { geo: new THREE.CylinderGeometry(0.06, 0.27, 0.16, 4, 1).rotateY(Math.PI / 4), color: iron, pos: [0, 1.99, 0] },
    { geo: new THREE.SphereGeometry(0.24, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), color: SNOW, pos: [0, 2.0, 0], scale: [1, 0.62, 1] },
  ]
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    parts.push({ geo: box(0.025, 0.42, 0.025), color: iron, pos: [x * 0.15, 1.71, z * 0.15] })
  }
  return parts
}

export interface Village {
  group: THREE.Group
  lanternLights: THREE.PointLight[]
  spots: { x: number; z: number; r: number }[]
  update(level: number): void
}

export function createVillage(q: QualitySettings): Village {
  const group = new THREE.Group()
  const spots: Village['spots'] = []
  const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 })

  /* Nhà: cả xóm là hai lần vẽ (phần sơn + ô kính) */
  const solid: Part[] = []
  const glass: Part[] = []
  const chimneys: THREE.Vector3[] = []
  const windowGlow: GlowPoint[] = []
  for (const h of layout.houses) {
    const heading = h.rot + Math.atan2(-h.x, -h.z) // nhìn về phía cây
    const place = new THREE.Matrix4().makeRotationY(heading).setPosition(h.x, groundHeight(h.x, h.z), h.z)
    const color = '#fff' // màu đã nằm ở đỉnh
    solid.push({ geo: mergeParts(houseParts(h.wall, h.roof)).applyMatrix4(place), color })
    glass.push({ geo: mergeParts(windowParts()).applyMatrix4(place), color })
    chimneys.push(new THREE.Vector3(0.85, 4.25, -0.45).applyMatrix4(place))
    for (const x of [-0.98, 0.98]) windowGlow.push({ pos: new THREE.Vector3(x, 1.3, D / 2 + 0.3).applyMatrix4(place), size: 1.9, color: '#FFC27A', opacity: 0.5 })
    spots.push({ x: h.x, z: h.z, r: 3.6 })
  }
  const houses = new THREE.Mesh(mergeParts(solid), paint)
  setShadows(houses, q, true, true)
  const glassMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, emissive: '#FFB45E', emissiveIntensity: 1 })
  group.add(houses, new THREE.Mesh(mergeParts(glass), glassMat), createSmoke(chimneys))

  /* Ghế gỗ ở khoảng trống tỏ tình */
  const bench = new THREE.Mesh(mergeParts(benchParts()), paint)
  bench.position.copy(layout.confession).add(new THREE.Vector3(-2.6, 0, -2.6))
  bench.rotation.y = 0.5
  setShadows(bench, q, true, true)
  group.add(bench)
  spots.push({ x: bench.position.x, z: bench.position.z, r: 1.5 })

  /* Đèn lồng dọc lối đi */
  const at: THREE.Vector3[] = []
  paths.forEach((seg, s) => {
    // lối vào chính: đèn đứng xa lề hơn vì máy quay đi dọc giữa hai hàng đèn
    const side = s === 0 ? 3.5 : 1.7
    const curve = new THREE.CatmullRomCurve3(seg)
    const n = Math.max(2, Math.floor(curve.getLength() / 4.5))
    for (let i = 0; i <= n; i++) {
      const p = curve.getPointAt(i / n)
      const tan = curve.getTangentAt(i / n)
      p.add(new THREE.Vector3(-tan.z, 0, tan.x).multiplyScalar(i % 2 === 0 ? side : -side))
      // máy quay cảnh trái tim pha lê đứng ở đây
      if (Math.hypot(p.x - layout.crystal.x, p.z - layout.crystal.z - 6) < 5.5) continue
      p.y = groundHeight(p.x, p.z)
      at.push(p)
      spots.push({ x: p.x, z: p.z, r: 0.45 })
    }
  })
  const lampMat = new THREE.MeshStandardMaterial({ color: '#FFF3DA', emissive: '#FFB765', emissiveIntensity: 1.6 })
  const frames = new THREE.InstancedMesh(mergeParts(lanternParts()), paint, at.length)
  const lamps = new THREE.InstancedMesh(box(0.26, 0.4, 0.26).translate(0, 1.71, 0), lampMat, at.length)
  const m = new THREE.Matrix4()
  at.forEach((p, i) => {
    m.makeTranslation(p.x, p.y, p.z)
    frames.setMatrixAt(i, m)
    lamps.setMatrixAt(i, m)
  })
  frames.castShadow = q.shadows
  group.add(frames, lamps)

  // quầng sáng: cửa sổ + đèn lồng (một quầng gắt nhỏ trong một quầng rộng cho ấm)
  const lampGlow = at.flatMap((p) => {
    const pos = p.clone().setY(p.y + 1.7)
    return [
      { pos, size: 3.4, color: '#FFB56B', opacity: 0.42 },
      { pos, size: 1.2, color: '#FFE2B0', opacity: 0.7 },
    ]
  })
  const glows = createGlows([...windowGlow, ...lampGlow], { twinkle: 3, depth: 0.12 })
  group.add(glows.mesh)

  // chỉ vài đèn lồng có PointLight thật để giữ hiệu năng
  const lanternLights: THREE.PointLight[] = []
  const real = q.tier === 'low' ? 2 : 4
  for (let i = 0; i < real; i++) {
    const p = at[Math.floor((i / real) * at.length)]
    const l = new THREE.PointLight('#FFC77A', 6, 8, 1.5)
    l.position.set(p.x, p.y + 1.7, p.z)
    group.add(l)
    lanternLights.push(l)
  }

  return {
    group,
    lanternLights,
    spots,
    update(level) {
      lampMat.emissiveIntensity = 0.5 + 1.6 * level
      glassMat.emissiveIntensity = 0.45 + 1.2 * level
      glows.level.value = 0.4 + 0.7 * level
      for (const l of lanternLights) l.intensity = 2 + 7 * level
    },
  }
}
