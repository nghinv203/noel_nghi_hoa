import * as THREE from 'three'
import type { QualitySettings } from '../quality'
import { applySway, auraSprite, mergeParts, palette, seeded, setShadows, sharedTime, type Part } from '../shared'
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

/** Tán ô liền khối: bán kính ngang, chiều cao vòm, độ cao tâm. */
const CROWN = { r: 2.05, h: 1.55, y: 3.15 }

/** Điểm trên mặt tán theo hướng `d` (đơn vị). Vành hơi lượn, mặt dưới gần phẳng. */
function onCrown(d: THREE.Vector3, k = 1) {
  const a = Math.atan2(d.z, d.x)
  const r = CROWN.r * (1 + 0.06 * Math.sin(a * 3 + 0.6) + 0.04 * Math.sin(a * 5 + 2)) * k
  const lift = 1 + 0.07 * Math.sin(a * 2 + 1) * (1 - Math.abs(d.y)) // vai tán bên cao bên thấp
  return new THREE.Vector3(d.x * r, CROWN.y + d.y * CROWN.h * lift * (d.y > 0 ? k : 0.3), d.z * r)
}

/** Cành cong, thuôn dần về ngọn. */
function limbGeometry(points: [number, number, number][], r0: number, r1: number) {
  const rings = 12
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)))
  const g = new THREE.TubeGeometry(curve, rings, 1, 10)
  const pos = g.attributes.position
  const v = new THREE.Vector3()
  for (let i = 0; i < pos.count; i++) {
    const t = Math.floor(i / 11) / rings
    const c = curve.getPointAt(t)
    v.fromBufferAttribute(pos, i).sub(c).multiplyScalar(THREE.MathUtils.lerp(r0, r1, t)).add(c)
    pos.setXYZ(i, v.x, v.y, v.z)
  }
  return g
}

