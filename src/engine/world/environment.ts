import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import type { QualitySettings } from '../quality'
import { seeded, sharedPixelRatio, sharedTime } from '../shared'

export interface Environment {
  sky: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>
  stars: THREE.Points
  hemi: THREE.HemisphereLight
  sun: THREE.DirectionalLight
  ambient: THREE.AmbientLight
  fog: THREE.Fog
  /** 0 = chạng vạng pastel, 1 = đêm tím (finale). */
  setNight(v: number): void
  night: { value: number }
  /** Dồn độ phân giải của bóng đổ vào đúng khu vực đang quay. */
  focusShadow(center: THREE.Vector3, radius: number): void
  /** Dựng lại bản đồ môi trường (sau khi GPU mất rồi lấy lại context). */
  refresh(): void
  dispose(): void
}

const DUSK_FOG = new THREE.Color('#EDCFE0')
const NIGHT_FOG = new THREE.Color('#544C90')
const SUN_DIR = new THREE.Vector3(28, 42, 24)

export function createEnvironment(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
  q: QualitySettings,
): Environment {
  let envRT: THREE.WebGLRenderTarget | null = null
  // Bản đồ môi trường cho vật liệu vật lý (một lần, rẻ)
  const refresh = () => {
    envRT?.dispose()
    const pmrem = new THREE.PMREMGenerator(renderer)
    const room = new RoomEnvironment()
    envRT = pmrem.fromScene(room, 0.04)
    scene.environment = envRT.texture
    room.dispose()
    pmrem.dispose()
  }
  refresh()
  scene.environmentIntensity = 0.35

  const night = { value: 0 }

  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(400, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uNight: night,
        uHorizon: { value: DUSK_FOG.clone() },
        uTime: sharedTime,
        uClouds: { value: q.tier === 'low' ? 0 : 1 },
        uHorizonN: { value: NIGHT_FOG.clone() },
        uMid: { value: new THREE.Color('#C9B4E6') },
        uMidN: { value: new THREE.Color('#463F86') },
        uZenith: { value: new THREE.Color('#93AEE0') },
        uZenithN: { value: new THREE.Color('#1D2054') },
        uGlow: { value: new THREE.Color('#FFD2C2') },
      },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          gl_Position = p.xyww;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uNight, uTime, uClouds;
        uniform vec3 uHorizon, uHorizonN, uMid, uMidN, uZenith, uZenithN, uGlow;
        varying vec3 vDir;
        float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float noise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
        }
        void main() {
          vec3 dir = normalize(vDir);
          float h = clamp(dir.y, -0.2, 1.0);
          vec3 horizon = mix(uHorizon, uHorizonN, uNight);
          vec3 mid     = mix(uMid, uMidN, uNight);
          vec3 zenith  = mix(uZenith, uZenithN, uNight);
          vec3 c = mix(horizon, mid, smoothstep(0.0, 0.28, h));
          c = mix(c, zenith, smoothstep(0.25, 0.85, h));
          // vầng sáng ấm phía chân trời
          c += uGlow * exp(-abs(h) * 14.0) * 0.12;

          if (uClouds > 0.5 && h > 0.0) {
            float az = atan(dir.x, -dir.z);
            // dải mây mỏng lúc chạng vạng: dưới ánh lên hồng đào, trên ngả tím
            vec2 p = vec2(az * 3.2 + uTime * 0.006, h * 15.0);
            float cloud = noise(p) * 0.55 + noise(p * 2.3 + 7.0) * 0.3 + noise(p * 5.1 + 3.0) * 0.15;
            cloud = smoothstep(0.46, 0.8, cloud) * smoothstep(0.02, 0.14, h) * smoothstep(0.62, 0.2, h);
            c = mix(c, mix(vec3(1.0, 0.72, 0.74), vec3(0.93, 0.80, 0.94), smoothstep(0.05, 0.4, h)), cloud * 0.6 * (1.0 - uNight));
            // cực quang lụa mỏng ban đêm: màn sáng rủ dọc, chân sắc, ngọn tan dần
            float wave = az * 2.6 + sin(az * 3.1 + uTime * 0.05) * 0.7;
            float foot = 0.095 + 0.045 * sin(wave * 1.3 + uTime * 0.04) + 0.03 * noise(vec2(az * 9.0, uTime * 0.08));
            float veil = smoothstep(foot, foot + 0.035, h) * exp(-(h - foot) * 6.5);
            veil *= 0.45 + 0.55 * noise(vec2(az * 26.0 + uTime * 0.12, h * 1.5));
            veil *= 0.35 + 0.65 * noise(vec2(wave, 4.0 + uTime * 0.03));
            c += mix(vec3(0.16, 0.62, 0.56), vec3(0.72, 0.30, 0.78), smoothstep(0.0, 0.24, h - foot)) * veil * uNight * uNight * 1.6;
          }
          // trăng tròn dịu, chỉ hiện khi đêm xuống
          float m = distance(dir, normalize(vec3(0.44, 0.145, -1.0)));
          float disc = smoothstep(0.026, 0.023, m);
          c += (vec3(1.0, 0.93, 0.82) * disc * (3.4 - noise(dir.xy * 70.0) * 1.5) + vec3(0.70, 0.60, 0.95) * exp(-m * 8.0) * 0.5) * smoothstep(0.5, 1.0, uNight);
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          // nhiễu dưới một mức màu: dải chuyển trời không bị phân bậc
          gl_FragColor.rgb += (hash(gl_FragCoord.xy * 0.37) - 0.5) / 255.0;
        }`,
    }),
  )
  sky.renderOrder = -10
  sky.frustumCulled = false
  scene.add(sky)

  // Sao lấp lánh trên trời
  const rand = seeded(7)
  const starCount = q.tier === 'low' ? 250 : 600
  const sp = new Float32Array(starCount * 3)
  const sa = new Float32Array(starCount)
  for (let i = 0; i < starCount; i++) {
    const theta = rand() * Math.PI * 2
    const y = 0.12 + rand() * 0.85
    const r = Math.sqrt(1 - y * y)
    sp.set([Math.cos(theta) * r * 380, y * 380, Math.sin(theta) * r * 380], i * 3)
    sa[i] = rand()
  }
  const starGeo = new THREE.BufferGeometry()
  starGeo.setAttribute('position', new THREE.BufferAttribute(sp, 3))
  starGeo.setAttribute('aSeed', new THREE.BufferAttribute(sa, 1))
  const stars = new THREE.Points(
    starGeo,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime: sharedTime, uNight: night, uPR: sharedPixelRatio },
      vertexShader: /* glsl */ `
        attribute float aSeed;
        uniform float uTime; uniform float uNight; uniform float uPR;
        varying float vA;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_Position.z = gl_Position.w * 0.9999;
          float tw = 0.55 + 0.45 * sin(uTime * (0.8 + aSeed * 2.0) + aSeed * 40.0);
          vA = tw * mix(0.3, 1.4, uNight) * smoothstep(20.0, 60.0, position.y);
          gl_PointSize = (1.6 + aSeed * aSeed * 3.6) * uPR;
        }`,
      fragmentShader: /* glsl */ `
        varying float vA;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          float a = smoothstep(0.5, 0.0, d) * vA;
          gl_FragColor = vec4(1.0, 0.96, 0.92, a);
          #include <colorspace_fragment>
        }`,
    }),
  )
  stars.frustumCulled = false
  stars.renderOrder = -9
  scene.add(stars)

  const fog = new THREE.Fog(DUSK_FOG.clone(), 30, 160)
  scene.fog = fog

  const hemi = new THREE.HemisphereLight('#E4D6F6', '#EBD3D6', 0.95)
  scene.add(hemi)

  const ambient = new THREE.AmbientLight('#FFF1EC', 0.12)
  scene.add(ambient)

  const sun = new THREE.DirectionalLight('#FFD9B8', 1.75)
  sun.position.copy(SUN_DIR)
  scene.add(sun, sun.target)
  if (q.shadows) {
    sun.castShadow = true
    sun.shadow.mapSize.setScalar(q.shadowMapSize)
    sun.shadow.camera.near = 1
    sun.shadow.camera.far = 150
    sun.shadow.bias = -0.0006
    sun.shadow.normalBias = 0.05
    sun.shadow.radius = 6
    // bóng nhạt hơn: thế giới pastel không cần mảng tối đặc
    sun.shadow.intensity = 0.78
  }

  const hemiDay = new THREE.Color('#E4D6F6')
  const hemiNight = new THREE.Color('#7F86D6')
  const groundDay = new THREE.Color('#EBD3D6')
  const groundNight = new THREE.Color('#4B4585')
  const sunDay = sun.color.clone()
  const moonlight = new THREE.Color('#B9C6FF')

  return {
    sky,
    stars,
    hemi,
    sun,
    ambient,
    fog,
    night,
    setNight(v: number) {
      night.value = v
      fog.color.copy(DUSK_FOG).lerp(NIGHT_FOG, v)
      hemi.color.copy(hemiDay).lerp(hemiNight, v)
      hemi.groundColor.copy(groundDay).lerp(groundNight, v)
      hemi.intensity = THREE.MathUtils.lerp(0.85, 0.25, v)
      sun.color.copy(sunDay).lerp(moonlight, v)
      sun.intensity = THREE.MathUtils.lerp(1.75, 0.38, v)
      // tuyết sẫm xuống theo đêm để đèn cây, đèn lồng và pháo hoa nổi lên
      scene.environmentIntensity = THREE.MathUtils.lerp(0.35, 0.08, v)
      ambient.intensity = THREE.MathUtils.lerp(0.12, 0.1, v)
    },
    focusShadow(center, radius) {
      sun.target.position.copy(center)
      sun.position.copy(center).add(SUN_DIR)
      const c = sun.shadow.camera
      if (c.right === radius) return
      c.left = c.bottom = -radius
      c.right = c.top = radius
      c.updateProjectionMatrix()
    },
    refresh,
    dispose() {
      envRT?.dispose()
    },
  }
}
