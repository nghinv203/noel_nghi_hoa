import * as THREE from 'three'

/**
 * Chỉnh màu toàn cục nằm ngay trong bước tone mapping của three, nên mọi tier đều có
 * (vẽ thẳng ra canvas lẫn qua composer) mà không cần thêm lượt hậu kỳ nào.
 * Neutral giữ đúng màu pastel; phần thêm vào: tương phản dịu, vùng tối ngả tím, vùng sáng ngả ấm.
 */
const ORIGINAL = 'vec3 CustomToneMapping( vec3 color ) { return color; }'
const GRADED = /* glsl */ `
vec3 CustomToneMapping( vec3 color ) {
  vec3 c = pow( clamp( NeutralToneMapping( color ), 0.0, 1.0 ), vec3( 1.0 / 2.2 ) );
  c = mix( c, c * c * ( 3.0 - 2.0 * c ), 0.3 );
  float l = dot( c, vec3( 0.299, 0.587, 0.114 ) );
  c = mix( vec3( l ), c, 1.06 );
  c += ( 1.0 - l ) * l * mix( vec3( -0.010, -0.022, 0.050 ), vec3( 0.030, 0.004, -0.026 ), smoothstep( 0.25, 0.8, l ) );
  return pow( clamp( c, 0.0, 1.0 ), vec3( 2.2 ) );
}`

export function installGrading(renderer: THREE.WebGLRenderer) {
  const chunks = THREE.ShaderChunk as Record<string, string>
  chunks.tonemapping_pars_fragment = chunks.tonemapping_pars_fragment.replace(ORIGINAL, GRADED)
  const ready = chunks.tonemapping_pars_fragment.includes(GRADED)
  // bản three khác đổi tên hàm thì vẫn có Neutral, không mất hình
  renderer.toneMapping = ready ? THREE.CustomToneMapping : THREE.NeutralToneMapping
}
