import * as THREE from 'three'
import { gsap } from 'gsap'
import type { BeatId } from '../../state/director'
import type { QualitySettings } from '../quality'
import { palette, seeded, setShadows } from '../shared'
import { createCharacter, type Character } from './characters'
import { createBurst, createLightWave, createMotes, type Burst, type LightWave, type Motes } from './effects'
import { createEnvelope, type Envelope } from './envelope'
import { createEnvironment, type Environment } from './environment'
import { plantPines } from './forest'
import { createGarden, type Garden } from './garden'
import { createGlows, type GlowPoint } from './glows'
import { layout } from './layout'
import {
  createCrystalHeart,
  createGiftBox,
  createPetalBox,
  createSnowGlobe,
  syncPetalEmissive,
  type CrystalHeart,
  type GiftBox,
  type PetalBox,
  type SnowGlobe,
} from './props'
import { createSnow, type Snow } from './snow'
import { createChristmasTree, type ChristmasTree } from './tree'

export interface World {
  env: Environment
  snow: Snow
  garden: Garden
  tree: ChristmasTree
  bear: Character
  bunny: Character
  gift: GiftBox
  giftStage: THREE.Group
  giftBurst: Burst
  giftMotes: Motes
  globe: SnowGlobe
  globeSnow: Motes
  envelope: Envelope
  envelopeAnchor: THREE.Group
  petalBox: PetalBox
  heart: CrystalHeart
  heartAnchor: THREE.Group
  heartBurst: Burst
  heartMotes: Motes
  fireworks: Burst[]
  waves: LightWave[]
  spot: THREE.SpotLight
  /** Đồ vật có thể chạm theo beat hiện tại. */
  pickables: THREE.Object3D[]
  /** 0..1: người xem đang trỏ vào đồ vật chạm được. */
  hover: { value: number }
  /** Bụi sáng nhỏ nở ra ở chỗ người xem chạm. */
  touch: Burst
  pose(beat: BeatId): void
  update(t: number, dt: number, camera: THREE.Camera): void
}

