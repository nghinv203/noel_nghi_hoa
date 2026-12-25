import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { glowSprite, seeded } from '../shared'

/* ================================================================
 * Phong thư: giấy kem viền vàng, lót hồng hoa văn tim, sáp niêm phong hình tim.
 * Thứ tự từ sau ra trước: nắp (khi đã mở) → lưng + lót → lá thư → túi trước → nắp (khi đóng) → sáp.
 * Nếp gấp, bóng và viền vàng được vẽ vào texture: mỗi lớp là một mặt riêng, không có hai mặt nào trùng độ sâu.
 * ================================================================ */
export interface Envelope {
  group: THREE.Group
  flap: THREE.Group
  /** Bóng nắp thư đổ lên túi trước: tắt dần khi nắp mở. */
  flapShade: THREE.MeshBasicMaterial
  seal: THREE.Mesh
  sealHalves: THREE.Mesh[]
  paper: THREE.Mesh
  glow: THREE.Sprite
  reset(): void
}

const W = 1.7
const H = 1.1
const FLAP = H * 0.64
const GOLD = '#D2A75C'
const Z = { lining: 0.002, paper: 0.012, pocket: 0.026, shade: 0.03, flap: 0.036, seal: 0.04 }

type Box = [x0: number, y0: number, x1: number, y1: number]

/** Vẽ bằng đơn vị world (y hướng lên) để nét vẽ khớp với hình khối. */
function paint(box: Box, res: number, draw: (g: CanvasRenderingContext2D) => void) {
  const [x0, y0, x1, y1] = box
  const c = document.createElement('canvas')
  c.width = Math.round((x1 - x0) * res)
  c.height = Math.round((y1 - y0) * res)
  const g = c.getContext('2d')!
  g.setTransform(res, 0, 0, -res, -x0 * res, y1 * res)
  g.lineJoin = g.lineCap = 'round'
  draw(g)
  const map = new THREE.CanvasTexture(c)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 4
  return map
}

/** Hình phẳng với uv trải đều trên `box`. */
function sheet(shape: THREE.Shape, [x0, y0, x1, y1]: Box) {
  const g = new THREE.ShapeGeometry(shape, 12)
  const { position: p, uv } = g.attributes
  for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) - x0) / (x1 - x0), (p.getY(i) - y0) / (y1 - y0))
  return g
}

type Pen = Pick<CanvasRenderingContext2D, 'moveTo' | 'lineTo' | 'quadraticCurveTo' | 'closePath'>

/** Thân thư với hai góc dưới bo tròn. `mouth`: miệng túi khoét chữ V xuống tới độ cao này. */
function bodyPath(g: Pen, inset = 0, mouth?: number) {
  const [x, y, r] = [W / 2 - inset, H / 2 - inset, 0.06]
  g.moveTo(-x, y)
  g.lineTo(-x, -y + r)
  g.quadraticCurveTo(-x, -y, -x + r, -y)
  g.lineTo(x - r, -y)
  g.quadraticCurveTo(x, -y, x, -y + r)
  g.lineTo(x, y)
  if (mouth !== undefined) {
    g.lineTo(0.08, mouth + 0.05)
    g.quadraticCurveTo(0, mouth, -0.08, mouth + 0.05)
  }
  g.closePath()
}

/** Tam giác mũi bo tròn: đáy nằm ngang ở `y`, mũi cao `tall` (âm = chúc xuống). */
function pointPath(g: Pen, half: number, y: number, tall: number) {
  const k = 0.87
  g.moveTo(-half, y)
  g.lineTo(-half * (1 - k), y + tall * k)
  g.quadraticCurveTo(0, y + tall * 1.02, half * (1 - k), y + tall * k)
  g.lineTo(half, y)
  g.closePath()
}

function heartPoints(size: number, from: number, to: number) {
  return Array.from({ length: 17 }, (_, i) => {
    const t = from + ((to - from) * i) / 16
    const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)
    return new THREE.Vector2(Math.sin(t) ** 3 * size, ((y + 2.5) / 16) * size)
  })
}

function waxPoints(from: number, to: number) {
  return Array.from({ length: 29 }, (_, i) => {
    const a = from + ((to - from) * i) / 28
    const r = 0.155 * (1 + 0.045 * Math.sin(a * 5 + 1) + 0.03 * Math.sin(a * 8 + 2)) // giọt sáp ép tay, không tròn đều
    return new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r)
  })
}

