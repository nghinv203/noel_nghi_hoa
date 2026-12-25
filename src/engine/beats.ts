import * as THREE from 'three'
import { audio } from '../audio/audio'
import type { BeatId, Director, Phase } from '../state/director'
import { shot, type CameraRig, type Shot } from './CameraRig'
import { layout } from './world/layout'
import type { World } from './world/world'

export interface BeatCtx {
  world: World
  rig: CameraRig
  director: Director
  reduced: boolean
  veil: HTMLElement
  /** Timeline thuộc beat hiện tại; bị kill khi đổi beat. */
  tl(vars?: gsap.TimelineVars): gsap.core.Timeline
  track<T extends gsap.core.Animation>(a: T): T
  phase(p: Phase): void
  next(): void
  /** Di chuyển camera; khi giảm chuyển động thì cắt cảnh qua màn mờ. */
  move(s: Shot, duration: number, ease?: string, arc?: number): gsap.core.Animation
  veilTo(opacity: number, duration: number): gsap.core.Tween
}

export interface Beat {
  enter(ctx: BeatCtx): void
  interact?(ctx: BeatCtx): void
}

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const C = layout.confession
const K = layout.crystal

/* --------------------------- Các shot camera --------------------------- */
const shots = {
  giftHero: shot([0, 0.95, 0], [0, 0.34, 1], 3.35),
  /** Mở màn: lùi xa, hơi cao, rồi đẩy chậm vào quả cầu. */
  giftReveal: shot([0, 1.4, 0], [0.35, 0.6, 1], 6.4),
  giftDive: shot([0, 0.9, 0], [0, 1, 0.12], 0.32),
  gardenClose: shot([0.6, 0.7, 21.5], [0.25, 0.22, 1], 1.5),
  gardenWide: shot([0, 3, 2], [0.12, 0.42, 1], 17),
  gardenTree: shot([0, 5.5, 0], [0.3, 0.16, 1], 7.2),
  heartsStart: shot([0, 0.9, 18.6], [1, 0.3, -0.4], 2.4),
  heartsSide: shot([0, 0.9, 9.4], [1, 0.3, -0.35], 2.4),
  heartsFront: shot([0, 1.35, 8.6], [0.14, 0.2, 1], 2.5),
  confessionWide: shot([C.x, 1.7, C.z - 1.4], [0.12, 0.3, 1], 5.4),
  confessionTwo: shot([C.x + 0.2, 1.3, C.z + 0.8], [0.05, 0.13, 1], 2.3),
  letter: shot([C.x, 2.1, C.z + 2.6], [0, 0.05, 1], 1.9),
  crystalWide: shot([K.x, 1.2, K.z], [0.42, 0.42, 1], 3.3),
  crystalHeart: shot([K.x - 0.1, 2.15, K.z], [0.04, 0.17, 1], 2.25),
  finaleHeart: shot([K.x, 3.05, K.z], [0.3, 0.2, 1], 2.4),
  finaleSky: shot([0, 13, 0], [0.3, 0.05, 1], 6.5),
  /** Thấp và gần vừa đủ để thấy cả khu vườn lẫn chân trời đêm phía sau. */
  finaleAerial: shot([1, 4.5, 0], [0.08, 0.25, 1], 20),
}