/** Hoa anh đào: năm cánh mỏng, đầu cánh khuyết nhẹ, nhuỵ vàng. Nằm trong mặt phẳng XZ, ngửa lên +y. */
function blossomGeometry() {
  const base = new THREE.Color('#F4A6C0')
  const mid = new THREE.Color('#FFECF2')
  const tip = new THREE.Color('#FFFFFF')
  const heart = new THREE.Color('#F3C27E')
  const V: [number, number, number, THREE.Color][] = [
    [0, 0, 0.012, base],
    [-0.07, 0.022, 0.1, mid],
    [0.07, 0.022, 0.1, mid],
    [-0.046, 0.05, 0.178, tip],
    [0.046, 0.05, 0.178, tip],
    [0, 0.044, 0.158, tip],
  ]
  const faces = [0, 2, 1, 1, 2, 5, 1, 5, 3, 2, 4, 5]
  const pos: number[] = []
  const col: number[] = []
  const turn = (x: number, y: number, z: number, a: number) => pos.push(x * Math.cos(a) + z * Math.sin(a), y, z * Math.cos(a) - x * Math.sin(a))
  for (let p = 0; p < 5; p++) {
    const a = (p / 5) * Math.PI * 2
    for (const f of faces) {
      const [x, y, z, c] = V[f]
      turn(x, y, z, a)
      col.push(c.r, c.g, c.b)
    }
    turn(0, 0.03, 0, a)
    turn(0.02, 0.022, 0.026, a)
    turn(-0.02, 0.022, 0.026, a)
    for (let k = 0; k < 3; k++) col.push(heart.r, heart.g, heart.b)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.computeVertexNormals()
  return g
}

/** Cây anh đào rủ: tán ô mềm phủ hoa năm cánh, quanh vành buông những dây hoa đung đưa. */
export function createGlowTree(q: QualitySettings): GlowTree {
  const group = new THREE.Group()
  const rand = seeded(44)
  const bark = '#7E6257'
  const trunk = new THREE.Mesh(
    mergeParts([
      { geo: limbGeometry([[0.1, -0.1, 0], [-0.08, 0.7, 0.04], [0.06, 1.5, 0], [0, 2.4, 0]], 0.34, 0.2), color: bark },
      ...[0.3, 1.5, 2.7, 3.9, 5.2].map((a, i) => {
        const [c, s, y] = [Math.cos(a), Math.sin(a), 1.75 + (i % 3) * 0.14]
        return { geo: limbGeometry([[0, y, 0], [c * 0.42, y + 0.6, s * 0.42], [c * 0.9, y + 1.15, s * 0.9], [c * 1.2, y + 1.7, s * 1.2]], 0.15, 0.06), color: bark }
      }),
    ]),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }),
  )

  // Nền tán: một vòm liền màu hồng đậm hơn hoa, chỉ lộ ra ở khe giữa các bông
  const crown = new THREE.SphereGeometry(1, 40, 24)
  const cp = crown.attributes.position
  const v = new THREE.Vector3()
  for (let i = 0; i < cp.count; i++) {
    const p = onCrown(v.fromBufferAttribute(cp, i), 0.95)
    cp.setXYZ(i, p.x, p.y, p.z)
  }
  const canopyMat = new THREE.MeshStandardMaterial({ color: '#F7C3D4', emissive: '#EE9DB8', emissiveIntensity: 0.5, roughness: 0.8 })
  const core = new THREE.Mesh(crown, canopyMat)

  const spots: { pos: THREE.Vector3; face: THREE.Vector3; size: number; sway: number; phase: number; deep: number }[] = []
  const low = q.tier === 'low'
  const golden = Math.PI * (3 - Math.sqrt(5))
  const onDome = low ? 520 : 1150
  for (let i = 0; i < onDome; i++) {
    // rải đều kiểu hoa hướng dương từ đỉnh vòm xuống quá vành một chút
    const y = 1 - ((i + 0.5) / onDome) * 1.3
    const s = Math.sqrt(1 - y * y)
    const a = i * golden + rand() * 0.25
    const d = new THREE.Vector3(Math.cos(a) * s, y, Math.sin(a) * s)
    const face = d.clone().add(new THREE.Vector3(rand() - 0.5, rand() * 0.5, rand() - 0.5).multiplyScalar(0.9))
    spots.push({ pos: onCrown(d, 0.97 + rand() * 0.09), face, size: (low ? 1.35 : 1) * (0.85 + rand() * 0.5), sway: 0.012, phase: a, deep: 0.45 - y * 0.55 })
  }
  const strands = low ? 26 : 52
  for (let i = 0; i < strands; i++) {
    const a = (i / strands) * Math.PI * 2 + rand() * 0.1
    const out = new THREE.Vector3(Math.cos(a), 0, Math.sin(a))
    const from = onCrown(out, 0.72 + (i % 4) * 0.085)
    const length = 0.55 + rand() * rand() * 1.7
    const n = Math.round(length / 0.115)
    const phase = rand() * 6.28
    for (let k = 0; k < n; k++) {
      const t = k / n
      const pos = from.clone().addScaledVector(out, 0.22 * (1 - Math.exp(-3 * t)))
      pos.y -= t * length + 0.05
      const face = out.clone().add(new THREE.Vector3(rand() - 0.5, rand() * 0.6, rand() - 0.5).multiplyScalar(1.3))
      spots.push({ pos, face, size: THREE.MathUtils.lerp(0.95, 0.5, t) * (0.9 + rand() * 0.2), sway: 0.02 + t * t * 0.16 * length, phase, deep: 0.45 - t * 0.35 })
    }
  }

  const petalMat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: '#F59AB8', emissiveIntensity: 0.3, roughness: 0.75 })
  petalMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = sharedTime
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime; attribute vec2 aSway;')
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
        // sáng tối theo cả vòm tán chứ không theo từng cánh: nhìn xa là một khối mềm, lại gần mới thấy bông
        mat3 bloom = mat3(instanceMatrix);
        vec3 root = instanceMatrix[3].xyz;
        vec3 dome = normalize(vec3(root.x, (root.y - ${CROWN.y.toFixed(2)}) * 0.7 + 0.5, root.z));
        objectNormal = normalize(mix(normalize(bloom * objectNormal), dome, 0.8)) * bloom;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec3 wind = vec3(sin(uTime * 0.9 + aSway.y), 0.0, cos(uTime * 0.7 + aSway.y * 1.3)) * aSway.x;
        transformed += (wind * bloom) / dot(bloom[0], bloom[0]);`,
      )
    // cánh mỏng nhìn từ mặt nào cũng sáng như nhau
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);')
  }
  const blossom = blossomGeometry()
  const petals = new THREE.InstancedMesh(blossom, petalMat, spots.length)
  const sway = new Float32Array(spots.length * 2)
  const tints = ['#FFF0F4', '#FFE4EC', '#FFD9E5', '#FFF8F9'].map((c) => new THREE.Color(c))
  const shade = new THREE.Color('#F3AEC6')
  const tint = new THREE.Color()
  const up = new THREE.Vector3(0, 1, 0)
  const m = new THREE.Matrix4()
  const quat = new THREE.Quaternion()
  const spin = new THREE.Quaternion()
  spots.forEach((o, i) => {
    quat.setFromUnitVectors(up, o.face.normalize()).multiply(spin.setFromAxisAngle(up, rand() * 6.28))
    petals.setMatrixAt(i, m.compose(o.pos, quat, v.setScalar(o.size)))
    petals.setColorAt(i, tint.copy(tints[Math.floor(rand() * tints.length)]).lerp(shade, THREE.MathUtils.clamp(o.deep, 0, 0.7)))
    sway.set([o.sway, o.phase], i * 2)
  })
  blossom.setAttribute('aSway', new THREE.InstancedBufferAttribute(sway, 2))
  const aura = auraSprite('#FFB9CF', 9.5, 0.5, 1.5)
  aura.position.y = 3.2
  group.add(trunk, core, petals, aura)
  setShadows(group, q, true, false)
  petals.castShadow = false // vòm nền đã đủ bóng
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
      petalMat.emissiveIntensity = 0.04 + breathe * 0.26
      aura.material.opacity = 0.1 + glow.value * 0.4
      light.intensity = 4 + glow.value * 16
    },
  }
}