/** Khối sáp từ hai đường viền: đĩa sáp và trái tim nổi. */
function waxGeometry(disc: THREE.Vector2[], heart: THREE.Vector2[]) {
  const slab = (pts: THREE.Vector2[], depth: number, bevel: number) =>
    new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 4 })
  return mergeGeometries([slab(disc, 0.014, 0.016).translate(0, 0, 0.016), slab(heart, 0.006, 0.01).translate(0, 0, 0.046)])!
}

/** Đường nứt răng cưa nối hai đầu của một nửa viền. */
function crack(half: THREE.Vector2[]) {
  const a = half[half.length - 1]
  const b = half[0]
  const zig = [0.02, -0.022, 0.018, -0.012]
  const sign = b.y > a.y ? 1 : -1
  return [...half, ...zig.map((x, i) => new THREE.Vector2(sign > 0 ? x : zig[3 - i], THREE.MathUtils.lerp(a.y, b.y, (i + 1) / 5)))]
}

/** Hoa văn tim nhỏ lặp lại cho lớp lót. */
function liningTexture() {
  const map = paint([0, 0, 0.2, 0.2], 640, (g) => {
    g.fillStyle = '#E9A6B7'
    g.fillRect(0, 0, 0.2, 0.2)
    g.fillStyle = '#F6CDD7'
    for (const [x, y] of [[0.05, 0.05], [0.15, 0.15]]) {
      g.beginPath()
      for (const p of heartPoints(0.022, 0, Math.PI * 2)) g.lineTo(x + p.x, y + p.y)
      g.fill()
    }
  })
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  return map
}

/** Lá thư với những dòng chữ viết tay cách điệu. */
function letterTexture(box: Box) {
  const rand = seeded(12)
  return paint(box, 420, (g) => {
    const [x0, y0, x1, y1] = box
    g.fillStyle = '#FFFCF6'
    g.fillRect(x0, y0, x1 - x0, y1 - y0)
    g.strokeStyle = 'rgba(122,82,98,0.72)'
    for (let row = 0; row < 8; row++) {
      const y = y1 - 0.13 - row * 0.095
      const end = row === 0 ? x0 + 0.55 : row === 7 ? x0 + 0.7 : x1 - 0.12 - rand() * 0.16
      g.lineWidth = row === 0 ? 0.011 : 0.0075
      for (let x = x0 + 0.12; x < end; ) {
        const word = Math.min(end, x + 0.07 + rand() * 0.13)
        const seed = rand() * 9
        g.beginPath()
        for (let s = x; s <= word; s += 0.002) g.lineTo(s, y + (Math.sin(s * 170 + seed) * 0.7 + Math.sin(s * 61 + seed) * 0.5) * 0.012)
        g.stroke()
        x = word + 0.035
      }
    }
    g.fillStyle = '#D9788F'
    g.beginPath()
    for (const p of heartPoints(0.045, 0, Math.PI * 2)) g.lineTo(x1 - 0.2 + p.x, y0 + 0.14 + p.y)
    g.fill()
  })
}