/** Các bước dựng world; mỗi bước nhường frame để màn loading cập nhật. */
export async function buildWorld(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
  q: QualitySettings,
  progress: (p: number) => void,
): Promise<World> {
  const yieldFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()))

  const env = createEnvironment(scene, renderer, q)
  progress(0.15)
  await yieldFrame()

  const snow = createSnow(q.snow)
  scene.add(snow.points)

  /* ----- Sân khấu hộp quà mở đầu ----- */
  const giftStage = new THREE.Group()
  const rand = seeded(77)
  {
    // đế quả cầu tuyết: gỗ sơn mài màu mận, viền vàng, mặt tuyết bên trong
    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(2.6, 3.0, 0.5, 64),
      new THREE.MeshPhysicalMaterial({ color: '#86597F', roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.3, sheen: 0.5, sheenColor: new THREE.Color('#F7C9D4') }),
    )
    const snowTop = new THREE.Mesh(
      new THREE.CircleGeometry(2.25, 64),
      new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.9 }),
    )
    snowTop.rotation.x = -Math.PI / 2
    snowTop.position.y = 0.005
    snowTop.receiveShadow = q.shadows
    giftStage.add(snowTop)
    pedestal.position.y = -0.25
    pedestal.receiveShadow = q.shadows
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(2.62, 0.09, 16, 96),
      new THREE.MeshStandardMaterial({ color: palette.champagne, metalness: 0.45, roughness: 0.32 }),
    )
    rim.rotation.x = Math.PI / 2
    rim.position.y = 0.0
    // vòng đèn hạt nhỏ quanh đế
    const fairy: GlowPoint[] = Array.from({ length: 28 }, (_, i) => {
      const a = (i / 28) * Math.PI * 2
      return { pos: new THREE.Vector3(Math.cos(a) * 2.82, -0.26, Math.sin(a) * 2.82), size: 0.5, color: i % 2 ? '#FFD9A0' : '#FFC2D6', opacity: 1 }
    })
    giftStage.add(createGlows(fairy, { twinkle: 2.2, depth: 0.8 }).mesh)
    // rừng thông tí hon trong quả cầu
    const mini: [number, number, number][] = [[-1.45, -0.55, 0.34], [1.42, -0.7, 0.3], [-0.95, -1.35, 0.42], [1.0, -1.4, 0.38], [0.1, -1.75, 0.46], [-1.75, 0.25, 0.22]]
    giftStage.add(plantPines(mini.map(([x, z, k], i) => ({ pos: new THREE.Vector3(x, 0, z), s: k, h: 1, rot: i * 1.7 })), q.shadows))
    // đèn chính ấm từ trước-trên + viền tím phía sau tách quả cầu khỏi nền đêm
    const key = new THREE.SpotLight('#FFE2C4', 46, 16, 0.5, 0.7, 1.4)
    key.position.set(2.6, 6.5, 5)
    key.target.position.set(0, 0.8, 0)
    const back = new THREE.PointLight('#B9A0FF', 16, 12, 1.4)
    back.position.set(-1.5, 3.2, -3.5)
    giftStage.add(key, key.target, back)
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(60, 48),
      new THREE.MeshStandardMaterial({ color: '#E9D7EA', roughness: 1 }),
    )
    floor.rotation.x = -Math.PI / 2
    floor.position.y = -0.5
    floor.receiveShadow = q.shadows
    giftStage.add(pedestal, rim, floor)
    // hộp quà nhỏ xung quanh bệ
    const smallColors = ['#C9B8E8', '#BFD9F2', '#F6EBDD', '#F7C9D4']
    for (let i = 0; i < 7; i++) {
      // chỉ đặt ở nửa sau bệ: hộp ở phía trước sẽ chắn camera và chữ phía dưới
      const a = Math.PI * (1.05 + (i / 6) * 0.9)
      const r = 3.6 + rand() * 1.6
      const s = 0.35 + rand() * 0.35
      const b = new THREE.Mesh(
        new THREE.BoxGeometry(s, s * 0.85, s),
        new THREE.MeshStandardMaterial({ color: smallColors[i % smallColors.length], roughness: 0.5 }),
      )
      b.position.set(Math.cos(a) * r, -0.5 + s * 0.42, Math.sin(a) * r)
      b.rotation.y = rand() * Math.PI
      const band = new THREE.Mesh(
        new THREE.BoxGeometry(s * 0.18, s * 0.86, s * 1.02),
        new THREE.MeshStandardMaterial({ color: palette.gold, metalness: 0.7, roughness: 0.35 }),
      )
      b.add(band)
      giftStage.add(b)
    }
    // ánh đèn bokeh pastel phía xa
    const bokeh = ['#FFD9B0', '#FFC2D6', '#D9CCFF', '#CDE6FF']
    const lights: GlowPoint[] = Array.from({ length: 40 }, (_, i) => {
      const a = rand() * Math.PI * 2
      const r = 12 + rand() * 14
      return { pos: new THREE.Vector3(Math.cos(a) * r, 0.5 + rand() * 8, Math.sin(a) * r), size: 1.4 + rand() * 2.6, color: bokeh[i % bokeh.length], opacity: 0.35 + rand() * 0.45 }
    })
    giftStage.add(createGlows(lights, { twinkle: 0.8, depth: 0.7, drift: 0.4 }).mesh)
    setShadows(rim, q, true, false)
  }
  const gift = createGiftBox(q)
  giftStage.add(gift.group)
  const giftBurst = createBurst({ count: q.tier === 'low' ? 160 : 320, speed: 4.5, gravity: 0.25, life: 2.6, size: 0.12, seed: 9 })
  giftStage.add(giftBurst.points)
  const giftMotes = createMotes(
    { count: 120, center: new THREE.Vector3(0, 0, 0), radius: 4.5, height: 4, size: 0.07, colors: ['#FFE3B0', '#FFC9D8', '#FFFFFF'], rise: 0.15, seed: 5 },
  )
  giftStage.add(giftMotes.points)
  const globe = createSnowGlobe(2.3, 0.6)
  giftStage.add(globe.group)
  const globeSnow = createMotes(
    { count: q.tier === 'low' ? 90 : 180, center: new THREE.Vector3(0, 0.05, 0), radius: 1.35, height: 2.7, size: 0.085, colors: ['#FFFFFF', '#FFF1DA', '#FFE3EC'], rise: -0.22, seed: 21 },
  )
  giftStage.add(globeSnow.points)
  scene.add(giftStage)
  progress(0.3)
  await yieldFrame()

  /* ----- Khu vườn ----- */
  const garden = createGarden(q)
  scene.add(garden.group)
  progress(0.5)
  await yieldFrame()

  const tree = createChristmasTree(q)
  tree.group.position.copy(layout.tree)
  scene.add(tree.group)

  const bear = createCharacter('bear', q)
  const bunny = createCharacter('bunny', q)
  scene.add(bear.root, bunny.root)
  progress(0.65)
  await yieldFrame()

  /* ----- Phong thư ----- */
  const envelope = createEnvelope()
  const envelopeAnchor = new THREE.Group()
  envelopeAnchor.add(envelope.group)
  scene.add(envelopeAnchor)

  /* ----- Hộp pha lê + trái tim ----- */
  const petalBox = createPetalBox(q)
  petalBox.group.position.copy(layout.crystal)
  scene.add(petalBox.group)
  const heart = createCrystalHeart()
  const heartAnchor = new THREE.Group()
  heartAnchor.add(heart.group)
  scene.add(heartAnchor)
  const heartBurst = createBurst({ count: q.tier === 'low' ? 160 : 300, speed: 3.5, gravity: 0.1, life: 2.8, size: 0.13, seed: 13 })
  scene.add(heartBurst.points)
  const heartMotes = createMotes(
    { count: q.tier === 'low' ? 60 : 140, center: new THREE.Vector3(0, -1.2, 0), radius: 1.8, height: 3.2, size: 0.06, colors: ['#FFD1DC', '#F3D9A8', '#FFFFFF', '#E8D9FF'], rise: 0.25, seed: 17 },
  )
  heartAnchor.add(heartMotes.points)

  /* ----- Pháo hoa + sóng sáng ----- */
  const fwCount = q.tier === 'low' ? 3 : q.tier === 'medium' ? 4 : 6
  const fireworks: Burst[] = []
  for (let i = 0; i < fwCount; i++) {
    const fw = createBurst({ count: q.fireworkParticles, speed: 18, gravity: 1.8, life: 2.6, size: 0.7, seed: 100 + i, additive: false })
    scene.add(fw.points)
    fireworks.push(fw)
  }
  const touch = createBurst({ count: q.tier === 'low' ? 24 : 44, speed: 1.9, gravity: 0.5, life: 1.3, size: 0.075, seed: 57 })
  scene.add(touch.points)
  const waves: LightWave[] = []
  for (let i = 0; i < 3; i++) {
    const w = createLightWave(46, i === 1 ? '#FFE0C2' : '#FFC2D6')
    w.mesh.position.set(0, 0.25 + i * 0.01, 0)
    scene.add(w.mesh)
    waves.push(w)
  }

  const spot = new THREE.SpotLight('#FFD9E2', 0, 22, 0.42, 0.85, 1.2)
  spot.position.copy(layout.confession).add(new THREE.Vector3(0.5, 10, 4))
  spot.target.position.copy(layout.confession)
  scene.add(spot, spot.target)

  // Three.js biên dịch lại mọi vật liệu khi SỐ đèn đang hiện thay đổi (khựng cả giây), nên mọi beat
  // dùng đúng một số lượng: khu vườn có các đèn lồng + cây hồng + cây thông; hộp quà bù bằng đèn tắt;
  // cảnh pha lê mượn suất của những đèn lồng xa nó nhất.
  const spareLanterns = [...garden.lanternLights].sort(
    (a, b) => b.position.distanceToSquared(layout.crystal) - a.position.distanceToSquared(layout.crystal),
  )
  for (let i = 0; i < garden.lanternLights.length; i++) giftStage.add(new THREE.PointLight('#FFFFFF', 0, 1))

  progress(0.8)
  await yieldFrame()

  const characters = [bear, bunny]
  const world: World = {
    env,
    snow,
    garden,
    tree,
    bear,
    bunny,
    gift,
    giftStage,
    giftBurst,
    giftMotes,
    globe,
    globeSnow,
    envelope,
    envelopeAnchor,
    petalBox,
    heart,
    heartAnchor,
    heartBurst,
    heartMotes,
    fireworks,
    waves,
    spot,
    pickables: [],
    hover: { value: 0 },
    touch,

    pose(beat) {
      // dừng mọi tween đang chạy trên các giá trị dùng chung của world
      gsap.killTweensOf([
        env.night,
        snow.intensity,
        tree.lit,
        tree.boost,
        garden.lights,
        garden.glowTree.glow,
        garden.heartMotes.opacity,
        spot,
        heart.pulse,
        heartAnchor.position,
        heartAnchor.scale,
        envelopeAnchor.position,
        envelopeAnchor.rotation,
        petalBox.emissive,
      ])
      const inGift = beat === 'gift'
      giftStage.visible = inGift
      garden.group.visible = !inGift
      tree.group.visible = !inGift
      for (const c of characters) c.root.visible = !inGift
      spot.visible = !inGift // hộp quà có đèn chiếu riêng
      petalBox.light.visible = beat === 'crystal' // màn kết không dùng tới
      const borrowed = beat === 'crystal' ? 2 : beat === 'finale' ? 1 : 0
      spareLanterns.forEach((l, i) => (l.visible = i >= borrowed))

      env.fog.near = inGift ? 12 : 26
      env.fog.far = inGift ? 55 : 145
      // mở đầu ở giờ xanh (blue hour): quả cầu tuyết sáng ấm giữa trời tím có sao
      env.setNight(inGift ? 0.82 : 0)
      globe.reset()
      globeSnow.opacity.value = 1
      snow.intensity.value = 1
      tree.lit.value = 1
      tree.boost.value = 1
      garden.lights.value = 0.55
      garden.glowTree.glow.value = 0.5
      garden.heartMotes.opacity.value = beat === 'letter' ? 0.8 : 0
      spot.intensity = beat === 'letter' ? 60 : 0
      for (const w of waves) w.progress.value = 0
      for (const f of fireworks) f.reset()
      giftBurst.reset()
      heartBurst.reset()

      gift.reset()
      envelope.reset()
      envelopeAnchor.visible = beat === 'letter'
      // phong thư bay ra từ tán cây phát sáng
      envelopeAnchor.position.copy(garden.glowTree.group.position).add(new THREE.Vector3(0, 3.2, 0))
      envelopeAnchor.rotation.set(0, 0, 0)
      envelopeAnchor.scale.setScalar(0.4)

      petalBox.reset()
      petalBox.group.visible = beat === 'crystal' || beat === 'finale'
      heart.reset()
      heartAnchor.visible = beat === 'crystal' || beat === 'finale'
      heartAnchor.position.copy(layout.crystal).add(new THREE.Vector3(0, 0.7, 0))
      heartAnchor.scale.setScalar(0.6)
      heartMotes.opacity.value = 0
      if (beat === 'finale') {
        for (const p of petalBox.panels) p.rotation.x = Math.PI / 2 + 0.04
        petalBox.lid.position.set(1.6, 0.12, 0.6)
        petalBox.lid.rotation.set(0.2, 0.6, 0.1)
        heartAnchor.position.copy(layout.crystal).add(new THREE.Vector3(0, 3.05, 0))
        heartAnchor.scale.setScalar(1.25)
        heartMotes.opacity.value = 1
      }

      const C = layout.confession
      const K = layout.crystal
      // khung bóng đổ ôm sát từng cảnh: cùng một shadow map nhưng cảnh gần được bóng sắc hơn nhiều
      const [center, radius] = {
        gift: [new THREE.Vector3(0, 0, 0), 7],
        garden: [new THREE.Vector3(0, 0, 4), 32],
        hearts: [new THREE.Vector3(0, 0, 9), 18],
        confession: [new THREE.Vector3(C.x, 0, C.z - 2), 15],
        letter: [new THREE.Vector3(C.x, 0, C.z - 2), 15],
        crystal: [new THREE.Vector3(K.x, 0, K.z - 2), 16],
        finale: [new THREE.Vector3(0, 0, 0), 40],
      }[beat] as [THREE.Vector3, number]
      env.focusShadow(center, radius)
      switch (beat) {
        case 'gift':
          break
        case 'garden':
        case 'hearts':
          bear.reset(layout.walkStart.clone().add(new THREE.Vector3(-0.6, 0, 0)), Math.PI)
          bunny.reset(layout.walkStart.clone().add(new THREE.Vector3(0.6, 0, 0)), Math.PI)
          break
        case 'confession':
          bear.reset(C.clone().add(new THREE.Vector3(-2.4, 0, 0.8)), Math.PI / 2)
          bunny.reset(C.clone().add(new THREE.Vector3(1.6, 0, 0.8)), -Math.PI / 2)
          break
        case 'letter':
          bear.reset(C.clone().add(new THREE.Vector3(-0.5, 0, 0.9)), 0.15)
          bunny.reset(C.clone().add(new THREE.Vector3(0.5, 0, 0.9)), -0.15)
          bunny.anim.lean = 0.3
          bear.anim.lookUp = bunny.anim.lookUp = 0.5 // cùng ngước nhìn lá thư
          break
        case 'crystal':
          // đứng trước hộp quà, quay lưng về người xem, cùng ngước nhìn trái tim
          bear.reset(K.clone().add(new THREE.Vector3(-0.68, 0, 2.3)), Math.PI - 0.25)
          bunny.reset(K.clone().add(new THREE.Vector3(0.42, 0, 2.35)), Math.PI + 0.15)
          break
        case 'finale':
          bear.reset(layout.plaza.clone().add(new THREE.Vector3(-0.5, 0, 0)), 0.1)
          bunny.reset(layout.plaza.clone().add(new THREE.Vector3(0.5, 0, 0)), -0.1)
          bunny.anim.lean = 0.4
          bear.anim.lean = 0.2
          break
      }

      world.pickables =
        beat === 'gift' ? [gift.pickTarget, globe.group] : beat === 'letter' ? [envelope.group] : beat === 'crystal' ? [heart.group] : []
    },

    update(t, dt, camera) {
      if (giftStage.visible) {
        gift.group.position.y = Math.sin(t * 1.3) * 0.04
        gift.group.rotation.y = Math.sin(t * 0.35) * 0.18
        gift.shaker.scale.setScalar(1 + world.hover.value * 0.035)
      } else {
        garden.update(t, camera)
        // đung đưa chậm quanh mặt chính thay vì quay tròn: không bao giờ xoay ngang thành một thanh mỏng
        tree.star.rotation.y = Math.sin(t * 0.55) * 0.5
        tree.star.rotation.z = Math.sin(t * 0.8 + 1) * 0.04
        for (const c of characters) c.update(t, dt)
      }
      if (envelopeAnchor.visible) {
        envelope.group.position.y = Math.sin(t * 1.4) * 0.06
        envelope.group.rotation.z = Math.sin(t * 0.9) * 0.04
        envelope.group.scale.setScalar(1 + world.hover.value * 0.04)
      }
      if (heartAnchor.visible) {
        heart.group.position.y = Math.sin(t * 1.2) * 0.08
        // đung đưa để luôn thấy hình tim, không quay ngang thành một thanh dày
        heart.group.rotation.y = Math.sin(t * 0.6) * 0.7
        heart.update(t, world.hover.value)
      }
      if (petalBox.group.visible) syncPetalEmissive(petalBox)
      // khối tuyết luôn bao quanh camera
      snow.center.copy(camera.position)
    },
  }
  progress(0.9)
  return world
}
