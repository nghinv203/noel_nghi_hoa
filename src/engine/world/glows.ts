import * as THREE from 'three'
import { seeded, sharedTime } from '../shared'

export interface GlowPoint {
  pos: THREE.Vector3
  size: number
  color: THREE.ColorRepresentation
  opacity?: number
  /** 0..1: thứ tự được thắp khi `lit` tăng dần (đèn dây trên cây). */
  order?: number
}

export interface Glows {
  mesh: THREE.Mesh
  /** Độ sáng chung. */
  level: { value: number }
  lit: { value: number }
}

export interface GlowOptions {
  /** Nhịp nháy (rad/giây) và biên độ 0..1. */
  twinkle?: number
  depth?: number
  /** Trôi lên xuống nhẹ (đơn vị world). */
  drift?: number
  level?: { value: number }
  lit?: { value: number }
}

/** Mặt phẳng luôn quay về camera, mỗi bản một thuộc tính riêng: nền chung cho quầng sáng và khói. */
function billboards(count: number, attributes: Record<string, [Float32Array, number]>) {
  const quad = new THREE.PlaneGeometry(1, 1)
  const geo = new THREE.InstancedBufferGeometry()
  geo.index = quad.index
  geo.setAttribute('position', quad.attributes.position)
  geo.setAttribute('uv', quad.attributes.uv)
  for (const [name, [data, size]] of Object.entries(attributes)) geo.setAttribute(name, new THREE.InstancedBufferAttribute(data, size))
  geo.instanceCount = count
  return geo
}

/** Nhiều quầng sáng mềm trong một lần vẽ (thay cho mỗi quầng một Sprite). Hoà kiểu "screen": không bao giờ cháy trắng. */
export function createGlows(points: GlowPoint[], o: GlowOptions = {}): Glows {
  const rand = seeded(points.length + 3)
  const spot = new Float32Array(points.length * 4)
  const tint = new Float32Array(points.length * 4)
  const extra = new Float32Array(points.length * 2)
  const c = new THREE.Color()
  points.forEach((p, i) => {
    c.set(p.color)
    spot.set([p.pos.x, p.pos.y, p.pos.z, p.size], i * 4)
    tint.set([c.r, c.g, c.b, p.opacity ?? 1], i * 4)
    extra.set([rand(), p.order ?? 0], i * 2)
  })
  const level = o.level ?? { value: 1 }
  const lit = o.lit ?? { value: 2 }
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneMinusDstColorFactor,
    blendDst: THREE.OneFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
    uniforms: {
      uTime: sharedTime,
      uLevel: level,
      uLit: lit,
      uTwinkle: { value: o.twinkle ?? 0 },
      uDepth: { value: o.depth ?? 0.4 },
      uDrift: { value: o.drift ?? 0 },
    },
    vertexShader: /* glsl */ `
      attribute vec4 aSpot, aTint; attribute vec2 aExtra;
      uniform float uTime, uLevel, uLit, uTwinkle, uDepth, uDrift;
      varying vec2 vP; varying vec4 vTint;
      void main() {
        vP = position.xy * 2.0;
        float ph = aExtra.x * 6.283;
        float tw = 1.0 - uDepth * (0.5 + 0.5 * sin(uTime * uTwinkle * (0.7 + aExtra.x * 0.6) + ph));
        vTint = vec4(aTint.rgb, aTint.a * uLevel * tw * smoothstep(aExtra.y - 0.03, aExtra.y, uLit));
        vec3 at = aSpot.xyz + vec3(0.0, sin(uTime * 0.25 + ph) * uDrift, 0.0);
        vec4 mv = modelViewMatrix * vec4(at, 1.0);
        mv.xy += position.xy * aSpot.w;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vP; varying vec4 vTint;
      void main() {
        float r = dot(vP, vP);
        float a = exp(-r * 5.2) * max(0.0, 1.0 - r) * vTint.a;
        if (a < 0.003) discard;
        gl_FragColor = vec4(vTint.rgb, 1.0);
        #include <colorspace_fragment>
        gl_FragColor.rgb *= min(a, 1.0);
      }`,
  })
  const mesh = new THREE.Mesh(billboards(points.length, { aSpot: [spot, 4], aTint: [tint, 4], aExtra: [extra, 2] }), mat)
  mesh.frustumCulled = false
  mesh.renderOrder = 4
  return { mesh, level, lit }
}

/** Khói bếp lững lờ bay lên từ các ống khói. */
export function createSmoke(sources: THREE.Vector3[], puffs = 7): THREE.Mesh {
  const rand = seeded(63)
  const n = sources.length * puffs
  const from = new Float32Array(n * 4)
  sources.forEach((s, i) => {
    for (let k = 0; k < puffs; k++) from.set([s.x, s.y, s.z, k / puffs + rand() * 0.05 + i * 0.37], (i * puffs + k) * 4)
  })
  const mesh = new THREE.Mesh(
    billboards(n, { aFrom: [from, 4] }),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      fog: true,
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uTime: sharedTime },
      vertexShader: /* glsl */ `
        #include <fog_pars_vertex>
        attribute vec4 aFrom; uniform float uTime;
        varying vec2 vP; varying float vA;
        void main() {
          vP = position.xy * 2.0;
          float k = fract(uTime * 0.075 + aFrom.w);
          vec3 at = aFrom.xyz + vec3(k * k * 1.7 + sin(k * 7.0 + aFrom.w * 9.0) * 0.16, k * 3.4, k * 0.5);
          vA = smoothstep(0.0, 0.15, k) * (1.0 - k) * (1.0 - k) * 0.55;
          vec4 mvPosition = modelViewMatrix * vec4(at, 1.0);
          mvPosition.xy += position.xy * (0.35 + k * 1.7);
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */ `
        #include <common>
        #include <fog_pars_fragment>
        varying vec2 vP; varying float vA;
        void main() {
          float r = dot(vP, vP);
          float a = exp(-r * 3.0) * max(0.0, 1.0 - r) * vA;
          if (a < 0.004) discard;
          gl_FragColor = vec4(0.93, 0.88, 0.95, a);
          #include <fog_fragment>
        }`,
    }),
  )
  mesh.frustumCulled = false
  mesh.renderOrder = 3
  return mesh
}
