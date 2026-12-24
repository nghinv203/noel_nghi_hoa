import * as THREE from 'three'
import { seeded, sharedTime } from '../shared'

export interface Snow {
  points: THREE.Points
  /** Độ đậm của tuyết (0..2). */
  intensity: { value: number }
  /** Tâm khối tuyết, bám theo camera. */
  center: THREE.Vector3
  setPixelRatio(pr: number): void
}

/**
 * Tuyết 3D thật: mỗi bông là một điểm trong khối hộp bao quanh camera.
 * Vị trí tính hoàn toàn trên GPU từ thời gian (rơi + gió + trôi ngang),
 * quấn vòng bằng mod nên không cần cập nhật CPU mỗi frame.
 */
export function createSnow(count: number, pixelRatio: number): Snow {
  const rand = seeded(42)
  const seeds = new Float32Array(count * 4)
  for (let i = 0; i < count; i++) seeds.set([rand(), rand(), rand(), rand()], i * 4)
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4))
  // position giả để three biết số điểm
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3))

  const intensity = { value: 1 }
  const center = new THREE.Vector3()
  const uPR = { value: pixelRatio }

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: sharedTime,
      uIntensity: intensity,
      uCenter: { value: center },
      uBox: { value: new THREE.Vector3(60, 34, 60) },
      uWind: { value: new THREE.Vector2(0.35, 0.12) },
      uPR,
    },
    vertexShader: /* glsl */ `
      attribute vec4 aSeed;
      uniform float uTime, uIntensity, uPR;
      uniform vec3 uCenter, uBox;
      uniform vec2 uWind;
      varying float vAlpha;
      void main() {
        float speed = mix(0.55, 1.5, aSeed.w);
        vec3 p = aSeed.xyz * uBox;
        p.y -= uTime * speed;
        p.x += uTime * uWind.x * speed + sin(uTime * 0.7 + aSeed.w * 30.0) * 0.7;
        p.z += uTime * uWind.y * speed + cos(uTime * 0.55 + aSeed.x * 20.0) * 0.6;
        vec3 boxMin = uCenter - uBox * 0.5;
        vec3 world = boxMin + mod(p - boxMin, uBox);
        vec4 mv = viewMatrix * vec4(world, 1.0);
        gl_Position = projectionMatrix * mv;
        float depth = -mv.z;
        float size = mix(0.6, 1.5, fract(aSeed.w * 7.31)) * 0.05;
        gl_PointSize = clamp(size * uPR * 420.0 / max(depth, 0.5), 1.0, 12.0 * uPR);
        // mờ dần khi quá xa; bông quá sát camera biến mất để không thành lớp sương
        vAlpha = smoothstep(42.0, 10.0, depth) * smoothstep(1.2, 3.5, depth) * uIntensity;
      }`,
    fragmentShader: /* glsl */ `
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.2, d) * vAlpha;
        if (a < 0.01) discard;
        // lõi trắng, viền hơi tím để bông tuyết vẫn đọc được trên trời sáng
        vec3 c = mix(vec3(1.0), vec3(0.80, 0.76, 0.90), smoothstep(0.12, 0.42, d));
        gl_FragColor = vec4(c, a * 0.95);
      }`,
  })
  const points = new THREE.Points(geo, mat)
  points.frustumCulled = false
  points.renderOrder = 5
  return {
    points,
    intensity,
    center,
    setPixelRatio(pr: number) {
      uPR.value = pr
    },
  }
}
