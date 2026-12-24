import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import type { QualitySettings } from '../quality'
import { seeded, sharedTime } from '../shared'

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
  dispose(): void
}

const DUSK_FOG = new THREE.Color('#EED3E2')
const NIGHT_FOG = new THREE.Color('#7E6FA8')

export function createEnvironment(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
  q: QualitySettings,
): Environment {
  // Bản đồ môi trường cho vật liệu vật lý (một lần, rẻ)
  const pmrem = new THREE.PMREMGenerator(renderer)
  const room = new RoomEnvironment()
  const envRT = pmrem.fromScene(room, 0.04)
  scene.environment = envRT.texture
  scene.environmentIntensity = 0.35
  room.dispose()
  pmrem.dispose()

  const night = { value: 0 }
  const DUSK_FOG_UNIFORM = { value: DUSK_FOG.clone() }

  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(400, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uNight: night,
        uHorizon: DUSK_FOG_UNIFORM,
        uHorizonN: { value: NIGHT_FOG.clone() },
        uMid: { value: new THREE.Color('#C9B4E6') },
        uMidN: { value: new THREE.Color('#6E6299') },
        uZenith: { value: new THREE.Color('#93AEE0') },
        uZenithN: { value: new THREE.Color('#3A3A72') },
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
        uniform float uNight;
        uniform vec3 uHorizon, uHorizonN, uMid, uMidN, uZenith, uZenithN, uGlow;
        varying vec3 vDir;
        void main() {
          float h = clamp(vDir.y, -0.2, 1.0);
          vec3 horizon = mix(uHorizon, uHorizonN, uNight);
          vec3 mid     = mix(uMid, uMidN, uNight);
          vec3 zenith  = mix(uZenith, uZenithN, uNight);
          vec3 c = mix(horizon, mid, smoothstep(0.0, 0.28, h));
          c = mix(c, zenith, smoothstep(0.25, 0.85, h));
          // vầng sáng ấm phía chân trời
          float glow = exp(-abs(h) * 14.0) * (0.12 + uNight * 0.12);
          c += uGlow * glow;
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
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
      uniforms: { uTime: sharedTime, uNight: night, uPR: { value: renderer.getPixelRatio() } },
      vertexShader: /* glsl */ `
        attribute float aSeed;
        uniform float uTime; uniform float uNight; uniform float uPR;
        varying float vA;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_Position.z = gl_Position.w * 0.9999;
          float tw = 0.55 + 0.45 * sin(uTime * (0.8 + aSeed * 2.0) + aSeed * 40.0);
          vA = tw * mix(0.35, 1.0, uNight) * smoothstep(0.0, 60.0, position.y);
          gl_PointSize = (1.5 + aSeed * 2.5) * uPR;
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

  const sun = new THREE.DirectionalLight('#FFDDBF', 1.6)
  sun.position.set(28, 42, 24)
  sun.target.position.set(0, 0, 0)
  scene.add(sun, sun.target)
  if (q.shadows) {
    sun.castShadow = true
    sun.shadow.mapSize.setScalar(q.shadowMapSize)
    const c = sun.shadow.camera
    c.left = -42
    c.right = 42
    c.top = 42
    c.bottom = -42
    c.near = 1
    c.far = 140
    sun.shadow.bias = -0.0006
    sun.shadow.normalBias = 0.04
    sun.shadow.radius = 6
    // bóng nhạt hơn: thế giới pastel không cần mảng tối đặc
    sun.shadow.intensity = 0.7
  }

  const hemiDay = new THREE.Color('#E4D6F6')
  const hemiNight = new THREE.Color('#9C93D0')
  const groundDay = new THREE.Color('#EBD3D6')
  const groundNight = new THREE.Color('#6E6496')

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
      hemi.intensity = THREE.MathUtils.lerp(0.95, 0.4, v)
      sun.intensity = THREE.MathUtils.lerp(1.6, 0.15, v)
      // tuyết sẫm xuống theo đêm để đèn cây, đèn lồng và pháo hoa nổi lên
      scene.environmentIntensity = THREE.MathUtils.lerp(0.35, 0.1, v)
      ambient.intensity = THREE.MathUtils.lerp(0.12, 0.1, v)
    },
    dispose() {
      envRT.dispose()
    },
  }
}
