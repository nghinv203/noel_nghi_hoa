import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { QualitySettings } from '../quality'
import { addSway, glowSprite, palette, seeded, setShadows } from '../shared'
import { createLightRay, createMotes, type Motes } from './effects'
import { layout, paths } from './layout'
import { createStarMesh } from './tree'

export interface Garden {
  group: THREE.Group
  /** Độ sáng đèn lồng + cửa sổ (0..1+). */
  lights: { value: number }
  glowTree: { group: THREE.Group; glow: { value: number }; light: THREE.PointLight }
  bench: THREE.Group
  motes: Motes
  heartMotes: Motes
  rays: { opacity: { value: number } }[]
  floatingStars: THREE.InstancedMesh
  lanternLights: THREE.PointLight[]
  update(t: number, camera: THREE.Camera): void
}

const UP = new THREE.Vector3(0, 1, 0)

function groundHeight(x: number, z: number) {
  const r = Math.hypot(x, z)
  // mặt đất gần như phẳng ở giữa, nhấp nhô nhẹ ra ngoài
  const bumps = Math.sin(x * 0.18) * Math.cos(z * 0.21) * 0.35 + Math.sin(x * 0.07 + z * 0.05) * 0.6
  return bumps * THREE.MathUtils.smoothstep(r, 10, 40)
}

/** Cây hồng phát sáng ở khoảng trống tỏ tình: lệch về phía bắc so với tâm khoảng trống. */
const GLOW_TREE = layout.confession.clone().add(new THREE.Vector3(0.6, 0, -6.8))

function isClear(x: number, z: number, margin = 0) {
  if (Math.hypot(x - layout.tree.x, z - layout.tree.z) < 6.5 + margin) return false
  if (Math.hypot(x - layout.confession.x, z - layout.confession.z) < 6 + margin) return false
  if (Math.hypot(x - layout.crystal.x, z - layout.crystal.z) < 6 + margin) return false
  for (const h of layout.houses) if (Math.hypot(x - h.x, z - h.z) < 4.2 + margin) return false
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
  const gx = x - GLOW_TREE.x
  const gz = GLOW_TREE.z - z
  if (Math.hypot(gx, gz) < 6.5 + margin) return false
  if (gz > 0 && gz < 16 && Math.abs(gx) < 5 + gz * 0.5 + margin) return false
  return true
}

