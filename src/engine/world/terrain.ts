import * as THREE from 'three'
import type { QualitySettings } from '../quality'
import { blobShadowTexture, seeded, sharedTime } from '../shared'

const RADIUS = 190

const hills = (() => {
  const rand = seeded(5)
  return Array.from({ length: 13 }, (_, i) => {
    const a = (i / 13) * Math.PI * 2 + rand() * 0.3
    const r = 74 + rand() * 42
    return { x: Math.cos(a) * r, z: Math.sin(a) * r, w: 30 + rand() * 20, h: 8 + rand() * 9 }
  })
})()

/** Độ cao mặt tuyết. Vùng nhân vật đi lại (bán kính 24) phẳng hẳn; đồi nằm trong cùng một mặt nên cây mọc đúng trên sườn. */
export function groundHeight(x: number, z: number): number {
  const r = Math.hypot(x, z)
  if (r < 24) return 0
  const bumps = Math.sin(x * 0.18) * Math.cos(z * 0.21) * 0.35 + Math.sin(x * 0.07 + z * 0.05) * 0.6
  // vành ngoài nhô lên thành dãy đồi liền, che chỗ mặt đất kết thúc
  let y = bumps * THREE.MathUtils.smoothstep(r, 24, 46) + THREE.MathUtils.smoothstep(r, 105, 165) * 11
  for (const h of hills) {
    const d = Math.hypot(x - h.x, z - h.z) / h.w
    if (d < 1) y += h.h * (0.5 + 0.5 * Math.cos(d * Math.PI)) * THREE.MathUtils.smoothstep(r, 38, 66)
  }
  return y
}

export function groundNormal(x: number, z: number, out = new THREE.Vector3()) {
  const e = 0.4
  return out
    .set(groundHeight(x - e, z) - groundHeight(x + e, z), 2 * e, groundHeight(x, z - e) - groundHeight(x, z + e))
    .normalize()
}

/** Texture lặp liền mạch: RG = độ nghiêng của gợn tuyết, B = độ cao, A = hạt lấp lánh. Tạo một lần lúc tải. */
function snowTexture() {
  const n = 256
  const rand = seeded(91)
  const height = new Float32Array(n * n)
  for (const [cells, amp] of [[4, 0.52], [9, 0.27], [21, 0.14], [50, 0.07]]) {
    const lattice = Float32Array.from({ length: cells * cells }, rand)
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const fx = (x / n) * cells
        const fy = (y / n) * cells
        const ix = Math.floor(fx)
        const iy = Math.floor(fy)
        const u = THREE.MathUtils.smootherstep(fx - ix, 0, 1)
        const v = THREE.MathUtils.smootherstep(fy - iy, 0, 1)
        const at = (i: number, j: number) => lattice[(j % cells) * cells + (i % cells)]
        const top = at(ix, iy) * (1 - u) + at(ix + 1, iy) * u
        const bottom = at(ix, iy + 1) * (1 - u) + at(ix + 1, iy + 1) * u
        height[y * n + x] += (top * (1 - v) + bottom * v) * amp
      }
    }
  }
  const data = new Uint8Array(n * n * 4)
  const h = (x: number, y: number) => height[((y + n) % n) * n + ((x + n) % n)]
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const i = (y * n + x) * 4
      data[i] = THREE.MathUtils.clamp(128 + (h(x - 1, y) - h(x + 1, y)) * 1700, 0, 255)
      data[i + 1] = THREE.MathUtils.clamp(128 + (h(x, y - 1) - h(x, y + 1)) * 1700, 0, 255)
      data[i + 2] = h(x, y) * 255
      data[i + 3] = rand() > 0.985 ? 120 + rand() * 135 : 0
    }
  }
  const t = new THREE.DataTexture(data, n, n)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.magFilter = THREE.LinearFilter
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.anisotropy = 4
  t.needsUpdate = true
  return t
}

