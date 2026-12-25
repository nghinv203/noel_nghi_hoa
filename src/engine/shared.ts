import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { QualitySettings } from './quality'

/** Uniform thời gian dùng chung cho mọi shader (cập nhật 1 lần mỗi frame). */
export const sharedTime = { value: 0 }

/** Uniform tỉ lệ điểm ảnh dùng chung: mọi hệ hạt giữ đúng cỡ khi DPR bị hạ giữa chừng. */
export const sharedPixelRatio = { value: 1 }

export const palette = {
  snow: new THREE.Color('#FBF8F4'),
  cream: new THREE.Color('#F6EBDD'),
  pink: new THREE.Color('#F7C9D4'),
  rose: new THREE.Color('#E58AA0'),
  roseDeep: new THREE.Color('#B4475F'),
  lavender: new THREE.Color('#C9B8E8'),
  babyBlue: new THREE.Color('#BFD9F2'),
  champagne: new THREE.Color('#E9D3A6'),
  gold: new THREE.Color('#E2C27D'),
  pine: new THREE.Color('#2F5D50'),
  amber: new THREE.Color('#F4B860'),
  wood: new THREE.Color('#B98563'),
  plum: new THREE.Color('#3B2A3A'),
}

/** Shader sprite của three không tự nhân alpha vào màu, mà kiểu hoà "screen" cần điều đó. */
function premultiply(shader: { fragmentShader: string }) {
  shader.fragmentShader = shader.fragmentShader.replace('#include <fog_fragment>', '#include <fog_fragment>\n  gl_FragColor.rgb *= gl_FragColor.a;')
}

let glowTex: THREE.CanvasTexture | null = null
/** Texture vầng sáng tròn mềm dùng cho sprite. */
export function glowTexture(): THREE.CanvasTexture {
  if (glowTex) return glowTex
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(128, 128, 0, 128, 128, 128)
  // nhiều chặng theo đường cong mượt: vài chặng thẳng để lại vòng tròn thấy được trong quầng sáng
  for (let i = 0; i <= 20; i++) {
    const r = i / 20
    grad.addColorStop(r, `rgba(255,255,255,${(Math.exp(-r * r * 5.2) * (1 - r * r)).toFixed(4)})`)
  }
  g.fillStyle = grad
  g.fillRect(0, 0, 256, 256)
  glowTex = new THREE.CanvasTexture(c)
  glowTex.colorSpace = THREE.SRGBColorSpace
  return glowTex
}

let blobTex: THREE.CanvasTexture | null = null
/** Bóng mờ dưới chân nhân vật/vật thể. */
export function blobShadowTexture(): THREE.CanvasTexture {
  if (blobTex) return blobTex
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  grad.addColorStop(0, 'rgba(70,50,80,0.45)')
  grad.addColorStop(1, 'rgba(70,50,80,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 64, 64)
  blobTex = new THREE.CanvasTexture(c)
  return blobTex
}

/**
 * Quầng sáng cộng sáng. `behind` > 0: mỗi frame đẩy sprite lùi ra sau vật thể theo hướng nhìn,
 * để phần vật thể nằm sau tâm (vd. cánh sao khi xoay) không bị cộng trắng thành "khuyết".
 */
export function glowSprite(color: THREE.ColorRepresentation, scale: number, opacity = 1, behind = 0): THREE.Sprite {
  const m = new THREE.SpriteMaterial({
    map: glowTexture(),
    color,
    transparent: true,
    opacity,
    depthWrite: false,
    // kiểu "screen": sáng dần tới trắng chứ không vượt ngưỡng, nên nền tuyết sáng không cháy thành đĩa trắng viền cứng
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneMinusDstColorFactor,
    blendDst: THREE.OneFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
    toneMapped: false,
  })
  m.onBeforeCompile = premultiply
  const s = new THREE.Sprite(m)
  s.scale.setScalar(scale)
  if (behind > 0) {
    const p = new THREE.Vector3()
    const eye = new THREE.Vector3()
    s.onBeforeRender = (_r, _s, camera) => {
      p.setFromMatrixPosition(s.matrixWorld)
      eye.setFromMatrixPosition(camera.matrixWorld)
      p.addScaledVector(eye.sub(p).normalize(), -behind)
      s.matrixWorld.setPosition(p) // matrixWorld được tính lại ở frame sau
    }
  }
  return s
}

/** Hào quang màu cho vật đứng trước trời/tuyết sáng: nền đã gần trắng nên cộng sáng không thấy gì, phải nhuộm màu. */
export function auraSprite(...args: Parameters<typeof glowSprite>): THREE.Sprite {
  const s = glowSprite(...args)
  s.material.blending = THREE.NormalBlending
  s.material.onBeforeCompile = () => {}
  return s
}

export function blobShadow(size: number): THREE.Mesh {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(size, size),
    new THREE.MeshBasicMaterial({ map: blobShadowTexture(), transparent: true, depthWrite: false }),
  )
  m.rotation.x = -Math.PI / 2
  m.position.y = 0.02
  m.renderOrder = 1
  return m
}

