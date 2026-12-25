import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import type { QualitySettings } from '../quality'
import { auraSprite, blobShadow, glowSprite, palette, setShadows, sharedTime } from '../shared'

/* ================================================================
 * Hộp quà mở đầu: thân hồng, ruy băng vàng champagne, nơ lớn, nắp bật.
 * ================================================================ */
export interface GiftBox {
  group: THREE.Group
  /** Nhóm chứa thân + nắp (để rung). */
  shaker: THREE.Group
  lid: THREE.Group
  bow: THREE.Group
  innerGlow: THREE.Sprite
  light: THREE.PointLight
  pickTarget: THREE.Object3D
  reset(): void
}

function ribbonMaterial(color: THREE.ColorRepresentation, metal = 0.15) {
  // satin hơn là kim loại: kim loại phản chiếu trời tối thành nâu ô liu ở cảnh chạng vạng
  return new THREE.MeshPhysicalMaterial({
    color,
    metalness: metal,
    roughness: 0.4,
    clearcoat: 0.6,
    sheen: 1,
    sheenRoughness: 0.35,
    sheenColor: new THREE.Color('#fff4dc'),
  })
}

function createBow(mat: THREE.Material, size: number) {
  const bow = new THREE.Group()
  const loopGeo = new THREE.TorusGeometry(0.32 * size, 0.08 * size, 12, 32)
  for (const sx of [-1, 1]) {
    const loop = new THREE.Mesh(loopGeo, mat)
    loop.scale.set(1, 0.62, 0.55)
    loop.position.set(sx * 0.3 * size, 0.14 * size, 0)
    loop.rotation.set(0, 0, sx * 0.45)
    bow.add(loop)
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.14 * size, 0.04 * size, 0.55 * size), mat)
    tail.position.set(sx * 0.18 * size, 0.0, 0.3 * size)
    tail.rotation.set(0.15, sx * 0.5, 0)
    bow.add(tail)
  }
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.12 * size, 16, 12), mat)
  knot.scale.set(1, 0.75, 0.9)
  knot.position.y = 0.1 * size
  bow.add(knot)
  return bow
}

export function createGiftBox(q: QualitySettings): GiftBox {
  const group = new THREE.Group()
  const shaker = new THREE.Group()
  group.add(shaker)
  const size = 1.6
  const boxMat = new THREE.MeshPhysicalMaterial({
    color: '#EE9DB4',
    roughness: 0.42,
    sheen: 0.8,
    sheenColor: new THREE.Color('#FFE6EE'),
    clearcoat: 0.3,
  })
  const ribbon = ribbonMaterial(palette.gold)

  const body = new THREE.Mesh(new RoundedBoxGeometry(size, size * 0.82, size, 4, 0.08), boxMat)
  body.position.y = size * 0.41
  shaker.add(body)
  for (const rot of [0, Math.PI / 2]) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(size * 0.2, size * 0.83, size + 0.03), ribbon)
    band.position.y = size * 0.41
    band.rotation.y = rot
    shaker.add(band)
  }
  // ánh sáng bên trong hộp (lộ ra khi mở nắp)
  const innerGlow = glowSprite('#FFE6C4', 0.1, 0)
  innerGlow.position.y = size * 0.8
  shaker.add(innerGlow)
  const light = new THREE.PointLight('#FFD9B0', 0, 10, 1.5)
  light.position.y = size * 1.1
  shaker.add(light)

  // Nắp có bản lề ở cạnh sau
  const lid = new THREE.Group()
  lid.position.set(0, size * 0.82, -size / 2 - 0.04)
  const lidMesh = new THREE.Mesh(new RoundedBoxGeometry(size + 0.12, size * 0.22, size + 0.12, 4, 0.06), boxMat)
  lidMesh.position.set(0, size * 0.11, size / 2 + 0.04)
  lid.add(lidMesh)
  for (const rot of [0, Math.PI / 2]) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(size * 0.2, size * 0.23, size + 0.15), ribbon)
    band.position.copy(lidMesh.position)
    band.rotation.y = rot
    lid.add(band)
  }
  const bow = createBow(ribbon, size * 0.9)
  bow.position.set(0, size * 0.22, size / 2 + 0.04)
  lid.add(bow)
  shaker.add(lid)

  setShadows(group, q, true, true)
  group.add(blobShadow(size * 2.2))

  const lidHome = lid.position.clone()
  return {
    group,
    shaker,
    lid,
    bow,
    innerGlow,
    light,
    pickTarget: shaker,
    reset() {
      shaker.rotation.set(0, 0, 0)
      shaker.position.set(0, 0, 0)
      lid.position.copy(lidHome)
      lid.rotation.set(0, 0, 0)
      bow.scale.setScalar(1)
      bow.rotation.set(0, 0, 0)
      bow.position.set(0, size * 0.22, size / 2 + 0.04)
      innerGlow.scale.setScalar(0.1)
      innerGlow.material.opacity = 0
      light.intensity = 0
    },
  }
}

