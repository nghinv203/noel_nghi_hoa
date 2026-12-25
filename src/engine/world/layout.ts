import * as THREE from 'three'

/** Bản đồ khu vườn (đơn vị world ≈ mét thu nhỏ). +z là phía cổng vào, -z là phía bắc. */
export const layout = {
  tree: new THREE.Vector3(0, 0, 0),
  entrance: new THREE.Vector3(0, 0, 26),
  /** Chỗ hai nhân vật bắt đầu đi dạo. */
  walkStart: new THREE.Vector3(0, 0, 19),
  /** Trước gốc cây lớn. */
  plaza: new THREE.Vector3(0, 0, 8.5),
  /** Khoảng trống tỏ tình (phía đông). */
  confession: new THREE.Vector3(18, 0, 7),
  /** Khoảng trống pha lê (phía bắc, sau cây). */
  crystal: new THREE.Vector3(-3, 0, -19),
  houses: [
    { x: -15, z: 10, rot: 0.5, wall: '#F6E3D3', roof: '#C98F8F' },
    { x: -21, z: -7, rot: 1.2, wall: '#E6DDF5', roof: '#8E7CB8' },
    { x: 27, z: -7, rot: -1.0, wall: '#F7D9DF', roof: '#B4475F' },
    { x: 13, z: -27, rot: -0.3, wall: '#DCE9F5', roof: '#6F8FB8' },
    { x: -14, z: -30, rot: 0.25, wall: '#F6EBDD', roof: '#A8806A' },
  ],
}

/** Cây hoa phát sáng ở khoảng trống tỏ tình: lệch về phía bắc so với tâm khoảng trống. */
export const GLOW_TREE = layout.confession.clone().add(new THREE.Vector3(0.6, 0, -6.8))

/** Các đoạn lối đi (đá lát). */
export const paths: THREE.Vector3[][] = [
  [new THREE.Vector3(0, 0, 34), new THREE.Vector3(0.5, 0, 24), new THREE.Vector3(-0.3, 0, 15), new THREE.Vector3(0, 0, 8)],
  [new THREE.Vector3(3, 0, 8), new THREE.Vector3(9, 0, 9.5), new THREE.Vector3(14, 0, 8)],
  [new THREE.Vector3(-5, 0, 3), new THREE.Vector3(-8, 0, -6), new THREE.Vector3(-6, 0, -13), new THREE.Vector3(-3.5, 0, -16)],
]
