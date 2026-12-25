import * as THREE from 'three'
import type { QualitySettings } from '../quality'
import { applySway, auraSprite, mergeParts, palette, seeded, setShadows, type Part } from '../shared'
import { GLOW_TREE, layout } from './layout'
import { groundHeight } from './terrain'

/* ---------------- Hoa pastel ---------------- */

/** Một bông gồm cánh + nhuỵ + cuống + lá trong cùng một hình. Cánh để trắng: màu từng bông lấy từ instanceColor. */
function flowerGeometry() {
  // cánh mập, đầu hơi vểnh lên
  const petal = new THREE.SphereGeometry(0.11, 10, 4).scale(1.05, 0.42, 1.55).translate(0, 0, 0.14)
  const p = petal.attributes.position
  const shade = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) {
    const out = Math.min(1, Math.max(0, p.getZ(i) / 0.3))
    p.setY(i, p.getY(i) + out * out * 0.075)
    const k = 0.78 + 0.22 * out // gốc cánh đậm hơn đầu cánh
    shade.set([k, k * 0.97, k], i * 3)
  }
  petal.computeVertexNormals()
  petal.setAttribute('color', new THREE.BufferAttribute(shade, 3))
  const parts: Part[] = []
  for (let i = 0; i < 5; i++) parts.push({ geo: petal, color: '#fff', pos: [0, 0.55, 0], rot: [0, (i / 5) * Math.PI * 2, 0] })
  parts.push({ geo: new THREE.SphereGeometry(0.075, 12, 5, 0, Math.PI * 2, 0, Math.PI * 0.6), color: palette.gold, pos: [0, 0.57, 0] })
  parts.push({ geo: new THREE.CylinderGeometry(0.016, 0.022, 0.55, 5, 1, true), color: '#6A9C7E', pos: [0, 0.275, 0] })
  for (const s of [-1, 1]) {
    parts.push({ geo: new THREE.SphereGeometry(0.1, 6, 4), color: '#79AB8B', pos: [s * 0.09, 0.17, 0], rot: [0, 0, s * 0.6], scale: [1, 0.22, 0.45] })
  }
  const g = mergeParts(parts)
  // aTint = 1 ở cánh hoa: chỉ cánh nhận màu riêng
  const petals = petal.attributes.position.count * 5
  g.setAttribute('aTint', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(1, 0, petals), 1))
  return g
}

const FLOWER_COLORS = ['#F9BFD0', '#EE9DB6', '#CDB6F2', '#B4D3F4', '#FFF1E6', '#F6D59A'].map((c) => new THREE.Color(c))

/** Mỗi luống là một InstancedMesh riêng để luống ngoài khung hình không phải vẽ. */
export function createFlowers(q: QualitySettings): THREE.Group {
  const group = new THREE.Group()
  const rand = seeded(8)
  const geo = flowerGeometry()
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 })
  mat.onBeforeCompile = (shader) => {
    applySway(shader, 0.16, 1.4)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aTint;')
      .replace('#include <color_vertex>', 'vColor = vec4(color * mix(vec3(1.0), instanceColor, aTint), 1.0);')
  }
  const beds = [
    { c: layout.tree, r: 9.5, w: 3, share: 0.32 },
    { c: layout.confession, r: 6.5, w: 2.4, share: 0.22 },
    { c: layout.crystal, r: 6.5, w: 2.4, share: 0.2 },
    { c: new THREE.Vector3(0, 0, 21), r: 3.2, w: 2.6, share: 0.26 },
  ]
  const m = new THREE.Matrix4()
  const quat = new THREE.Quaternion()
  const tilt = new THREE.Euler()
  for (const bed of beds) {
    const want = Math.floor(q.flowers * bed.share)
    const mesh = new THREE.InstancedMesh(geo, mat, want)
    let n = 0
    // mọc thành khóm: chọn tâm khóm rồi rải vài bông quanh đó
    let hub = { a: 0, r: 0, tint: 0 }
    for (let k = 0; n < want && k < want * 6; k++) {
      if (k % 5 === 0) hub = { a: rand() * Math.PI * 2, r: bed.r + (rand() - 0.5) * bed.w, tint: Math.floor(rand() * FLOWER_COLORS.length) }
      const x = bed.c.x + Math.cos(hub.a) * hub.r + (rand() - 0.5) * 1.3
      const z = bed.c.z + Math.sin(hub.a) * hub.r + (rand() - 0.5) * 1.3
      if (Math.abs(x) < 1.4 && z > 6) continue // không mọc trên lối đi chính
      quat.setFromEuler(tilt.set((rand() - 0.3) * 0.5, rand() * Math.PI * 2, (rand() - 0.5) * 0.4))
      const s = 0.65 + rand() * 0.6
      mesh.setMatrixAt(n, m.compose(new THREE.Vector3(x, groundHeight(x, z), z), quat, new THREE.Vector3(s, s, s)))
      mesh.setColorAt(n, FLOWER_COLORS[rand() < 0.65 ? hub.tint : Math.floor(rand() * FLOWER_COLORS.length)])
      n++
    }
    mesh.count = n
    group.add(mesh)
  }
  return group
}