/* ------------------------------ 01 · Gift ------------------------------ */
const gift: Beat = {
  enter(ctx) {
    ctx.rig.drift = 1
    if (ctx.reduced) ctx.rig.cut(shots.giftHero)
    else {
      ctx.rig.cut(shots.giftReveal)
      ctx.track(ctx.move(shots.giftHero, 5.5, 'power2.out'))
    }
    ctx.track(ctx.veilTo(0, 1.6))
    ctx.phase('await')
  },
  interact(ctx) {
    const { gift: g, giftBurst, snow, globe, globeSnow } = ctx.world
    ctx.phase('cinematic')
    const tl = ctx.tl()
    // 0. Vòm kính của quả cầu tuyết nhấc lên và tan vào không khí
    tl.to(globe.group.position, { y: 1.6, duration: 1.3, ease: 'power2.in' }, 0)
    tl.to(globe.group.scale, { x: 1.12, y: 1.12, z: 1.12, duration: 1.3, ease: 'sine.out' }, 0)
    tl.to(globe.opacity, { value: 0, duration: 1.1, ease: 'power1.in' }, 0.2)
    tl.to(globeSnow.opacity, { value: 0, duration: 1.2 }, 2.0)
    // 1. Nơ lỏng ra
    tl.call(() => audio.sfx.chime())
    tl.to(g.bow.scale, { x: 1.12, y: 1.12, z: 1.12, duration: 0.45, ease: 'sine.out' }, 0)
    tl.to(g.bow.rotation, { z: 0.25, duration: 0.45, ease: 'sine.inOut', yoyo: true, repeat: 1 }, 0)
    tl.to(g.bow.position, { y: '+=1.6', x: '+=0.7', duration: 1.0, ease: 'power2.in' }, 0.75)
    tl.to(g.bow.rotation, { x: -1.2, y: 1.4, duration: 1.0, ease: 'power1.in' }, 0.75)
    tl.to(g.bow.scale, { x: 0.001, y: 0.001, z: 0.001, duration: 0.6, ease: 'power2.in' }, 1.2)
    // 2. Hộp rung nhẹ
    tl.call(() => audio.sfx.shake(), [], 1.0)
    tl.to(g.shaker.rotation, { keyframes: { z: [0, 0.07, -0.07, 0.06, -0.05, 0.03, 0] }, duration: 0.9, ease: 'none' }, 1.0)
    tl.to(g.shaker.position, { keyframes: { y: [0, 0.06, 0, 0.05, 0] }, duration: 0.9, ease: 'none' }, 1.0)
    // 3. Nắp bật mở
    tl.call(() => audio.sfx.open(), [], 2.0)
    tl.to(g.lid.rotation, { x: -1.95, duration: 0.8, ease: 'back.out(1.6)' }, 2.0)
    // 4. Ánh sáng phép thuật bùng ra
    tl.to(g.innerGlow.material, { opacity: 1, duration: 0.5 }, 2.1)
    tl.to(g.innerGlow.scale, { x: 7, y: 7, z: 7, duration: 1.4, ease: 'power2.out' }, 2.1)
    tl.to(g.light, { intensity: 70, duration: 0.8 }, 2.1)
    tl.call(() => {
      giftBurst.fire(V(0, 1.5, 0), '#FFE6C4', '#FFC2D6')
      audio.sfx.sparkle(9)
    }, [], 2.2)
    // 5. Tuyết dày hơn
    tl.to(snow.intensity, { value: 2, duration: 1.5 }, 2.2)
    // 6. Camera lao vào trong hộp quà
    tl.add(ctx.move(shots.giftDive, 2.4, 'power2.in'), 2.8)
    tl.add(ctx.veilTo(1, 0.9), 4.3)
    tl.call(() => ctx.next(), [], 5.3)
  },
}

/* ------------------------------ 02 · Garden ------------------------------ */
const garden: Beat = {
  enter(ctx) {
    const tl = ctx.tl()
    ctx.rig.cut(shots.gardenClose)
    tl.add(ctx.veilTo(0, 2.2), 0.1)
    tl.add(ctx.move(shots.gardenWide, 7, 'power2.inOut', 4), 0.8)
    tl.call(() => ctx.phase('caption'), [], 5)
    tl.add(ctx.move(shots.gardenTree, 5, 'sine.inOut', 1), 8)
    tl.call(() => ctx.phase('ready'), [], 10.5)
  },
}

