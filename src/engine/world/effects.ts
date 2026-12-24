import * as THREE from 'three'
import { seeded, sharedTime } from '../shared'

/* ---------------------------------------------------------------
 * Burst: một chùm hạt nổ tung (pháo hoa, ánh sáng mở quà).
 * Toàn bộ quỹ đạo tính trong shader từ thời điểm phát.
 * ------------------------------------------------------------- */
export interface Burst {
  points: THREE.Points
  fire(origin: THREE.Vector3, color: THREE.ColorRepresentation, color2?: THREE.ColorRepresentation): void
  reset(): void
}

export interface BurstOptions {
  count: number
  speed: number
  gravity: number
  life: number
  size: number
  seed?: number
  /** Cộng sáng (mặc định) hợp nền sáng/khói; tắt để giữ màu bão hoà trên nền trung tính. */
  additive?: boolean
}

export function createBurst(opts: BurstOptions, pixelRatio: number): Burst {
  const rand = seeded(opts.seed ?? 3)
  const dirs = new Float32Array(opts.count * 4)
  for (let i = 0; i < opts.count; i++) {
    // phân bố đều trên mặt cầu, độ dài ngẫu nhiên nhẹ
    const u = rand() * 2 - 1
    const th = rand() * Math.PI * 2
    const r = Math.sqrt(1 - u * u)
    dirs.set([Math.cos(th) * r, u, Math.sin(th) * r, 0.6 + rand() * 0.4], i * 4)
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('aDir', new THREE.BufferAttribute(dirs, 4))
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(opts.count * 3), 3))
  const uniforms = {
    uTime: sharedTime,
    uStart: { value: -1000 },
    uOrigin: { value: new THREE.Vector3() },
    uColor: { value: new THREE.Color('#ffffff') },
    uColor2: { value: new THREE.Color('#ffffff') },
    uSpeed: { value: opts.speed },
    uGravity: { value: opts.gravity },
    uLife: { value: opts.life },
    uSize: { value: opts.size },
    uPR: { value: pixelRatio },
  }
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: opts.additive === false ? THREE.NormalBlending : THREE.AdditiveBlending,
    // hạt không cộng sáng cần lõi sắc, nếu không sẽ loang như bokeh tuyết
    defines: opts.additive === false ? { CRISP: '' } : {},
    uniforms,
    vertexShader: /* glsl */ `
      attribute vec4 aDir;
      uniform float uTime, uStart, uSpeed, uGravity, uLife, uSize, uPR;
      uniform vec3 uOrigin;
      varying float vA; varying float vMix;
      void main() {
        float t = uTime - uStart;
        float k = clamp(t / uLife, 0.0, 1.0);
        // giảm tốc như có lực cản không khí
        float travel = (1.0 - exp(-t * 2.2)) / 2.2;
        vec3 p = uOrigin + aDir.xyz * aDir.w * uSpeed * travel;
        p.y -= uGravity * t * t * 0.5;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float alive = step(0.0, t) * step(t, uLife);
        float flicker = 0.75 + 0.25 * sin(t * 30.0 + aDir.w * 50.0);
        vA = alive * (1.0 - k) * (1.0 - k) * flicker;
        vMix = aDir.w;
        gl_PointSize = uSize * uPR * (1.0 - k * 0.6) * 300.0 / max(-mv.z, 0.5);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor, uColor2;
      varying float vA; varying float vMix;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        #ifdef CRISP
          float a = smoothstep(0.5, 0.18, d) * clamp(vA * 1.6, 0.0, 1.0);
        #else
          float a = smoothstep(0.5, 0.0, d);
          a = a * a * vA;
        #endif
        if (a < 0.01) discard;
        vec3 c = mix(uColor, uColor2, smoothstep(0.6, 1.0, vMix));
        gl_FragColor = vec4(c * 1.6, a);
        #include <colorspace_fragment>
      }`,
  })
  const points = new THREE.Points(geo, mat)
  points.frustumCulled = false
  points.renderOrder = 6
  return {
    points,
    fire(origin, color, color2) {
      uniforms.uOrigin.value.copy(origin)
      uniforms.uColor.value.set(color)
      uniforms.uColor2.value.set(color2 ?? color)
      uniforms.uStart.value = sharedTime.value
    },
    reset() {
      uniforms.uStart.value = -1000
    },
  }
}

/* ---------------------------------------------------------------
 * Motes: đốm sáng phép thuật trôi lơ lửng (đom đóm pastel, hạt tim).
 * ------------------------------------------------------------- */
export interface Motes {
  points: THREE.Points
  opacity: { value: number }
}

export interface MotesOptions {
  count: number
  center: THREE.Vector3
  radius: number
  height: number
  size: number
  colors: THREE.ColorRepresentation[]
  rise?: number
  heart?: boolean
  seed?: number
}

let heartTex: THREE.CanvasTexture | null = null
function heartTexture() {
  if (heartTex) return heartTex
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')!
  g.fillStyle = '#fff'
  g.shadowColor = 'rgba(255,255,255,0.9)'
  g.shadowBlur = 8
  g.beginPath()
  g.moveTo(32, 52)
  g.bezierCurveTo(10, 38, 8, 22, 20, 16)
  g.bezierCurveTo(27, 13, 31, 18, 32, 22)
  g.bezierCurveTo(33, 18, 37, 13, 44, 16)
  g.bezierCurveTo(56, 22, 54, 38, 32, 52)
  g.fill()
  heartTex = new THREE.CanvasTexture(c)
  return heartTex
}