export function createEnvelope(): Envelope {
  const group = new THREE.Group()
  const body: Box = [-W / 2, -H / 2, W / 2, H / 2]
  const matte = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ roughness: 0.9, ...o })
  const layer = (geo: THREE.BufferGeometry, mat: THREE.Material, z: number, parent: THREE.Object3D = group) => {
    const m = new THREE.Mesh(geo, mat)
    m.position.z = z
    parent.add(m)
    return m
  }

  // Lưng thư có bề dày + lớp lót
  const back = new THREE.Shape()
  bodyPath(back)
  layer(new THREE.ExtrudeGeometry(back, { depth: 0.024, bevelEnabled: false }), matte({ color: '#F5E6D6' }), -0.024)
  const lining = liningTexture()
  const tile: Box = [0, 0, 0.2, 0.2]
  layer(sheet(back, tile), matte({ map: lining }), Z.lining)

  // Lá thư
  const page: Box = [-W / 2 + 0.09, -H / 2 + 0.05, W / 2 - 0.09, H / 2 - 0.06]
  const pageShape = new THREE.Shape([new THREE.Vector2(page[0], page[1]), new THREE.Vector2(page[2], page[1]), new THREE.Vector2(page[2], page[3]), new THREE.Vector2(page[0], page[3])])
  const paper = layer(sheet(pageShape, page), matte({ map: letterTexture(page) }), Z.paper)

  // Túi trước: hai vạt bên, vạt dưới đè lên với bóng mềm, viền vàng
  const mouth = -0.02
  const pocket = new THREE.Shape()
  bodyPath(pocket, 0, mouth)
  const pocketMap = paint(body, 600, (g) => {
    g.fillStyle = '#F3E1CF'
    g.fillRect(-W / 2, -H / 2, W, H)
    g.save()
    g.shadowColor = 'rgba(120,70,70,0.42)'
    g.shadowBlur = 26
    g.fillStyle = '#FBF0E3'
    g.beginPath()
    pointPath(g, W / 2 + 0.02, -H / 2 - 0.02, H / 2 + mouth - 0.01)
    g.fill()
    g.restore()
    g.strokeStyle = GOLD
    g.lineWidth = 0.011
    g.beginPath()
    bodyPath(g, 0.05)
    g.stroke()
  })
  layer(sheet(pocket, body), matte({ map: pocketMap }), Z.pocket)

  // Bóng của nắp trên túi
  const flapShade = new THREE.MeshBasicMaterial({
    map: paint(body, 150, (g) => {
      g.shadowColor = 'rgba(110,60,70,0.75)'
      g.shadowBlur = 9
      g.shadowOffsetY = 3
      g.fillStyle = 'rgba(110,60,70,0.55)'
      g.beginPath()
      pointPath(g, W / 2 - 0.03, H / 2, -FLAP)
      g.fill()
    }),
    transparent: true,
    depthWrite: false,
  })
  layer(sheet(pocket, body), flapShade, Z.shade)

  // Nắp trên: bản lề ở mép trên; mặt ngoài giấy kem viền vàng, mặt trong là lớp lót
  const flap = new THREE.Group()
  const flapShape = new THREE.Shape()
  pointPath(flapShape, W / 2, 0, -FLAP)
  const flapBox: Box = [-W / 2, -FLAP * 1.02, W / 2, 0]
  const flapMap = paint(flapBox, 600, (g) => {
    const tone = g.createLinearGradient(0, 0, 0, -FLAP)
    tone.addColorStop(0, '#F8EADB')
    tone.addColorStop(1, '#FFF7EC')
    g.fillStyle = tone
    g.fillRect(-W / 2, -FLAP * 1.02, W, FLAP * 1.02)
    g.strokeStyle = GOLD
    g.lineWidth = 0.011
    g.beginPath()
    pointPath(g, W / 2 - 0.13, -0.05, -FLAP + 0.105)
    g.stroke()
  })
  layer(sheet(flapShape, flapBox), matte({ map: flapMap }), 0, flap)
  layer(sheet(flapShape, tile), matte({ map: lining, side: THREE.BackSide }), 0, flap)
  group.add(flap)

  // Sáp niêm phong: nguyên khối, và hai mảnh nứt răng cưa hiện ra khi mở
  const waxMat = new THREE.MeshPhysicalMaterial({ color: '#C24A66', roughness: 0.38, clearcoat: 0.8, clearcoatRoughness: 0.25 })
  const seal = new THREE.Mesh(waxGeometry(waxPoints(0, Math.PI * 2), heartPoints(0.075, 0, Math.PI * 2)), waxMat)
  seal.position.set(0, H / 2 - FLAP + 0.06, Z.seal)
  group.add(seal)
  const sealHalves = [
    [waxPoints(Math.PI / 2, Math.PI * 1.5), heartPoints(0.075, Math.PI * 2, Math.PI)],
    [waxPoints(Math.PI / 2, -Math.PI / 2), heartPoints(0.075, 0, Math.PI)],
  ].map(([disc, heart]) => {
    const half = new THREE.Mesh(waxGeometry(crack(disc), crack(heart)), waxMat)
    group.add(half)
    return half
  })

  const glow = glowSprite('#FFE7C8', 3.2, 0.5)
  glow.position.z = -0.2
  group.add(glow)

  const reset = () => {
    flap.position.set(0, H / 2, Z.flap)
    flap.rotation.set(0, 0, 0)
    flapShade.opacity = 1
    paper.position.set(0, 0, Z.paper)
    seal.visible = true
    for (const half of sealHalves) {
      half.visible = false
      half.position.copy(seal.position)
      half.rotation.set(0, 0, 0)
      half.scale.setScalar(1)
    }
    glow.material.opacity = 0.5
  }
  reset()
  return { group, flap, flapShade, seal, sealHalves, paper, glow, reset }
}