/* ================================================================
 * Vòm quả cầu tuyết bao quanh hộp quà mở đầu (thesis: "quả cầu tuyết anh tự tay làm").
 * Kính giả bằng fresnel + một vệt phản chiếu cửa sổ; không khúc xạ nên rẻ và không bị đen.
 * ================================================================ */
export interface SnowGlobe {
  group: THREE.Group
  /** 0 → 1: kính hiện rõ. Tween về 0 khi mở quà. */
  opacity: { value: number }
  reset(): void
}

export function createSnowGlobe(radius: number, centerY: number): SnowGlobe {
  const group = new THREE.Group()
  const opacity = { value: 1 }
  const glass = new THREE.Mesh(
    // cắt đáy cầu tại mặt bệ (y = 0)
    new THREE.SphereGeometry(radius, 64, 40, 0, Math.PI * 2, 0, Math.PI - Math.acos(centerY / radius)),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uOpacity: opacity },
      vertexShader: /* glsl */ `
        varying vec3 vN; varying vec3 vV; varying vec3 vVN;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vN = normalize(mat3(modelMatrix) * normal);
          vV = normalize(cameraPosition - wp.xyz);
          vVN = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uOpacity;
        varying vec3 vN; varying vec3 vV; varying vec3 vVN;
        void main() {
          float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 3.2);
          // viền ánh cầu vồng nhẹ: lavender → hồng → champagne theo góc
          vec3 rim = mix(vec3(0.80, 0.74, 1.0), vec3(1.0, 0.78, 0.86), smoothstep(0.2, 0.7, f));
          rim = mix(rim, vec3(1.0, 0.92, 0.78), smoothstep(0.75, 1.0, f));
          // phản chiếu "ô cửa sổ" ở góc trên trái (theo hướng nhìn, nên luôn thấy)
          vec3 n = normalize(vVN);
          float win = smoothstep(0.9, 0.93, n.y * 0.55 - n.x * 0.62 + n.z * 0.42) * 0.4;
          float streak = smoothstep(0.025, 0.0, abs(n.x * 0.7 + n.y * 0.7 - 0.66)) * smoothstep(0.0, 0.4, n.z) * 0.3;
          float a = (0.012 + f * 0.7 + win + streak) * uOpacity;
          gl_FragColor = vec4(rim + vec3(win + streak), a);
        }`,
    }),
  )
  glass.position.y = centerY
  glass.renderOrder = 5
  group.add(glass)
  return {
    group,
    opacity,
    reset() {
      opacity.value = 1
      group.scale.setScalar(1)
      group.position.y = 0
    },
  }
}

/* ================================================================
 * Hộp quà pha lê: champagne + ruy băng lavender, 4 vách mở ra như cánh hoa.
 * ================================================================ */
export interface PetalBox {
  group: THREE.Group
  panels: THREE.Group[]
  lid: THREE.Group
  glow: THREE.Sprite
  light: THREE.PointLight
  emissive: { value: number }
  reset(): void
}