export function createMotes(o: MotesOptions, pixelRatio: number): Motes {
  const rand = seeded(o.seed ?? 11)
  const pos = new Float32Array(o.count * 3)
  const seed = new Float32Array(o.count)
  const col = new Float32Array(o.count * 3)
  const tmp = new THREE.Color()
  for (let i = 0; i < o.count; i++) {
    const a = rand() * Math.PI * 2
    const r = Math.sqrt(rand()) * o.radius
    pos.set([o.center.x + Math.cos(a) * r, o.center.y + rand() * o.height, o.center.z + Math.sin(a) * r], i * 3)
    seed[i] = rand()
    tmp.set(o.colors[i % o.colors.length])
    col.set([tmp.r, tmp.g, tmp.b], i * 3)
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1))
  geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3))
  const opacity = { value: 1 }
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    defines: o.heart ? { HEART: '' } : {},
    uniforms: {
      uTime: sharedTime,
      uOpacity: opacity,
      uPR: { value: pixelRatio },
      uSize: { value: o.size },
      uHeight: { value: o.height },
      uBaseY: { value: o.center.y },
      uRise: { value: o.rise ?? 0.15 },
      uMap: { value: heartTexture() },
    },
    vertexShader: /* glsl */ `
      attribute float aSeed; attribute vec3 aColor;
      uniform float uTime, uOpacity, uPR, uSize, uHeight, uBaseY, uRise;
      varying float vA; varying vec3 vColor;
      void main() {
        vec3 p = position;
        float t = uTime + aSeed * 100.0;
        p.x += sin(t * 0.5) * 0.6;
        p.z += cos(t * 0.43) * 0.6;
        p.y = uBaseY + mod(p.y - uBaseY + uTime * uRise * (0.5 + aSeed), uHeight);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float edge = smoothstep(0.0, 0.15, (p.y - uBaseY) / uHeight) * smoothstep(1.0, 0.75, (p.y - uBaseY) / uHeight);
        vA = (0.45 + 0.55 * sin(t * 2.3)) * edge * uOpacity;
        vColor = aColor;
        gl_PointSize = uSize * (0.6 + aSeed * 0.8) * uPR * 300.0 / max(-mv.z, 0.5);
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      varying float vA; varying vec3 vColor;
      void main() {
        #ifdef HEART
          float a = texture2D(uMap, gl_PointCoord).a * vA;
        #else
          float d = length(gl_PointCoord - 0.5);
          float a = smoothstep(0.5, 0.0, d);
          a = a * a * vA;
        #endif
        if (a < 0.01) discard;
        gl_FragColor = vec4(vColor * 1.4, a);
        #include <colorspace_fragment>
      }`,
  })
  const points = new THREE.Points(geo, mat)
  points.frustumCulled = false
  points.renderOrder = 6
  return { points, opacity }
}

/* ---------------------------------------------------------------
 * Light wave: vòng sáng lan trên mặt đất (finale).
 * ------------------------------------------------------------- */
export interface LightWave {
  mesh: THREE.Mesh
  progress: { value: number }
}

export function createLightWave(radius: number, color: THREE.ColorRepresentation): LightWave {
  const progress = { value: 0 }
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(radius * 2, radius * 2),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uProgress: progress, uColor: { value: new THREE.Color(color) } },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform float uProgress; uniform vec3 uColor;
        varying vec2 vUv;
        void main() {
          float r = length(vUv - 0.5) * 2.0;
          float ring = exp(-pow((r - uProgress) * 14.0, 2.0));
          float fade = (1.0 - uProgress) * step(0.001, uProgress);
          float a = ring * fade * 0.9;
          if (a < 0.005) discard;
          gl_FragColor = vec4(uColor * 1.5, a);
          #include <colorspace_fragment>
        }`,
    }),
  )
  mesh.rotation.x = -Math.PI / 2
  mesh.renderOrder = 4
  return { mesh, progress }
}

/* ---------------------------------------------------------------
 * Tia sáng phép thuật: mặt phẳng dọc, chỉ xoay theo trục y về phía camera.
 * ------------------------------------------------------------- */
export function createLightRay(height: number, width: number, color: THREE.ColorRepresentation, opacity: number) {
  const uOpacity = { value: opacity }
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: { uColor: { value: new THREE.Color(color) }, uOpacity, uTime: sharedTime },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor; uniform float uOpacity; uniform float uTime;
        varying vec2 vUv;
        void main() {
          float x = abs(vUv.x - 0.5) * 2.0;
          float a = (1.0 - smoothstep(0.0, 1.0, x)) * smoothstep(0.0, 0.25, vUv.y) * (1.0 - vUv.y);
          a *= 0.75 + 0.25 * sin(uTime * 0.6 + vUv.y * 3.0);
          gl_FragColor = vec4(uColor, a * uOpacity);
          #include <colorspace_fragment>
        }`,
    }),
  )
  mesh.position.y = height / 2
  const pivot = new THREE.Group()
  pivot.add(mesh)
  return { pivot, opacity: uOpacity }
}
