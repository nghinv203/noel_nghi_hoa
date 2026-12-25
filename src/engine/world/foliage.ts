import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { applySway } from '../shared'

/** Mép tầng lá: cùng một công thức cho hình khối và cho shader, để tuyết đọng đúng trên đầu cành. */
const lobeAt = (ang: number, lobes: number, tier: number) => Math.pow(0.5 + 0.5 * Math.sin(ang * lobes + tier), 1.6)

export interface TierOptions {
  radius: number
  height: number
  y: number
  tier: number
  lobes: number
  segments: number
  rows: number
  /** Tầng trên cùng: không bị tầng nào che nên không có bóng, và có chỏm tuyết. */
  top?: boolean
}

export function tierGeometry(o: TierOptions): THREE.BufferGeometry {
  const { radius, height: h, tier, lobes } = o
  const geo = new THREE.ConeGeometry(radius, h, o.segments, o.rows, true)
  const pos = geo.attributes.position
  const nrm = geo.attributes.normal
  const leaf = new Float32Array(pos.count * 2)
  const slope = Math.atan2(radius, h)
  for (let v = 0; v < pos.count; v++) {
    const ang = Math.atan2(pos.getZ(v), pos.getX(v))
    const rim = 1 - (pos.getY(v) + h / 2) / h // 1 ở mép dưới, 0 ở đỉnh
    const lobe = lobeAt(ang, lobes, tier)
    const wave = 1 + (lobe - 0.5) * 0.12 * rim
    pos.setXYZ(v, pos.getX(v) * wave, pos.getY(v) - lobe * h * 0.075 * rim * rim, pos.getZ(v) * wave)
    // pháp tuyến hình nón trơn: ánh sáng trải đều, không thành dải sáng chạy dọc thân
    nrm.setXYZ(v, Math.cos(ang) * Math.cos(slope), Math.sin(slope), Math.sin(ang) * Math.cos(slope))
    leaf.set([tier, o.top ? 1 : 0], v * 2)
  }
  geo.setAttribute('aLeaf', new THREE.BufferAttribute(leaf, 2))
  return geo.translate(0, o.y + h / 2, 0)
}

function trunkGeometry(radius: number, height: number) {
  const g = new THREE.CylinderGeometry(radius * 0.8, radius, height, 10, 1, true).translate(0, height / 2, 0)
  // aLeaf.y < 0 báo cho shader đây là thân gỗ
  g.setAttribute('aLeaf', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2).fill(-1), 2))
  return g
}

/** Cây thông nhỏ (cao khoảng 3.7) gộp thân + lá thành một khối, để vẽ cả rừng trong một lần. */
export const PINE_LOBES = 7
export function smallPineGeometry(): THREE.BufferGeometry {
  const tiers = [
    { radius: 1.3, height: 1.5, y: 0.45 },
    { radius: 1.05, height: 1.4, y: 1.15 },
    { radius: 0.78, height: 1.25, y: 1.85 },
    { radius: 0.5, height: 1.15, y: 2.5 },
  ]
  return mergeGeometries([
    ...tiers.map((t, i) => tierGeometry({ ...t, tier: i * 1.9, lobes: PINE_LOBES, segments: 35, rows: 2, top: i === tiers.length - 1 })),
    trunkGeometry(0.2, 0.7),
  ])!
}

/**
 * Lá + tuyết tính theo từng điểm ảnh từ uv (u = góc quanh thân, v = độ cao trong tầng).
 * Tuyết nằm trên lưng cành, chừa mép lá xanh bên dưới: nếu tuyết chạm mép, nó lẫn vào nền trắng và nhìn như khe hở.
 * `snowDepth`: bề dày lớp tuyết theo chiều cao tầng.
 */