/** Đánh dấu cast/receive shadow cho cả nhóm, tôn trọng tier. */
export function setShadows(obj: THREE.Object3D, q: QualitySettings, cast = true, receive = false) {
  if (!q.shadows) return
  obj.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      o.castShadow = cast
      o.receiveShadow = receive
    }
  })
}

/** Giá trị ngẫu nhiên có seed để thế giới giống nhau mỗi lần tải. */
export function seeded(seed = 1) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Chèn chuyển động lắc nhẹ theo gió vào vertex shader của một vật liệu có sẵn. */
export function applySway(shader: { uniforms: Record<string, THREE.IUniform>; vertexShader: string }, amount: number, speed: number) {
  shader.uniforms.uTime = sharedTime
  shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace(
    '#include <begin_vertex>',
    `#include <begin_vertex>
    #ifdef USE_INSTANCING
      vec2 swayBase = vec2(instanceMatrix[3].x, instanceMatrix[3].z);
    #else
      vec2 swayBase = vec2(modelMatrix[3].x, modelMatrix[3].z);
    #endif
    float swayH = max(position.y, 0.0);
    transformed.x += sin(uTime * ${speed.toFixed(2)} + swayBase.x * 0.37 + swayBase.y * 0.21) * ${amount.toFixed(3)} * swayH;
    transformed.z += cos(uTime * ${(speed * 0.8).toFixed(2)} + swayBase.y * 0.31) * ${(amount * 0.6).toFixed(3)} * swayH;`,
  )
}

export interface Part {
  geo: THREE.BufferGeometry
  color: THREE.ColorRepresentation
  pos?: [number, number, number]
  rot?: [number, number, number]
  scale?: [number, number, number]
}

/** Gộp nhiều khối khác màu thành một hình duy nhất (màu nằm ở đỉnh): cả cụm chỉ tốn một lần vẽ. */
export function mergeParts(parts: Part[]): THREE.BufferGeometry {
  const color = new THREE.Color()
  const m = new THREE.Matrix4()
  const indexed = parts.every((p) => p.geo.index)
  const geos = parts.map(({ geo, color: tint, pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1] }) => {
    const g = !indexed && geo.index ? geo.toNonIndexed() : geo.clone()
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(name)) g.deleteAttribute(name)
    if (!g.attributes.color) {
      color.set(tint)
      const c = new Float32Array(g.attributes.position.count * 3)
      for (let i = 0; i < c.length; i += 3) c.set([color.r, color.g, color.b], i)
      g.setAttribute('color', new THREE.BufferAttribute(c, 3))
    }
    m.compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(...scale))
    return g.applyMatrix4(m)
  })
  const merged = mergeGeometries(geos)
  if (!merged) throw new Error('mergeParts: các khối không cùng bộ thuộc tính')
  return merged
}

/** Giải phóng toàn bộ GPU resource trong một cây object. */
export function disposeTree(root: THREE.Object3D) {
  const mats = new Set<THREE.Material>()
  root.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (mesh.geometry) mesh.geometry.dispose()
    const m = mesh.material
    if (Array.isArray(m)) m.forEach((x) => mats.add(x))
    else if (m) mats.add(m)
  })
  for (const m of mats) {
    for (const v of Object.values(m)) if (v instanceof THREE.Texture) v.dispose()
    m.dispose()
  }
}