/* ---------------- Cây hoa phát sáng ở khoảng trống tỏ tình ---------------- */
export interface GlowTree {
  group: THREE.Group
  glow: { value: number }
  update(t: number): void
}

const BLOBS = [
  [0, 3.3, 0, 1.4],
  [1.15, 2.9, 0.3, 0.95],
  [-1.05, 3.0, -0.2, 1.05],
  [0.3, 3.0, 1.0, 0.9],
  [-0.3, 3.95, -0.4, 0.95],
  [0.2, 2.8, -1.0, 0.85],
  [0.75, 3.7, 0.35, 0.8],
]

export function createGlowTree(q: QualitySettings): GlowTree {
  const group = new THREE.Group()
  const rand = seeded(44)
  const limb = (r0: number, r1: number, h: number) => new THREE.CylinderGeometry(r1, r0, h, 14, 1, true).translate(0, h / 2, 0)
  const bark = '#A98070'
  const trunk = new THREE.Mesh(
    mergeParts([
      { geo: limb(0.4, 0.22, 1.7), color: bark },
      { geo: limb(0.22, 0.12, 1.5), color: bark, pos: [0, 1.6, 0], rot: [0, 0, -0.5] },
      { geo: limb(0.22, 0.12, 1.5), color: bark, pos: [0, 1.6, 0], rot: [0.1, 0, 0.5] },
      { geo: limb(0.2, 0.1, 1.5), color: bark, pos: [0, 1.6, 0], rot: [0.45, 0, 0] },
    ]),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }),
  )

  // tán: vài khối mềm làm nền, phủ hàng trăm chùm hoa nhỏ nhiều sắc hồng để mép tán bông xốp
  const canopyMat = new THREE.MeshStandardMaterial({ color: '#F4B3C8', emissive: '#EE8FAE', emissiveIntensity: 0.5, roughness: 0.7 })
  const core = new THREE.Mesh(
    mergeParts(BLOBS.map(([x, y, z, r]) => ({ geo: new THREE.SphereGeometry(r * 0.92, 24, 16), color: '#fff', pos: [x, y, z] as [number, number, number] }))),
    canopyMat,
  )
  const count = q.tier === 'low' ? 300 : 760
  const puffMat = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#F59AB8', emissiveIntensity: 0.5, roughness: 0.65 })
  puffMat.onBeforeCompile = (shader) => applySway(shader, 0.05, 1.1)
  const puffs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.15, 10, 7), puffMat, count)
  const tints = ['#FFDCE6', '#FCC3D4', '#F8AFC6', '#FFEDF2', '#FACFE2'].map((c) => new THREE.Color(c))
  const shade = new THREE.Color('#D9779A')
  const tint = new THREE.Color()
  const dir = new THREE.Vector3()
  const pos = new THREE.Vector3()
  const m = new THREE.Matrix4()
  for (let i = 0; i < count; ) {
    const [bx, by, bz, r] = BLOBS[i % BLOBS.length]
    dir.set(rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1)
    if (dir.lengthSq() > 1 || dir.lengthSq() < 0.05) continue
    pos.set(bx, by, bz).addScaledVector(dir.normalize(), r * (0.88 + rand() * 0.16))
    const s = 0.65 + rand() * 0.85
    puffs.setMatrixAt(i, m.makeScale(s, s * 0.85, s).setPosition(pos))
    // mặt dưới tán ngả hồng đậm: cả tán có khối thay vì một mảng màu
    tint.copy(tints[Math.floor(rand() * tints.length)]).lerp(shade, THREE.MathUtils.clamp(0.35 - dir.y * 0.45, 0, 0.7))
    puffs.setColorAt(i, tint)
    i++
  }
  const aura = auraSprite('#FFB9CF', 9.5, 0.5, 1.5)
  aura.position.y = 3.2
  group.add(trunk, core, puffs, aura)
  setShadows(group, q, true, false)
  puffs.castShadow = false // khối nền đã đủ bóng
  const light = new THREE.PointLight('#FFB3C8', 14, 12, 1.4)
  light.position.set(0, 3, 1.5)
  group.add(light)
  group.position.copy(GLOW_TREE)

  const glow = { value: 0.6 }
  return {
    group,
    glow,
    update(t) {
      const breathe = glow.value * (0.85 + 0.15 * Math.sin(t * 1.3))
      canopyMat.emissiveIntensity = 0.12 + breathe * 0.55
      puffMat.emissiveIntensity = 0.06 + breathe * 0.42
      aura.material.opacity = 0.1 + glow.value * 0.4
      light.intensity = 4 + glow.value * 16
    },
  }
}