export function createGarden(q: QualitySettings, pixelRatio: number): Garden {
  const group = new THREE.Group()
  const rand = seeded(5)
  const mtx = new THREE.Matrix4()
  const quat = new THREE.Quaternion()
  const scl = new THREE.Vector3()
  const pos = new THREE.Vector3()

  /* ---------------- Mặt đất tuyết ---------------- */
  const groundGeo = new THREE.CircleGeometry(150, 96, 0, Math.PI * 2)
  groundGeo.rotateX(-Math.PI / 2)
  {
    const p = groundGeo.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < p.count; i++) p.setY(i, groundHeight(p.getX(i), p.getZ(i)))
    groundGeo.computeVertexNormals()
  }
  const ground = new THREE.Mesh(
    groundGeo,
    new THREE.MeshStandardMaterial({ color: '#FBF6F6', roughness: 0.92, metalness: 0 }),
  )
  ground.receiveShadow = q.shadows
  group.add(ground)

  /* ---------------- Đồi tuyết phía xa ---------------- */
  const hillMat = new THREE.MeshStandardMaterial({ color: '#F1EAF5', roughness: 1 })
  const hillGeo = new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2)
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2 + rand() * 0.3
    const r = 70 + rand() * 35
    const hill = new THREE.Mesh(hillGeo, hillMat)
    hill.scale.set(22 + rand() * 18, 7 + rand() * 9, 18 + rand() * 12)
    hill.position.set(Math.cos(a) * r, -1.5, Math.sin(a) * r)
    hill.rotation.y = rand() * Math.PI
    group.add(hill)
  }

  /* ---------------- Rừng thông nhỏ (instanced) ---------------- */
  const pineBodyGeo = mergeGeometries([
    new THREE.ConeGeometry(1.2, 1.8, 28).translate(0, 1.4, 0),
    new THREE.ConeGeometry(0.95, 1.5, 28).translate(0, 2.2, 0),
    new THREE.ConeGeometry(0.65, 1.2, 28).translate(0, 2.95, 0),
  ])!
  const pineSnowGeo = mergeGeometries([
    new THREE.ConeGeometry(0.62, 0.55, 28).translate(0, 2.05, 0),
    new THREE.ConeGeometry(0.48, 0.5, 28).translate(0, 2.75, 0),
    new THREE.ConeGeometry(0.34, 0.45, 28).translate(0, 3.42, 0),
  ])!
  const pineMat = new THREE.MeshStandardMaterial({ color: '#3B6B5C', roughness: 0.85 })
  const pineSnowMat = new THREE.MeshStandardMaterial({ color: '#FBF8FB', roughness: 0.9 })
  addSway(pineMat, 0.012, 0.8)
  addSway(pineSnowMat, 0.012, 0.8)
  const pines = new THREE.InstancedMesh(pineBodyGeo, pineMat, q.pines)
  const pineSnow = new THREE.InstancedMesh(pineSnowGeo, pineSnowMat, q.pines)
  const trunkGeo = new THREE.CylinderGeometry(0.16, 0.2, 0.7, 6).translate(0, 0.35, 0)
  const trunks = new THREE.InstancedMesh(trunkGeo, new THREE.MeshStandardMaterial({ color: palette.wood, roughness: 0.9 }), q.pines)
  let placed = 0
  for (let tries = 0; placed < q.pines && tries < q.pines * 20; tries++) {
    // vòng trong thưa, vòng ngoài dày để tạo chiều sâu
    const ring = rand() < 0.35 ? 13 + rand() * 20 : 32 + rand() * 40
    const a = rand() * Math.PI * 2
    const x = Math.cos(a) * ring
    const z = Math.sin(a) * ring
    if (!isClear(x, z, 1.5)) continue
    const s = 0.8 + rand() * 1.1 + (ring > 32 ? 0.5 : 0)
    pos.set(x, groundHeight(x, z) - 0.05, z)
    quat.setFromAxisAngle(UP, rand() * Math.PI * 2)
    scl.set(s, s * (0.9 + rand() * 0.3), s)
    mtx.compose(pos, quat, scl)
    pines.setMatrixAt(placed, mtx)
    pineSnow.setMatrixAt(placed, mtx)
    trunks.setMatrixAt(placed, mtx)
    placed++
  }
  pines.count = pineSnow.count = trunks.count = placed
  if (q.shadows) {
    pines.castShadow = true
    pineSnow.castShadow = true
  }
  group.add(pines, pineSnow, trunks)

  /* ---------------- Đá lát lối đi ---------------- */
  // đá cuội dẹt, mép tròn (thay cho trụ bát giác cạnh sắc)
  const stoneGeo = new THREE.SphereGeometry(0.46, 24, 10).scale(1, 0.15, 0.9)
  const stones: THREE.Matrix4[] = []
  for (const seg of paths) {
    const curve = new THREE.CatmullRomCurve3(seg)
    const len = curve.getLength()
    const n = Math.floor(len / 0.95)
    for (let i = 0; i <= n; i++) {
      const p = curve.getPointAt(i / n)
      const tan = curve.getTangentAt(i / n)
      const side = new THREE.Vector3(-tan.z, 0, tan.x).multiplyScalar((rand() - 0.5) * 0.5)
      for (const off of [-0.55, 0.55]) {
        const o = new THREE.Vector3(-tan.z, 0, tan.x).multiplyScalar(off)
        pos.copy(p).add(o).add(side)
        pos.y = groundHeight(pos.x, pos.z) + 0.03
        quat.setFromAxisAngle(UP, rand() * 3)
        const s = 0.75 + rand() * 0.35
        scl.set(s, 1, s * (0.8 + rand() * 0.3))
        stones.push(new THREE.Matrix4().compose(pos, quat, scl))
      }
    }
  }
  const stoneMesh = new THREE.InstancedMesh(
    stoneGeo,
    new THREE.MeshStandardMaterial({ color: '#D8CBC6', roughness: 0.75 }),
    stones.length,
  )
  stones.forEach((m, i) => stoneMesh.setMatrixAt(i, m))
  stoneMesh.receiveShadow = q.shadows
  group.add(stoneMesh)

  /* ---------------- Nhà gỗ nhỏ ---------------- */
  const lights = { value: 1 }
  const windowMat = new THREE.MeshStandardMaterial({
    color: '#3B2A3A',
    emissive: new THREE.Color('#FFC77A'),
    emissiveIntensity: 1.4,
  })
  const doorMat = new THREE.MeshStandardMaterial({ color: '#8B5E4A', roughness: 0.7 })
  const snowMat = new THREE.MeshStandardMaterial({ color: '#FCFAFC', roughness: 0.9 })
  for (const h of layout.houses) {
    const house = new THREE.Group()
    const wallMat = new THREE.MeshStandardMaterial({ color: h.wall, roughness: 0.8 })
    const roofMat = new THREE.MeshStandardMaterial({ color: h.roof, roughness: 0.65 })
    const body = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.4, 2.8), wallMat)
    body.position.y = 1.2
    const roof = new THREE.Mesh(new THREE.ConeGeometry(2.75, 1.9, 4), roofMat)
    roof.rotation.y = Math.PI / 4
    roof.scale.set(1.08, 1, 0.98)
    roof.position.y = 3.3
    const roofSnow = new THREE.Mesh(new THREE.ConeGeometry(2.0, 1.15, 4), snowMat)
    roofSnow.rotation.y = Math.PI / 4
    roofSnow.position.y = 3.92
    const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.2, 0.45), roofMat)
    chimney.position.set(0.8, 3.9, -0.4)
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.3, 0.08), doorMat)
    door.position.set(0, 0.65, 1.42)
    const w1 = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.6, 0.06), windowMat)
    w1.position.set(-0.95, 1.45, 1.42)
    const w2 = w1.clone()
    w2.position.x = 0.95
    const w3 = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.6, 0.6), windowMat)
    w3.position.set(1.62, 1.45, 0)
    const sill = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.18, 3.0), snowMat)
    sill.position.y = 0.05
    house.add(body, roof, roofSnow, chimney, door, w1, w2, w3, sill)
    house.position.set(h.x, groundHeight(h.x, h.z), h.z)
    house.rotation.y = h.rot + Math.atan2(-h.x, -h.z) // nhìn về phía cây
    setShadows(house, q, true, true)
    group.add(house)
  }

  /* ---------------- Đèn lồng dọc lối đi ---------------- */
  const lanternSpots: THREE.Vector3[] = []
  for (const seg of paths) {
    const curve = new THREE.CatmullRomCurve3(seg)
    const n = Math.max(2, Math.floor(curve.getLength() / 4.5))
    for (let i = 0; i <= n; i++) {
      const p = curve.getPointAt(i / n)
      const tan = curve.getTangentAt(i / n)
      const side = i % 2 === 0 ? 1.7 : -1.7
      lanternSpots.push(p.clone().add(new THREE.Vector3(-tan.z, 0, tan.x).multiplyScalar(side)))
    }
  }
  const postGeo = new THREE.CylinderGeometry(0.06, 0.08, 1.5, 12).translate(0, 0.75, 0)
  const lampGeo = new THREE.BoxGeometry(0.32, 0.38, 0.32).translate(0, 1.7, 0)
  const capGeo = new THREE.ConeGeometry(0.3, 0.22, 4).rotateY(Math.PI / 4).translate(0, 2.0, 0)
  const posts = new THREE.InstancedMesh(postGeo, new THREE.MeshStandardMaterial({ color: '#8C7482', roughness: 0.7, metalness: 0.1 }), lanternSpots.length)
  const lampMat = new THREE.MeshStandardMaterial({ color: '#FFF3DA', emissive: new THREE.Color('#FFC77A'), emissiveIntensity: 1.6 })
  const lamps = new THREE.InstancedMesh(lampGeo, lampMat, lanternSpots.length)
  const caps = new THREE.InstancedMesh(capGeo, snowMat, lanternSpots.length)
  lanternSpots.forEach((p, i) => {
    p.y = groundHeight(p.x, p.z)
    mtx.makeTranslation(p.x, p.y, p.z)
    posts.setMatrixAt(i, mtx)
    lamps.setMatrixAt(i, mtx)
    caps.setMatrixAt(i, mtx)
  })
  group.add(posts, lamps, caps)
  // chỉ vài đèn lồng có PointLight thật để giữ hiệu năng
  const lanternLights: THREE.PointLight[] = []
  const realLights = q.tier === 'low' ? 2 : 4
  for (let i = 0; i < realLights; i++) {
    const p = lanternSpots[Math.floor((i / realLights) * lanternSpots.length)]
    const l = new THREE.PointLight('#FFC77A', 6, 7, 1.5)
    l.position.set(p.x, p.y + 1.7, p.z)
    group.add(l)
    lanternLights.push(l)
  }
  // vầng sáng sprite cho mọi đèn lồng
  const lanternGlows: THREE.Sprite[] = lanternSpots.map((p) => {
    const g = glowSprite('#FFCF8F', 1.6, 0.55)
    g.position.set(p.x, p.y + 1.7, p.z)
    group.add(g)
    return g
  })

  /* ---------------- Hoa pastel (instanced, lắc trong shader) ---------------- */
  const petal = new THREE.SphereGeometry(0.11, 8, 6).scale(1, 0.45, 1.6)
  const petals: THREE.BufferGeometry[] = []
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2
    petals.push(petal.clone().translate(0, 0, 0.13).rotateY(a))
  }
  const headGeo = mergeGeometries(petals)!.translate(0, 0.55, 0)
  const centerGeo = new THREE.SphereGeometry(0.07, 8, 6).translate(0, 0.6, 0)
  const stemGeo = new THREE.CylinderGeometry(0.018, 0.022, 0.55, 4).translate(0, 0.275, 0)
  const headMat = new THREE.MeshStandardMaterial({ roughness: 0.55, emissive: new THREE.Color('#2A1A24'), emissiveIntensity: 0.25 })
  const centerMat = new THREE.MeshStandardMaterial({ color: palette.gold, roughness: 0.4, metalness: 0.2 })
  const stemMat = new THREE.MeshStandardMaterial({ color: '#5E8F73', roughness: 0.8 })
  for (const m of [headMat, centerMat, stemMat]) addSway(m, 0.16, 1.4)
  const heads = new THREE.InstancedMesh(headGeo, headMat, q.flowers)
  const centers = new THREE.InstancedMesh(centerGeo, centerMat, q.flowers)
  const stems = new THREE.InstancedMesh(stemGeo, stemMat, q.flowers)
  const flowerColors = ['#F7C9D4', '#E9A7BA', '#D9C8F2', '#BFD9F2', '#FFF4EA', '#F3D9A8'].map((c) => new THREE.Color(c))
  const beds = [
    { c: layout.tree, r: 9.5, w: 3, share: 0.32 },
    { c: layout.confession, r: 6.5, w: 2.4, share: 0.22 },
    { c: layout.crystal, r: 6.5, w: 2.4, share: 0.2 },
    { c: new THREE.Vector3(0, 0, 21), r: 3.2, w: 2.6, share: 0.26 },
  ]
  let fi = 0
  for (const bed of beds) {
    const n = Math.floor(q.flowers * bed.share)
    let inBed = 0
    for (let k = 0; inBed < n && k < n * 4 && fi < q.flowers; k++) {
      const a = rand() * Math.PI * 2
      const r = bed.r + (rand() - 0.5) * bed.w
      const x = bed.c.x + Math.cos(a) * r
      const z = bed.c.z + Math.sin(a) * r
      if (Math.abs(x) < 1.4 && z > 6) continue // không mọc trên lối đi chính
      pos.set(x, groundHeight(x, z), z)
      quat.setFromAxisAngle(UP, rand() * Math.PI * 2)
      const s = 0.8 + rand() * 0.7
      scl.setScalar(s)
      mtx.compose(pos, quat, scl)
      heads.setMatrixAt(fi, mtx)
      centers.setMatrixAt(fi, mtx)
      stems.setMatrixAt(fi, mtx)
      heads.setColorAt(fi, flowerColors[Math.floor(rand() * flowerColors.length)])
      fi++
      inBed++
    }
  }
  heads.count = centers.count = stems.count = fi
  group.add(heads, centers, stems)

  /* ---------------- Khoảng trống tỏ tình: cây phát sáng + ghế gỗ ---------------- */
  const glow = { value: 0.6 }
  const glowTree = new THREE.Group()
  {
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.38, 2.6, 8).translate(0, 1.3, 0),
      new THREE.MeshStandardMaterial({ color: '#A07862', roughness: 0.85 }),
    )
    glowTree.add(trunk)
    const canopyMat = new THREE.MeshStandardMaterial({
      color: '#F9D7E2',
      emissive: new THREE.Color('#F4A6BE'),
      emissiveIntensity: 0.6,
      roughness: 0.6,
    })
    const blobs = [
      [0, 3.3, 0, 1.5],
      [1.1, 2.9, 0.3, 1.0],
      [-1.0, 3.0, -0.2, 1.1],
      [0.3, 3.0, 1.0, 0.95],
      [-0.3, 3.9, -0.5, 1.0],
      [0.2, 2.8, -1.0, 0.9],
    ]
    for (const [x, y, z, r] of blobs) {
      const b = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 3), canopyMat)
      b.position.set(x, y, z)
      glowTree.add(b)
    }
    const g = glowSprite('#FFC6D6', 9, 0.55)
    g.position.y = 3.2
    glowTree.add(g)
    setShadows(glowTree, q, true, false)
    glowTree.userData.canopyMat = canopyMat
    glowTree.userData.sprite = g
  }
  glowTree.position.copy(GLOW_TREE)
  const glowLight = new THREE.PointLight('#FFB3C8', 14, 12, 1.4)
  glowLight.position.set(0, 3, 1.5)
  glowTree.add(glowLight)
  group.add(glowTree)

  const bench = new THREE.Group()
  {
    const wood = new THREE.MeshStandardMaterial({ color: '#B07D5E', roughness: 0.8 })
    const iron = new THREE.MeshStandardMaterial({ color: '#8C7482', roughness: 0.6, metalness: 0.15 })
    for (let i = 0; i < 3; i++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.07, 0.16), wood)
      slat.position.set(0, 0.55, -0.2 + i * 0.2)
      bench.add(slat)
    }
    for (let i = 0; i < 2; i++) {
      const back = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.16, 0.06), wood)
      back.position.set(0, 0.8 + i * 0.25, -0.33)
      back.rotation.x = -0.12
      bench.add(back)
    }
    for (const x of [-1.05, 1.05]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.55, 0.5), iron)
      leg.position.set(x, 0.27, -0.1)
      bench.add(leg)
      const legBack = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.7, 0.06), iron)
      legBack.position.set(x, 0.85, -0.36)
      bench.add(legBack)
    }
    const snowTop = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.05, 0.5), snowMat)
    snowTop.position.set(0, 0.6, 0)
    snowTop.scale.set(1, 1, 0.9)
    bench.add(snowTop)
    setShadows(bench, q, true, true)
  }
  bench.position.copy(layout.confession).add(new THREE.Vector3(-2.6, 0, -2.6))
  bench.rotation.y = 0.5
  group.add(bench)

  /* ---------------- Sao trôi lơ lửng ---------------- */
  const starCount = 26
  const floatingStars = new THREE.InstancedMesh(
    createStarMesh(0.22, new THREE.MeshBasicMaterial()).geometry,
    new THREE.MeshStandardMaterial({ color: '#FFE7B0', emissive: new THREE.Color('#FFD88A'), emissiveIntensity: 1.3, roughness: 0.3, metalness: 0.4 }),
    starCount,
  )
  const starBase: { p: THREE.Vector3; ph: number; s: number }[] = []
  for (let i = 0; i < starCount; i++) {
    const a = rand() * Math.PI * 2
    const r = 6 + rand() * 22
    starBase.push({ p: new THREE.Vector3(Math.cos(a) * r, 4 + rand() * 7, Math.sin(a) * r), ph: rand() * 10, s: 0.7 + rand() * 0.8 })
  }
  group.add(floatingStars)

  /* ---------------- Đốm sáng phép thuật + hạt tim ---------------- */
  const motes = createMotes(
    {
      count: q.tier === 'low' ? 160 : 360,
      center: new THREE.Vector3(0, 0.2, 0),
      radius: 30,
      height: 9,
      size: 0.09,
      colors: ['#FFE3B0', '#FFC9D8', '#DCCFFF', '#CDE6FF'],
      rise: 0.12,
    },
    pixelRatio,
  )
  group.add(motes.points)
  const heartMotes = createMotes(
    {
      count: q.tier === 'low' ? 40 : 90,
      center: layout.confession.clone().setY(0.3),
      radius: 6,
      height: 6,
      size: 0.28,
      colors: ['#FFB3C8', '#FFD1DC', '#F4A6BE'],
      rise: 0.2,
      heart: true,
      seed: 31,
    },
    pixelRatio,
  )
  heartMotes.opacity.value = 0
  group.add(heartMotes.points)

  /* ---------------- Tia sáng quanh cây lớn ---------------- */
  const rays: { opacity: { value: number }; pivot: THREE.Group }[] = []
  for (let i = 0; i < 3; i++) {
    const r = createLightRay(18 + i * 3, 2.4 + i, i === 1 ? '#FFE6D2' : '#F4D9F2', 0.09)
    r.pivot.position.set(-4 + i * 4, 0, -6 - i)
    group.add(r.pivot)
    rays.push(r)
  }

  const tmpQ = new THREE.Quaternion()
  return {
    group,
    lights,
    glowTree: { group: glowTree, glow, light: glowLight },
    bench,
    motes,
    heartMotes,
    rays,
    floatingStars,
    lanternLights,
    update(t, camera) {
      // đèn lồng + cửa sổ
      lampMat.emissiveIntensity = 0.5 + 1.6 * lights.value
      windowMat.emissiveIntensity = 0.4 + 1.4 * lights.value
      for (let i = 0; i < lanternGlows.length; i++) {
        lanternGlows[i].material.opacity = (0.25 + 0.4 * lights.value) * (0.9 + 0.1 * Math.sin(t * 3 + i))
      }
      for (const l of lanternLights) l.intensity = 2 + 6 * lights.value
      // cây phát sáng
      const cm = glowTree.userData.canopyMat as THREE.MeshStandardMaterial
      cm.emissiveIntensity = 0.25 + glow.value * (0.85 + 0.15 * Math.sin(t * 1.3))
      ;(glowTree.userData.sprite as THREE.Sprite).material.opacity = 0.15 + glow.value * 0.5
      glowLight.intensity = 4 + glow.value * 16
      // sao trôi
      for (let i = 0; i < starBase.length; i++) {
        const s = starBase[i]
        pos.copy(s.p)
        pos.y += Math.sin(t * 0.6 + s.ph) * 0.4
        tmpQ.setFromAxisAngle(UP, t * 0.5 + s.ph)
        scl.setScalar(s.s)
        mtx.compose(pos, tmpQ, scl)
        floatingStars.setMatrixAt(i, mtx)
      }
      floatingStars.instanceMatrix.needsUpdate = true
      // tia sáng xoay về phía camera (chỉ trục y)
      for (const r of rays) {
        r.pivot.rotation.y = Math.atan2(camera.position.x - r.pivot.position.x, camera.position.z - r.pivot.position.z)
      }
    },
  }
}

export { groundHeight }