export function createPetalBox(q: QualitySettings): PetalBox {
  const group = new THREE.Group()
  const s = 1.5
  const h = 1.25
  const panelMat = new THREE.MeshPhysicalMaterial({
    color: '#F3E3C4',
    roughness: 0.3,
    metalness: 0.15,
    clearcoat: 1,
    clearcoatRoughness: 0.15,
    emissive: new THREE.Color('#FFD7A8'),
    emissiveIntensity: 0,
    iridescence: 0.25,
  })
  const satin = new THREE.MeshPhysicalMaterial({
    color: '#B9A3E3',
    roughness: 0.38,
    sheen: 1,
    sheenColor: new THREE.Color('#F1E9FF'),
    clearcoat: 0.4,
  })
  const base = new THREE.Mesh(new RoundedBoxGeometry(s, 0.12, s, 3, 0.04), panelMat)
  base.position.y = 0.06
  group.add(base)

  const panels: THREE.Group[] = []
  for (let i = 0; i < 4; i++) {
    const hinge = new THREE.Group()
    const a = (i * Math.PI) / 2
    hinge.rotation.y = a
    const pivot = new THREE.Group()
    pivot.position.set(0, 0.1, s / 2)
    hinge.add(pivot)
    const panel = new THREE.Mesh(new RoundedBoxGeometry(s, h, 0.08, 3, 0.03), panelMat)
    panel.position.set(0, h / 2, 0)
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.24, h + 0.01, 0.1), satin)
    stripe.position.copy(panel.position)
    pivot.add(panel, stripe)
    group.add(hinge)
    panels.push(pivot)
  }
  const lid = new THREE.Group()
  const lidMesh = new THREE.Mesh(new RoundedBoxGeometry(s + 0.14, 0.2, s + 0.14, 3, 0.05), panelMat)
  lid.add(lidMesh)
  for (const rot of [0, Math.PI / 2]) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.21, s + 0.16), satin)
    band.rotation.y = rot
    lid.add(band)
  }
  const bow = createBow(satin, 1.25)
  bow.position.y = 0.1
  lid.add(bow)
  lid.position.y = h + 0.2
  group.add(lid)

  const glow = glowSprite('#FFD6E2', 0.1, 0)
  glow.position.y = h * 0.6
  group.add(glow)
  const light = new THREE.PointLight('#FFC2D6', 0, 12, 1.4)
  light.position.y = h + 0.5
  group.add(light)

  setShadows(group, q, true, true)
  group.add(blobShadow(s * 2.4))
  const emissive = { value: 0 }
  return {
    group,
    panels,
    lid,
    glow,
    light,
    emissive,
    reset() {
      for (const p of panels) p.rotation.set(0, 0, 0)
      lid.position.set(0, h + 0.2, 0)
      lid.rotation.set(0, 0, 0)
      glow.scale.setScalar(0.1)
      glow.material.opacity = 0
      light.intensity = 0
      emissive.value = 0
      panelMat.emissiveIntensity = 0
    },
  }
}

export function syncPetalEmissive(box: PetalBox) {
  const m = (box.panels[0].children[0] as THREE.Mesh).material as THREE.MeshPhysicalMaterial
  m.emissiveIntensity = box.emissive.value
}

/* ================================================================
 * Phong thư: giấy cream, viền vàng, sáp hồng, nắp gập.
 * ================================================================ */
export interface Envelope {
  group: THREE.Group
  flap: THREE.Group
  seal: THREE.Group
  sealHalves: THREE.Mesh[]
  paper: THREE.Mesh
  glow: THREE.Sprite
  reset(): void
}