/* ------------------------------ 03 · Two little hearts ------------------------------ */
const hearts: Beat = {
  enter(ctx) {
    const { bear, bunny, heartBurst } = ctx.world
    const tl = ctx.tl()
    tl.add(ctx.move(shots.heartsStart, 3.5, 'power2.inOut', 2), 0)
    // nhìn nhau và vẫy tay trước khi đi
    tl.call(() => {
      bear.anim.lookAt = bunny.root.position
      bunny.anim.lookAt = bear.root.position
    }, [], 1.2)
    tl.to(bunny.anim, { wave: 1, duration: 0.4, yoyo: true, repeat: 1, repeatDelay: 1.2 }, 1.6)
    tl.to(bear.anim, { happy: 0.6, duration: 0.4, yoyo: true, repeat: 1, repeatDelay: 0.8 }, 2.0)
    // cùng nhau đi dọc lối tuyết
    tl.call(() => {
      bear.anim.lookAt = null
      bunny.anim.lookAt = null
    }, [], 4.1)
    tl.add(bear.walkAlong([V(-0.75, 0, 14), V(-0.6, 0, 9.0)], 8), 4.2)
    tl.add(bunny.walkAlong([V(0.65, 0, 14), V(0.6, 0, 9.0)], 8), 4.2)
    tl.add(ctx.move(shots.heartsSide, 8, 'sine.inOut'), 4.2)
    // giữa đường quay sang nhìn nhau
    tl.call(() => {
      bear.anim.lookAt = bunny.root.position
      bunny.anim.lookAt = bear.root.position
    }, [], 7.5)
    tl.call(() => {
      bear.anim.lookAt = null
      bunny.anim.lookAt = null
    }, [], 9.5)
    // tới nơi: đối mặt, vẫy tay, thỏ nhảy cẫng
    tl.add(bear.face(V(0.6, 0, 9.0), 0.7), 12.3)
    tl.add(bunny.face(V(-0.6, 0, 9.0), 0.7), 12.3)
    tl.call(() => {
      bear.anim.lookAt = bunny.root.position
      bunny.anim.lookAt = bear.root.position
      ctx.phase('caption')
    }, [], 12.6)
    tl.to(bear.anim, { wave: 1, duration: 0.45, yoyo: true, repeat: 1, repeatDelay: 1.4 }, 13)
    tl.to(bunny.anim, { hop: 1, duration: 0.28, ease: 'power2.out', yoyo: true, repeat: 3 }, 13.4)
    tl.to(bunny.anim, { blush: 1, duration: 1 }, 13.4)
    // phép màu nhỏ: một chùm sao rơi phía trên hai bạn
    tl.call(() => {
      heartBurst.fire(V(0, 3.4, 9), '#FFE3A8', '#FFC2D6')
      audio.sfx.sparkle(6)
    }, [], 15.2)
    tl.to([bear.anim, bunny.anim], { lookUp: 1, happy: 1, duration: 0.6 }, 15.3)
    tl.to([bear.anim, bunny.anim], { lookUp: 0, happy: 0, duration: 0.9 }, 17.6)
    tl.add(ctx.move(shots.heartsFront, 4, 'sine.inOut', 0.5), 15.5)
    tl.call(() => ctx.phase('ready'), [], 18.5)
  },
}