export function createTerrain(q: QualitySettings): THREE.Mesh {
  // lưới cực: dày ở giữa, thưa dần ra xa
  const geo = new THREE.RingGeometry(0, 1, 144, 60).rotateX(-Math.PI / 2)
  const p = geo.attributes.position
  const nrm = geo.attributes.normal
  const v = new THREE.Vector3()
  for (let i = 0; i < p.count; i++) {
    const x0 = p.getX(i)
    const z0 = p.getZ(i)
    const k = Math.hypot(x0, z0)
    const s = k > 0 ? (Math.pow(k, 1.35) * RADIUS) / k : 0
    const x = x0 * s
    const z = z0 * s
    p.setXYZ(i, x, groundHeight(x, z), z)
    groundNormal(x, z, v)
    nrm.setXYZ(i, v.x, v.y, v.z)
  }
  geo.computeBoundingSphere()

  const mat = new THREE.MeshStandardMaterial({ color: '#F3EAF3', roughness: 0.92 })
  const tex = { value: snowTexture() }
  mat.userData.snow = tex
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uSnowTex = tex
    shader.uniforms.uTime = sharedTime
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGround;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGround = position;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uSnowTex; uniform float uTime; varying vec3 vGround;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec4 drift = texture2D(uSnowTex, vGround.xz * 0.028);
        vec4 fine = texture2D(uSnowTex, vGround.zx * 0.17);
        // chỗ trũng ngả tím lạnh, gờ tuyết sáng ấm
        float hollow = drift.b * 0.65 + fine.b * 0.35;
        diffuseColor.rgb *= mix(vec3(0.84, 0.83, 0.96), vec3(1.0), smoothstep(0.32, 0.62, hollow));`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        // gợn tuyết mờ dần theo khoảng cách: nhìn từ trên cao phải là mặt tuyết mịn chứ không lổn nhổn
        float near = exp(-length(vViewPosition) * 0.028);
        vec2 slope = ((drift.rg - 0.5) * 0.8 + (fine.rg - 0.5) * 0.4) * near;
        normal = normalize(normal + (viewMatrix * vec4(slope.x, 0.0, slope.y, 0.0)).xyz);`,
      )
      .replace(
        '#include <opaque_fragment>',
        `// hạt tuyết lấp lánh: mỗi hạt loé theo góc nhìn; ở xa mipmap tự làm mờ đi nên không nhấp nháy
        float grain = texture2D(uSnowTex, vGround.xz * 0.55).a;
        float flash = sin(dot(vViewPosition, vec3(1.7, 2.3, 0.9)) * 2.0 + grain * 60.0 + uTime * 0.8);
        outgoingLight += vec3(1.0, 0.95, 0.98) * grain * smoothstep(0.35, 1.0, flash) * 0.8;
        #include <opaque_fragment>`,
      )
  }
  const mesh = new THREE.Mesh(geo, mat)
  mesh.receiveShadow = q.shadows
  return mesh
}

/** Bóng tiếp xúc mềm dưới gốc cây, nhà, đèn: một lần vẽ cho tất cả, có ở cả tier không có shadow map. */
export function createContactShadows(spots: { x: number; z: number; r: number }[]): THREE.InstancedMesh {
  const geo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2)
  const mesh = new THREE.InstancedMesh(
    geo,
    new THREE.MeshBasicMaterial({ map: blobShadowTexture(), transparent: true, depthWrite: false, opacity: 0.75, polygonOffset: true, polygonOffsetFactor: -4 }),
    spots.length,
  )
  const up = new THREE.Vector3(0, 1, 0)
  const n = new THREE.Vector3()
  const quat = new THREE.Quaternion()
  const pos = new THREE.Vector3()
  const scl = new THREE.Vector3()
  const m = new THREE.Matrix4()
  spots.forEach((s, i) => {
    quat.setFromUnitVectors(up, groundNormal(s.x, s.z, n))
    pos.set(s.x, groundHeight(s.x, s.z), s.z).addScaledVector(n, 0.03)
    mesh.setMatrixAt(i, m.compose(pos, quat, scl.set(s.r, 1, s.r)))
  })
  mesh.renderOrder = 1
  return mesh
}
