import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { CameraRig, shot } from '../src/engine/CameraRig'
import { mergeParts } from '../src/engine/shared'
import { layout, paths } from '../src/engine/world/layout'
import { groundHeight } from '../src/engine/world/terrain'

describe('terrain', () => {
  it('is flat wherever the characters stand or walk', () => {
    for (const p of [layout.tree, layout.walkStart, layout.plaza, layout.confession, layout.crystal]) expect(groundHeight(p.x, p.z)).toBe(0)
  })
  it('stays gentle along the paths and closes the horizon with hills', () => {
    for (const p of paths.flat()) expect(Math.abs(groundHeight(p.x, p.z))).toBeLessThan(0.6)
    for (let a = 0; a < Math.PI * 2; a += 0.1) expect(groundHeight(Math.cos(a) * 170, Math.sin(a) * 170)).toBeGreaterThan(8)
  })
})

describe('camera framing', () => {
  const rigFor = (w: number, h: number) => {
    const rig = new CameraRig(new THREE.PerspectiveCamera())
    rig.resize(w, h)
    return rig
  }
  it('knows phone, desktop and rotated-phone layouts', () => {
    expect(rigFor(390, 844).format).toBe('portrait')
    expect(rigFor(1440, 900).format).toBe('wide')
    expect(rigFor(844, 390).format).toBe('compact')
  })
  it('keeps the subject inside the part of the screen not covered by text', () => {
    const s = shot([0, 0, 0], [0, 0, 1], 2)
    for (const [w, h] of [[390, 844], [820, 1180], [1440, 900], [844, 390]]) {
      const rig = rigFor(w, h)
      const seen = 2 * Math.tan(THREE.MathUtils.degToRad(rig.camera.fov / 2)) * rig.positionFor(s).length()
      expect(4 / seen).toBeLessThan(0.9) // chiều cao chủ thể / chiều cao khung hình
      if (rig.format === 'compact') expect(4 / (seen * rig.camera.aspect)).toBeLessThan(0.54)
    }
  })
})

describe('mergeParts', () => {
  it('bakes colour and transform, mixing indexed and non-indexed shapes', () => {
    const g = mergeParts([
      { geo: new THREE.BoxGeometry(1, 1, 1), color: '#ff0000' },
      { geo: new THREE.BoxGeometry(1, 1, 1).toNonIndexed(), color: '#0000ff', pos: [5, 0, 0] },
    ])
    g.computeBoundingBox()
    expect(g.boundingBox!.max.x).toBeCloseTo(5.5)
    const c = g.attributes.color
    expect([c.getX(0), c.getZ(0)]).toEqual([1, 0])
    expect([c.getX(c.count - 1), c.getZ(c.count - 1)]).toEqual([0, 1])
  })
})