/* ------------------------------ 04 · The day I confessed ------------------------------ */
const confession: Beat = {
  enter(ctx) {
    const { bear, bunny, spot, garden: g } = ctx.world
    const tl = ctx.tl()
    tl.add(ctx.move(shots.confessionWide, 5.5, 'power2.inOut', 5), 0)
    tl.call(() => {
      bear.anim.lookAt = bunny.root.position
      bunny.anim.lookAt = bear.root.position
    }, [], 3)
    // 1. Hai bạn tiến về phía nhau
    tl.add(bear.walkAlong([V(C.x - 1.5, 0, C.z + 0.85), V(C.x - 0.62, 0, C.z + 0.8)], 4.2), 4.6)
    tl.add(bunny.walkAlong([V(C.x + 1.05, 0, C.z + 0.8)], 2.2), 6.2)
    tl.add(bear.face(V(C.x + 1.05, 0, C.z + 0.8), 0.5), 8.8)
    tl.add(bunny.face(V(C.x - 0.62, 0, C.z + 0.8), 0.5), 8.6)
    // 2. Dừng lại · 3. Đèn chiếu dịu dàng
    tl.add(ctx.move(shots.confessionTwo, 3.4, 'sine.inOut'), 8.4)
    tl.to(spot, { intensity: 70, duration: 2.4, ease: 'sine.inOut' }, 9.0)
    tl.to(g.lights, { value: 0.35, duration: 2 }, 9.0)
    // 4. Gấu đưa trái tim nhỏ phát sáng
    tl.to(bear.anim, { offer: 1, duration: 1.1, ease: 'sine.inOut' }, 11.2)
    tl.call(() => {
      if (bear.smallHeart) bear.smallHeart.visible = true
      audio.sfx.heart()
    }, [], 11.8)
    if (bear.smallHeart) tl.to(bear.smallHeart.scale, { x: 1, y: 1, z: 1, duration: 1.3, ease: 'elastic.out(1, 0.6)' }, 11.8)
    tl.to(bear.anim, { blush: 0.7, duration: 1 }, 11.8)
    // 5. Thỏ vui sướng
    tl.to(bunny.anim, { blush: 1, duration: 0.8 }, 13.0)
    tl.to(bunny.anim, { happy: 1, duration: 0.5 }, 13.3)
    tl.to(bunny.anim, { hop: 1, duration: 0.26, ease: 'power2.out', yoyo: true, repeat: 3 }, 13.5)
    tl.call(() => audio.sfx.sparkle(8), [], 13.5)
    // 6. Khu vườn ấm và sáng dần lên
    tl.to(g.heartMotes.opacity, { value: 1, duration: 3 }, 13.5)
    tl.to(g.glowTree.glow, { value: 1.4, duration: 3 }, 13.5)
    tl.to(g.lights, { value: 1, duration: 3.5 }, 14)
    tl.to(spot, { intensity: 110, duration: 3 }, 14)
    tl.call(() => ctx.phase('caption'), [], 14.2)
    tl.to(bunny.anim, { happy: 0.3, duration: 1 }, 16.5)
    tl.call(() => ctx.phase('ready'), [], 19.5)
  },
}

