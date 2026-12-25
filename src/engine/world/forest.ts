import * as THREE from 'three'
import type { QualitySettings } from '../quality'
import { seeded } from '../shared'
import { foliageMaterial, PINE_LOBES, smallPineGeometry } from './foliage'
import { GLOW_TREE, layout } from './layout'
import { groundHeight } from './terrain'

/** Chừa chỗ cho nhân vật, nhà, lối đi và các hướng máy quay nhìn vào. */
function isClear(x: number, z: number, margin: number) {
  const near = (p: { x: number; z: number }, r: number) => Math.hypot(x - p.x, z - p.z) < r + margin
  if (near(layout.tree, 6.5) || near(layout.confession, 6) || near(layout.crystal, 6)) return false
  if (layout.houses.some((h) => near(h, 4.2))) return false
  // lối vào
  if (Math.abs(x) < 2.2 + margin && z > 6 && z < 36) return false
  // hành lang nhìn từ phía nam (camera đứng ở đây) không có cây che
  if (z > 8 && Math.abs(x) < 7 + (z - 8) * 0.55 + margin) return false
  // phía sau trái tim pha lê (nhìn từ camera) để trống: nền sáng thay vì thông sẫm
  const kx = x - layout.crystal.x
  const kz = layout.crystal.z - z
  if (kz > 0 && kz < 30 && Math.abs(kx + kz * 0.4) < 4 + kz * 0.5 + margin) return false
  // camera của cảnh tỏ tình đứng phía nam khoảng trống
  const dz = z - layout.confession.z
  if (dz > 0 && dz < 22 && Math.abs(x - layout.confession.x) < 5 + dz * 0.45 + margin) return false
  // cây hồng phát sáng đứng riêng: không thông nào mọc sát hay ngay sau tán (nhìn từ camera tỏ tình)
  const gz = GLOW_TREE.z - z
  if (near(GLOW_TREE, 6.5)) return false
  if (gz > 0 && gz < 16 && Math.abs(x - GLOW_TREE.x) < 5 + gz * 0.5 + margin) return false
  return true
}

export interface PineGrove {
  mesh: THREE.InstancedMesh
  spots: { x: number; z: number; r: number }[]
}

const TINTS = ['#ffffff', '#e9f5ec', '#dcebe8', '#f3f2dc', '#cfe0dc'].map((c) => new THREE.Color(c))

/** Đặt thông theo danh sách [vị trí, tỉ lệ ngang, tỉ lệ cao, góc xoay]. */
export function plantPines(list: { pos: THREE.Vector3; s: number; h: number; rot: number }[], shadows: boolean): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(smallPineGeometry(), foliageMaterial(PINE_LOBES, 0.22, { amount: 0.012, speed: 0.8 }), list.length)
  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const up = new THREE.Vector3(0, 1, 0)
  list.forEach((p, i) => {
    q.setFromAxisAngle(up, p.rot)
    mesh.setMatrixAt(i, m.compose(p.pos, q, new THREE.Vector3(p.s, p.s * p.h, p.s)))
    mesh.setColorAt(i, TINTS[i % TINTS.length])
  })
  mesh.castShadow = shadows
  mesh.receiveShadow = shadows
  return mesh
}

export function createForest(q: QualitySettings): PineGrove {
  const rand = seeded(5)
  const list: Parameters<typeof plantPines>[0] = []
  const spots: PineGrove['spots'] = []
  for (let tries = 0; list.length < q.pines && tries < q.pines * 25; tries++) {
    // vòng trong thưa, vòng ngoài dày và leo lên sườn đồi để tạo chiều sâu
    const inner = rand() < 0.3
    const ring = inner ? 13 + rand() * 20 : 32 + rand() * 48
    const a = rand() * Math.PI * 2
    const x = Math.cos(a) * ring
    const z = Math.sin(a) * ring
    if (!isClear(x, z, 1.5)) continue
    if (spots.some((o) => Math.hypot(o.x - x, o.z - z) < 1.9)) continue
    const s = 0.75 + rand() * 0.95 + (inner ? 0 : 0.5)
    list.push({ pos: new THREE.Vector3(x, groundHeight(x, z) - 0.06, z), s, h: 0.9 + rand() * 0.35, rot: rand() * Math.PI * 2 })
    spots.push({ x, z, r: s * 1.9 })
  }
  return { mesh: plantPines(list, q.shadows), spots }
}
