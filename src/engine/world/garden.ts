import * as THREE from 'three'
import type { QualitySettings } from '../quality'
import { seeded } from '../shared'
import { createLightRay, createMotes, type Motes } from './effects'
import { createFlowers, createGlowTree, type GlowTree } from './flora'
import { createForest } from './forest'
import { layout, paths } from './layout'
import { createContactShadows, createTerrain, groundHeight } from './terrain'
import { createStarMesh } from './tree'
import { createVillage } from './village'

export interface Garden {
  group: THREE.Group
  /** Độ sáng đèn lồng + cửa sổ (0..1+). */
  lights: { value: number }
  glowTree: GlowTree
  heartMotes: Motes
  lanternLights: THREE.PointLight[]
  update(t: number, camera: THREE.Camera): void
}

const UP = new THREE.Vector3(0, 1, 0)

/** Đá cuội dẹt lát lối đi. */
function createPaving(q: QualitySettings) {
  const rand = seeded(6)
  const stones: THREE.Matrix4[] = []
  const quat = new THREE.Quaternion()
  for (const seg of paths) {
    const curve = new THREE.CatmullRomCurve3(seg)
    const n = Math.floor(curve.getLength() / 0.95)
    for (let i = 0; i <= n; i++) {
      const tan = curve.getTangentAt(i / n)
      const across = new THREE.Vector3(-tan.z, 0, tan.x)
      const shift = (rand() - 0.5) * 0.5
      for (const off of [-0.55, 0.55]) {
        const pos = curve.getPointAt(i / n).addScaledVector(across, off + shift)
        pos.y = groundHeight(pos.x, pos.z) + 0.02
        const s = 0.75 + rand() * 0.35
        stones.push(
          new THREE.Matrix4().compose(pos, quat.setFromAxisAngle(UP, rand() * 3), new THREE.Vector3(s, 1, s * (0.8 + rand() * 0.3))),
        )
      }
    }
  }
  const mesh = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.46, 20, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.15, 0.9),
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.8 }),
    stones.length,
  )
  const tints = ['#D9CAD0', '#CDBFCB', '#E2D3D2', '#C9BCCB'].map((c) => new THREE.Color(c))
  stones.forEach((m, i) => {
    mesh.setMatrixAt(i, m)
    mesh.setColorAt(i, tints[Math.floor(rand() * tints.length)])
  })
  mesh.receiveShadow = q.shadows
  return mesh
}

/** Sao vàng nhỏ trôi lơ lửng trên khu vườn. */
function createFloatingStars() {
  const rand = seeded(12)
  const mesh = new THREE.InstancedMesh(
    createStarMesh(0.22, new THREE.MeshBasicMaterial()).geometry,
    new THREE.MeshStandardMaterial({ color: '#FFE7B0', emissive: '#FFC766', emissiveIntensity: 0.8, roughness: 0.35, metalness: 0.2 }),
    26,
  )
  const base = Array.from({ length: mesh.count }, () => {
    const a = rand() * Math.PI * 2
    const r = 12 + rand() * 18 // ngoài tán cây lớn, nếu không trông như sao dính lên lá
    const z = Math.sin(a) * r
    // phía nam là chỗ máy quay đứng: sao ở đó sẽ to đùng ngay trước ống kính
    return { p: new THREE.Vector3(Math.cos(a) * r, 5 + rand() * 7, z > 7 ? -z : z), ph: rand() * 10, s: new THREE.Vector3().setScalar(0.7 + rand() * 0.8) }
  })
  mesh.frustumCulled = false // vị trí đổi mỗi frame, khối bao tính một lần sẽ sai
  const pos = new THREE.Vector3()
  const quat = new THREE.Quaternion()
  const m = new THREE.Matrix4()
  return {
    mesh,
    update(t: number) {
      base.forEach((s, i) => {
        pos.copy(s.p).setY(s.p.y + Math.sin(t * 0.6 + s.ph) * 0.4)
        quat.setFromAxisAngle(UP, Math.sin(t * 0.5 + s.ph) * 0.6) // đung đưa, không xoay ngang thành thanh mỏng
        mesh.setMatrixAt(i, m.compose(pos, quat, s.s))
      })
      mesh.instanceMatrix.needsUpdate = true
    },
  }
}

/** Ghép khu vườn từ các phần: mặt đất, rừng, xóm nhà, cây hoa, hạt sáng. */
export function createGarden(q: QualitySettings): Garden {
  const group = new THREE.Group()
  const forest = createForest(q)
  const village = createVillage(q)
  const glowTree = createGlowTree(q)
  const stars = createFloatingStars()
  const treeSpots = [
    { x: layout.tree.x, z: layout.tree.z, r: 6 },
    { x: glowTree.group.position.x, z: glowTree.group.position.z, r: 2.6 },
  ]
  group.add(
    createTerrain(q),
    createContactShadows([...forest.spots, ...village.spots, ...treeSpots]),
    createPaving(q),
    forest.mesh,
    village.group,
    createFlowers(q),
    glowTree.group,
    stars.mesh,
  )

  const low = q.tier === 'low'
  const motes = createMotes({
    count: low ? 160 : 360,
    center: new THREE.Vector3(0, 0.2, 0),
    radius: 30,
    height: 9,
    size: 0.09,
    colors: ['#FFE3B0', '#FFC9D8', '#DCCFFF', '#CDE6FF'],
    rise: 0.12,
  })
  const heartMotes = createMotes({
    count: low ? 40 : 90,
    center: layout.confession.clone().setY(0.3),
    radius: 6,
    height: 6,
    size: 0.28,
    colors: ['#FFB3C8', '#FFD1DC', '#F4A6BE'],
    rise: 0.2,
    heart: true,
    seed: 31,
  })
  heartMotes.opacity.value = 0
  group.add(motes.points, heartMotes.points)

  // tia sáng dịu phía sau cây lớn
  const rays = [0, 1, 2].map((i) => {
    const r = createLightRay(18 + i * 3, 2.4 + i, i === 1 ? '#FFE6D2' : '#F4D9F2', 0.05)
    r.pivot.position.set(-4 + i * 4, 0, -6 - i)
    group.add(r.pivot)
    return r
  })

  const lights = { value: 1 }
  return {
    group,
    lights,
    glowTree,
    heartMotes,
    lanternLights: village.lanternLights,
    update(t, camera) {
      village.update(lights.value)
      glowTree.update(t)
      stars.update(t)
      // tia sáng xoay về phía camera (chỉ trục y)
      for (const r of rays) {
        r.pivot.rotation.y = Math.atan2(camera.position.x - r.pivot.position.x, camera.position.z - r.pivot.position.z)
      }
    },
  }
}