export function foliageMaterial(lobes: number, snowDepth: number, sway?: { amount: number; speed: number }) {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85, side: THREE.DoubleSide })
  m.onBeforeCompile = (shader) => {
    if (sway) applySway(shader, sway.amount, sway.speed)
    shader.uniforms.uPineA = { value: new THREE.Color('#27564A') }
    shader.uniforms.uPineB = { value: new THREE.Color('#5C9A80') }
    shader.uniforms.uBark = { value: new THREE.Color('#8A6552') }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aLeaf; varying vec4 vLeaf;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLeaf = vec4(1.5707963 - uv.x * 6.2831853, uv.y, aLeaf);')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uPineA, uPineB, uBark; varying vec4 vLeaf;')
      .replace(
        '#include <color_fragment>',
        `
        float ang = vLeaf.x, edge = vLeaf.y, tier = vLeaf.z, topTier = vLeaf.w;
        if (topTier < -0.5) diffuseColor.rgb = uBark;
        else {
          float lobe = pow(0.5 + 0.5 * sin(ang * ${lobes.toFixed(1)} + tier), 1.6);
          // sợi lá mờ dần khi ở xa để không lấp lánh răng cưa
          float freq = ${(lobes * 11).toFixed(1)};
          float strand = sin(ang * freq + sin(edge * 9.0 + ang * 4.0) * 2.2) * (1.0 - smoothstep(0.6, 2.2, fwidth(ang * freq)));
          float leaf = 0.5 * (1.0 - edge) + 0.38 * lobe + 0.12 * strand;
          vec3 green = mix(uPineA, uPineB, clamp(leaf, 0.0, 1.0));
          #ifdef USE_COLOR
            green *= vColor.rgb;
          #endif
          // bóng dưới tầng trên và khe giữa các cành
          green *= mix(1.0, 0.5, smoothstep(0.42, 0.9, edge) * (1.0 - topTier));
          green *= mix(0.74, 1.0, lobe);

          // tuyết phủ như bột mịn dọc đầu cành: mép dưới gọn, phía trên tan dần vào lá.
          // Mảng tuyết viền sắc trùng màu nền sẽ nhìn như lỗ thủng trên cây.
          float turn = (ang * ${lobes.toFixed(1)} + tier - 1.5707963) / 6.2831853;
          float bough = floor(turn + 0.5);
          float x = (turn - bough) * 2.0; // vị trí ngang trong cành, 0 ở giữa
          // mỗi cành dày mỏng khác nhau, bằng sóng sin thoải. Đừng dùng fract(sin(..) * 43758): tier là giá trị nội suy,
          // sai số cực nhỏ của GPU điện thoại bị nhân lên thành nhiễu và lớp tuyết nhấp nháy từng khung.
          float load = 0.76 + 0.24 * sin(bough * ${((Math.PI * 2 * Math.floor(lobes / 2)) / lobes).toFixed(5)} + tier * 2.1);
          float soft = max(fwidth(edge) * 1.2, 0.014);
          float lo = 0.045 + 0.01 * sin(ang * ${(lobes * 2).toFixed(1)} + tier * 3.0);
          float depth = ${snowDepth.toFixed(3)} * load * (1.0 - 0.85 * x * x);
          float snow = smoothstep(lo - soft, lo + soft, edge) * exp(-pow(max(edge - lo, 0.0) / depth, 2.0) * 1.6);
          green *= 1.0 - 0.35 * smoothstep(lo - 0.05, lo, edge) * (1.0 - snow); // bóng lớp tuyết hắt xuống mép lá
          float cap = topTier * smoothstep(0.7 - soft, 0.78 + soft, edge + 0.03 * sin(ang * 5.0));
          vec3 snowTint = mix(vec3(0.66, 0.74, 0.95), vec3(0.90, 0.95, 1.0), max(cap, smoothstep(lo, lo + depth * 0.6, edge)));
          diffuseColor.rgb = mix(green, snowTint, max(snow * 0.96, cap));
        }
        if (!gl_FrontFacing) diffuseColor.rgb *= 0.35;`,
      )
  }
  m.customProgramCacheKey = () => `foliage-${lobes}-${snowDepth}-${sway ? `${sway.amount}-${sway.speed}` : 'still'}`
  return m
}