/* ------------------------------ 05 · A letter from my heart ------------------------------ */
const ENVELOPE_AT = V(C.x, 3.05, C.z + 2.6) // bay trên đầu hai bạn, không che mặt
const letter: Beat = {
  enter(ctx) {
    const { envelopeAnchor: anchor, envelope } = ctx.world
    const tl = ctx.tl()
    tl.add(ctx.move(shots.letter, 3.5, 'power2.inOut', 1), 0)
    // phong thư bay ra từ cây phát sáng tới trước mặt
    const from = anchor.position.clone()
    const mid = from.clone().lerp(ENVELOPE_AT, 0.5).add(V(1.6, 1.4, 0))
    const curve = new THREE.QuadraticBezierCurve3(from, mid, ENVELOPE_AT)
    const p = { t: 0 }
    tl.to(p, { t: 1, duration: 4, ease: 'sine.inOut', onUpdate: () => curve.getPoint(p.t, anchor.position) }, 1.2)
    tl.to(anchor.scale, { x: 1, y: 1, z: 1, duration: 4, ease: 'sine.inOut' }, 1.2)
    tl.fromTo(anchor.rotation, { x: 0.25, y: -0.7, z: 0.4 }, { x: 0, y: 0, z: 0, duration: 4, ease: 'sine.inOut' }, 1.2)
    tl.to(envelope.glow.material, { opacity: 0.75, duration: 1 }, 4.5)
    tl.call(() => {
      audio.sfx.chime()
      ctx.phase('await')
    }, [], 5.3)
  },
  interact(ctx) {
    const { envelope } = ctx.world
    ctx.phase('cinematic')
    const tl = ctx.tl()
    tl.call(() => {
      audio.sfx.seal()
      envelope.seal.visible = false
      envelope.sealHalves.forEach((h) => (h.visible = true))
    })
    envelope.sealHalves.forEach((h, i) => {
      const dir = i === 0 ? -1 : 1
      tl.to(h.position, { x: `+=${dir * 0.35}`, y: '-=1.4', z: '+=0.3', duration: 1.0, ease: 'power2.in' }, 0)
      tl.to(h.rotation, { z: -dir * 1.6, x: 0.5, duration: 1.0, ease: 'power1.in' }, 0)
      tl.to(h.scale, { x: 0.001, y: 0.001, z: 0.001, duration: 0.4 }, 0.7)
    })
    tl.call(() => audio.sfx.paper(), [], 0.35)
    tl.to(envelope.flapShade, { opacity: 0, duration: 0.4 }, 0.3)
    // nắp lật quá nửa vòng và lùi ra sau lưng thư, để lá thư trượt lên phía trước nó
    tl.to(envelope.flap.rotation, { x: -Math.PI * 1.04, duration: 0.9, ease: 'power2.inOut' }, 0.3)
    tl.to(envelope.flap.position, { z: -0.004, duration: 0.3 }, 0.85)
    tl.to(envelope.paper.position, { y: 0.45, duration: 1.0, ease: 'power2.out' }, 1.15) // đáy thư vẫn nằm trong túi
    tl.add(ctx.rig.zoom(0.86, 1.6), 0.6)
    tl.call(() => ctx.phase('reading'), [], 2.0)
  },
}