export function createEnvelope(): Envelope {
  const group = new THREE.Group()
  const w = 1.7
  const h = 1.1
  const paperMat = new THREE.MeshStandardMaterial({ color: '#F6EBDD', roughness: 0.85, side: THREE.DoubleSide })
  const innerMat = new THREE.MeshStandardMaterial({ color: '#F3D7DD', roughness: 0.9, side: THREE.DoubleSide })
  // vạt hơi đậm hơn thân để hình chữ V của phong thư đọc được
  const flapMat = new THREE.MeshStandardMaterial({ color: '#EFDCC6', roughness: 0.85, side: THREE.DoubleSide })
  const goldMat = new THREE.MeshStandardMaterial({ color: palette.gold, metalness: 0.85, roughness: 0.3 })
  const waxMat = new THREE.MeshPhysicalMaterial({ color: '#C9566F', roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.2 })

  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.04), paperMat)
  group.add(body)
  const lining = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.08, h - 0.08), innerMat)
  lining.position.z = 0.021
  group.add(lining)
  // Thư bên trong
  const paper = new THREE.Mesh(
    new THREE.PlaneGeometry(w - 0.2, h - 0.15),
    new THREE.MeshStandardMaterial({ color: '#FFFBF4', roughness: 0.9, side: THREE.DoubleSide }),
  )
  paper.position.z = 0.025
  group.add(paper)

  // Hai vạt bên + vạt dưới (tam giác) che thư
  const sideShape = (flip: number) => {
    const sh = new THREE.Shape()
    sh.moveTo((flip * w) / 2, h / 2)
    sh.lineTo(0, -0.02)
    sh.lineTo((flip * w) / 2, -h / 2)
    sh.closePath()
    return sh
  }
  for (const f of [-1, 1]) {
    const m = new THREE.Mesh(new THREE.ShapeGeometry(sideShape(f)), flapMat)
    m.position.z = 0.03
    group.add(m)
  }
  const bottom = new THREE.Shape()
  bottom.moveTo(-w / 2, -h / 2)
  bottom.lineTo(0, 0.08)
  bottom.lineTo(w / 2, -h / 2)
  bottom.closePath()
  const bottomMesh = new THREE.Mesh(new THREE.ShapeGeometry(bottom), paperMat)
  bottomMesh.position.z = 0.034
  group.add(bottomMesh)

  // Viền vàng
  const inset = 0.06
  const bar = 0.022
  for (const [bw, bh, x, y] of [
    [w - inset * 2, bar, 0, h / 2 - inset],
    [w - inset * 2, bar, 0, -h / 2 + inset],
    [bar, h - inset * 2, w / 2 - inset, 0],
    [bar, h - inset * 2, -w / 2 + inset, 0],
  ]) {
    const edge = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, 0.006), goldMat)
    edge.position.set(x, y, 0.04)
    group.add(edge)
  }

  // Vạt trên có bản lề ở mép trên
  const flap = new THREE.Group()
  flap.position.set(0, h / 2, 0.04)
  const flapShape = new THREE.Shape()
  flapShape.moveTo(-w / 2, 0)
  flapShape.lineTo(w / 2, 0)
  flapShape.lineTo(0, -h * 0.62)
  flapShape.closePath()
  const flapMesh = new THREE.Mesh(new THREE.ShapeGeometry(flapShape), flapMat)
  flap.add(flapMesh)
  group.add(flap)

  // Sáp niêm phong (nguyên + 2 mảnh vỡ)
  const seal = new THREE.Group()
  const sealDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.17, 0.05, 28), waxMat)
  sealDisc.rotation.x = Math.PI / 2
  const emboss = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.012, 6, 24), waxMat)
  emboss.position.z = 0.03
  seal.add(sealDisc, emboss)
  seal.position.set(0, h / 2 - h * 0.6, 0.07)
  group.add(seal)
  const sealHalves: THREE.Mesh[] = []
  for (const side of [0, 1]) {
    const half = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.17, 0.05, 16, 1, false, side * Math.PI, Math.PI), waxMat)
    half.rotation.x = Math.PI / 2
    half.visible = false
    group.add(half)
    sealHalves.push(half)
  }

  const glow = glowSprite('#FFE7C8', 3.2, 0.5)
  glow.position.z = -0.2
  group.add(glow)

  return {
    group,
    flap,
    seal,
    sealHalves,
    paper,
    glow,
    reset() {
      flap.rotation.set(0, 0, 0)
      seal.visible = true
      seal.scale.setScalar(1)
      for (const half of sealHalves) {
        half.visible = false
        half.position.copy(seal.position)
        half.rotation.set(Math.PI / 2, 0, 0)
      }
      paper.position.set(0, 0, 0.025)
      glow.material.opacity = 0.5
    },
  }
}

/* ================================================================
 * Trái tim pha lê: hình tim phồng, vật liệu khúc xạ, lõi phát sáng.
 * ================================================================ */
export interface CrystalHeart {
  group: THREE.Group
  /** 0..1 độ sáng của lõi. */
  pulse: { value: number }
  /** `hover` 0..1: người xem đang trỏ vào tim. */
  update(t: number, hover: number): void
  reset(): void
}

function puffyHeartGeometry() {
  const x = 0
  const y = 0
  const s = new THREE.Shape()
  s.moveTo(x + 5, y + 5)
  s.bezierCurveTo(x + 5, y + 5, x + 4, y, x, y)
  s.bezierCurveTo(x - 6, y, x - 6, y + 7, x - 6, y + 7)
  s.bezierCurveTo(x - 6, y + 11, x - 3, y + 15.4, x + 5, y + 19)
  s.bezierCurveTo(x + 12, y + 15.4, x + 16, y + 11, x + 16, y + 7)
  s.bezierCurveTo(x + 16, y + 7, x + 16, y, x + 10, y)
  s.bezierCurveTo(x + 7, y, x + 5, y + 5, x + 5, y + 5)
  let g: THREE.BufferGeometry = new THREE.ExtrudeGeometry(s, {
    depth: 3,
    bevelEnabled: true,
    bevelThickness: 3.2,
    bevelSize: 2.6,
    bevelSegments: 14,
    curveSegments: 48,
  })
  g.deleteAttribute('normal')
  g.deleteAttribute('uv')
  g = mergeVertices(g, 1e-3)
  g.computeVertexNormals()
  g.center()
  g.rotateZ(Math.PI)
  g.scale(0.05, 0.05, 0.05)
  return g
}