/* ------------------------------ 06 · The crystal heart ------------------------------ */
const crystal: Beat = {
  enter(ctx) {
    const { petalBox: box, heart, heartAnchor, heartBurst, heartMotes, bear, bunny } = ctx.world
    const tl = ctx.tl()
    // 1. Camera tiến tới hộp quà
    tl.add(ctx.move(shots.crystalWide, 6.5, 'power2.inOut', 9), 0)
    tl.call(() => {
      bear.anim.lookAt = box.group.position
      bunny.anim.lookAt = box.group.position
    }, [], 4)
    // 2. Hộp quà bắt đầu phát sáng
    tl.call(() => audio.sfx.sparkle(5), [], 6.2)
    tl.to(box.emissive, { value: 1.1, duration: 2.2, ease: 'sine.in' }, 6.2)
    tl.to(box.glow.material, { opacity: 0.7, duration: 2 }, 6.4)
    tl.to(box.glow.scale, { x: 3.2, y: 3.2, z: 3.2, duration: 2 }, 6.4)
    tl.to(box.light, { intensity: 28, duration: 2 }, 6.4)
    // 3. Hộp mở: nắp nhấc lên, bốn vách nở ra như cánh hoa
    tl.call(() => audio.sfx.open(), [], 8.6)
    tl.to(box.lid.position, { y: '+=1.3', duration: 0.7, ease: 'power2.out' }, 8.6)
    tl.to(box.lid.position, { x: 1.6, y: 0.12, z: 0.6, duration: 1.1, ease: 'power2.in' }, 9.3)
    tl.to(box.lid.rotation, { x: 0.2, y: 0.6, z: 0.1, duration: 1.4 }, 9.0)
    box.panels.forEach((p, i) => {
      tl.to(p.rotation, { x: Math.PI / 2 + 0.04, duration: 1.3, ease: 'bounce.out' }, 9.1 + i * 0.12)
    })
    // 4. Bùng sáng
    tl.call(() => {
      heartBurst.fire(K.clone().setY(1.3), '#FFD1DC', '#F3D9A8')
      audio.sfx.sparkle(10)
    }, [], 9.4)
    tl.to(box.glow.scale, { x: 7, y: 7, z: 7, duration: 0.8, ease: 'power2.out', yoyo: true, repeat: 1 }, 9.4)
    tl.to(box.emissive, { value: 0.12, duration: 2 }, 10.5)
    // bùng xong thì dịu lại, nếu không hộp và nền tuyết cháy trắng, mất hẳn hình
    tl.to(box.light, { intensity: 5, duration: 2.5, ease: 'sine.inOut' }, 10.5)
    tl.to(box.glow.material, { opacity: 0.22, duration: 2.5, ease: 'sine.inOut' }, 10.5)
    // 5–8. Trái tim pha lê bay lên, xoay, toả hạt, nhịp sáng
    tl.to(heartAnchor.position, { y: K.y + 3.05, duration: 4, ease: 'sine.inOut' }, 9.8)
    tl.to(heartAnchor.scale, { x: 1.25, y: 1.25, z: 1.25, duration: 4, ease: 'sine.inOut' }, 9.8)
    tl.to(heartMotes.opacity, { value: 1, duration: 3 }, 10.5)
    tl.to(heart.pulse, { value: 1, duration: 0.6, yoyo: true, repeat: 1, ease: 'sine.inOut' }, 13.2)
    tl.call(() => audio.sfx.heart(), [], 13.2)
    tl.add(ctx.move(shots.crystalHeart, 3.6, 'sine.inOut'), 11.5)
    tl.to([bear.anim, bunny.anim], { lookUp: 0.55, happy: 0.4, duration: 1 }, 12)
    tl.call(() => {
      bear.anim.lookAt = heartAnchor.position
      bunny.anim.lookAt = heartAnchor.position
    }, [], 12)
    // 9. Lời nhắn + chờ chạm vào trái tim
    tl.call(() => ctx.phase('await'), [], 15.2)
  },
  interact(ctx) {
    const { heart, heartBurst, heartAnchor } = ctx.world
    ctx.phase('cinematic')
    const tl = ctx.tl()
    tl.call(() => {
      audio.sfx.heart()
      audio.sfx.sparkle(8)
      heartBurst.fire(heartAnchor.position.clone(), '#FFE3EB', '#FFD9A8')
    })
    tl.to(heart.pulse, { value: 1.6, duration: 0.25, ease: 'power2.out' }, 0)
    tl.to(heart.pulse, { value: 0.85, duration: 1.4, ease: 'sine.inOut' }, 0.25)
    tl.to(heart.group.scale, { x: 1.12, y: 1.12, z: 1.12, duration: 0.25, yoyo: true, repeat: 1 }, 0)
    tl.add(ctx.rig.zoom(0.82, 1.6), 0.1)
    tl.call(() => ctx.phase('reading'), [], 1.4)
  },
}

/* ------------------------------ 07 · Forever Christmas ------------------------------ */
const FIREWORK_COLORS: [string, string][] = [
  // đủ bão hoà để sau khi cộng sáng (×1.6) vẫn còn màu trên nền đêm pastel
  ['#FF6F9C', '#FFC47A'],
  ['#9C7CFF', '#FFB8DA'],
  ['#6FB8FF', '#FF9EC2'],
  ['#FFB547', '#FF7FA6'],
]
const finale: Beat = {
  enter(ctx) {
    const { heartAnchor, heart, tree, garden: g, env, snow, waves, fireworks, bear, bunny } = ctx.world
    const tl = ctx.tl()
    tl.add(ctx.move(shots.finaleHeart, 1.6, 'sine.inOut'), 0)
    // 1. Trái tim bay lên trên ngọn cây; khu vườn nín thở
    tl.to(tree.lit, { value: 0, duration: 1.2, ease: 'sine.in' }, 0.6)
    tl.to(g.lights, { value: 0.15, duration: 1.5 }, 0.6)
    tl.to(env.night, {
      value: 1,
      duration: 6,
      ease: 'sine.inOut',
      onUpdate: () => env.setNight(env.night.value),
    }, 0.8)
    const top = V(0, tree.topY + 3.4, 0)
    const start = heartAnchor.position.clone()
    const curve = new THREE.QuadraticBezierCurve3(start, start.clone().lerp(top, 0.5).add(V(2, 4, 4)), top)
    const p = { t: 0 }
    tl.to(p, { t: 1, duration: 6, ease: 'sine.inOut', onUpdate: () => curve.getPoint(p.t, heartAnchor.position) }, 1.2)
    tl.to(heartAnchor.scale, { x: 1.5, y: 1.5, z: 1.5, duration: 6, ease: 'sine.inOut' }, 1.2)
    tl.add(ctx.move(shots.finaleSky, 6.2, 'sine.inOut', 3), 1.4)
    // 2. Sóng ánh sáng lan ra
    tl.call(() => {
      audio.sfx.heart()
      audio.sfx.sparkle(10)
    }, [], 7.2)
    tl.to(heart.pulse, { value: 1.6, duration: 0.4, yoyo: true, repeat: 1 }, 7.2)
    waves.forEach((w, i) => {
      tl.fromTo(w.progress, { value: 0.001 }, { value: 1, duration: 4, ease: 'power1.out' }, 7.3 + i * 0.7)
    })
    // 3. Đèn cây bật tuần tự · 4. Đèn vườn bật · 5. Tuyết rõ hơn
    tl.to(tree.lit, { value: 1.02, duration: 3.6, ease: 'none' }, 7.6)
    tl.to(tree.boost, { value: 1.5, duration: 3.6 }, 7.6)
    tl.to(g.lights, { value: 1.5, duration: 2.8, ease: 'sine.inOut' }, 9.4)
    tl.to(g.glowTree.glow, { value: 1.3, duration: 2.8 }, 9.4)
    tl.to(snow.intensity, { value: 1.5, duration: 3 }, 9.4)
    // 6. Pháo hoa phép thuật (bỏ qua khi người dùng muốn giảm chuyển động)
    if (!ctx.reduced) {
      let next = 0
      tl.call(() => {
        const loop = ctx.tl({ repeat: -1 })
        loop.call(() => {
          const fw = fireworks[next++ % fireworks.length]
          const [c1, c2] = FIREWORK_COLORS[Math.floor(Math.random() * FIREWORK_COLORS.length)]
          // Nổ ở vùng giữa màn hình, dưới khu chữ cuối: tính ngược từ toạ độ màn hình ra thế giới
          const cam = ctx.rig.camera
          const ndc = V((Math.random() - 0.5) * 1.3, -0.15 + Math.random() * 0.4, 0.5)
          const dir = ndc.unproject(cam).sub(cam.position).normalize()
          fw.fire(cam.position.clone().addScaledVector(dir, 48 + Math.random() * 16), c1, c2)
          audio.sfx.pop()
        })
        loop.call(() => void loop.timeScale(0.8 + Math.random() * 0.45)) // nhịp mỗi quả một khác
        loop.to({}, { duration: 1.4 })
      }, [], 10.2)
    }
    // 7–9. Camera cẩu lên cao và lùi ra, để lộ toàn bộ khu vườn (sương lùi xa theo)
    tl.add(ctx.move(shots.finaleAerial, 10, 'sine.inOut', 8), 10.6)
    tl.to(env.fog, { near: 70, far: 300, duration: 8, ease: 'sine.inOut' }, 10.6)
    tl.to([bear.anim, bunny.anim], { happy: 0.5, duration: 1 }, 11)
    tl.to(bear.anim, { wave: 1, duration: 0.5, yoyo: true, repeat: 1, repeatDelay: 1.5 }, 12)
    // 10–11. Hai bạn vẫn ở bên nhau giữa khu vườn · lời nhắn cuối
    tl.call(() => ctx.phase('end'), [], 15.5)
  },
}

export const beats: Record<BeatId, Beat> = { gift, garden, hearts, confession, letter, crystal, finale }