export function createCrystalHeart(): CrystalHeart {
  const group = new THREE.Group()
  const geo = puffyHeartGeometry()
  const pulse = { value: 0.5 }
  const power = { value: 0.5 }
  // Pha lê tự dựng cho mọi tier (transmission thật của three phải vẽ cả cảnh thêm một lượt và cho vệt đen
  // khi mẫu khúc xạ rơi ra ngoài màn hình): tra bản đồ môi trường theo tia khúc xạ, tách nhẹ ba màu như lăng kính.
  const mat = new THREE.MeshPhysicalMaterial({
    color: '#F29DB8',
    roughness: 0.05,
    clearcoat: 1,
    clearcoatRoughness: 0.03,
    iridescence: 0.6,
    iridescenceIOR: 1.3,
    envMapIntensity: 1.6,
  })
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uPower = power
    shader.uniforms.uTime = sharedTime
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vHeart;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHeart = position;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uPower, uTime; varying vec3 vHeart;')
      .replace(
        '#include <opaque_fragment>',
        `vec3 N = normalize(normal), V = normalize(vViewPosition);
        float facing = clamp(dot(N, V), 0.0, 1.0);
        // thân tim: hồng phấn ở trên, hồng đậm dần xuống mũi nhọn, sâu hơn ở giữa
        vec3 body = mix(vec3(0.95, 0.16, 0.36), vec3(1.0, 0.48, 0.64), smoothstep(-0.55, 0.5, vHeart.y));
        body = mix(vec3(1.0, 0.74, 0.84), body, smoothstep(0.0, 0.7, facing));
        // lõi sáng nằm trong lòng tim, loang mềm theo nhịp đập
        float core = exp(-dot(vHeart.xy - vec2(0.0, 0.05), vHeart.xy - vec2(0.0, 0.05)) * mix(9.0, 4.5, clamp(uPower, 0.0, 1.0)));
        vec3 crystal = body * (0.72 + 0.2 * uPower) + vec3(1.0, 0.62, 0.62) * core * (0.12 + 0.42 * uPower);
        #ifdef ENVMAP_TYPE_PMREM
          vec3 dir = envMapRotation * transformDirectionByInverseViewMatrix(refract(-V, N, 0.74), viewMatrix);
          vec3 side = vec3(0.035, 0.02, -0.03);
          float mip = roughnessToMip(0.1);
          vec3 lens = vec3(textureLod(envMap, dir + side, mip).r, textureLod(envMap, dir, mip).g, textureLod(envMap, dir - side, mip).b);
          crystal += min(lens, vec3(3.0)) * vec3(1.0, 0.72, 0.82) * 0.24 * facing;
        #endif
        // bụi sáng li ti bên trong
        vec3 cell = floor(vHeart * 26.0);
        float seed = fract(sin(dot(cell, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
        float dust = smoothstep(0.34, 0.0, length(fract(vHeart * 26.0) - 0.5)) * step(0.965, seed);
        crystal += dust * (0.5 + 0.5 * sin(uTime * 2.0 + seed * 400.0)) * vec3(1.0, 0.92, 0.88) * 1.1;
        float rim = pow(1.0 - facing, 2.4);
        outgoingLight = crystal + (totalSpecular + clearcoatSpecularDirect + clearcoatSpecularIndirect) * 0.65 + vec3(1.0, 0.72, 0.82) * rim * 0.35;
        #include <opaque_fragment>`,
      )
  }
  const heart = new THREE.Mesh(geo, mat)
  group.add(heart)

  const glow = auraSprite('#FF9DBD', 3.4, 0.55, 0.9)
  group.add(glow)
  const light = new THREE.PointLight('#FFB3C8', 10, 9, 1.4)
  group.add(light)

  return {
    group,
    pulse,
    update(t, hover) {
      const beat = Math.pow(Math.max(0, Math.sin(t * 2.2)), 8) * 0.25
      const p = (power.value = pulse.value + beat + hover * 0.25)
      heart.scale.setScalar(1 + beat * 0.12 + hover * 0.04)
      glow.material.opacity = 0.2 + p * 0.45
      glow.scale.setScalar(2.8 + p * 2.2)
      light.intensity = 4 + p * 22
    },
    reset() {
      pulse.value = 0.5
      group.scale.setScalar(1)
      group.rotation.set(0, 0, 0)
    },
  }
}
