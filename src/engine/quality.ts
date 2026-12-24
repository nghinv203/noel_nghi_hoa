export type Tier = 'high' | 'medium' | 'low'

export interface QualitySettings {
  tier: Tier
  maxDpr: number
  antialias: boolean
  snow: number
  shadows: boolean
  shadowMapSize: number
  bloom: boolean
  flowers: number
  pines: number
  fireworkParticles: number
}

export interface DeviceInfo {
  gpu?: string
  memory?: number
  cores?: number
  width: number
  height: number
  touch: boolean
}

const SETTINGS: Record<Tier, Omit<QualitySettings, 'tier'>> = {
  high: {
    maxDpr: 2,
    antialias: true,
    snow: 6000,
    shadows: true,
    shadowMapSize: 2048,
    bloom: true,
    flowers: 700,
    pines: 140,
    fireworkParticles: 140,
  },
  medium: {
    maxDpr: 1.5,
    antialias: true,
    snow: 3000,
    shadows: true,
    shadowMapSize: 1024,
    bloom: false,
    flowers: 450,
    pines: 100,
    fireworkParticles: 100,
  },
  low: {
    maxDpr: 1,
    antialias: false,
    snow: 1200,
    shadows: false,
    shadowMapSize: 512,
    bloom: false,
    flowers: 250,
    pines: 60,
    fireworkParticles: 60,
  },
}

const SOFTWARE_GPU = /swiftshader|llvmpipe|software|basic render|microsoft basic/i
const WEAK_GPU = /mali-4|mali-t|adreno \(tm\) [2-5]\d\d|powervr sgx|intel\(r\) hd graphics [2-5]\d{3}/i
/** GPU tích hợp của laptop: đủ cho cảnh đầy đủ nhưng không gánh nổi bloom ở DPR cao. */
const INTEGRATED_GPU = /intel|uhd graphics|iris|radeon\(tm\) graphics|vega \d+ graphics/i

export function detectTier(info: DeviceInfo): Tier {
  const gpu = info.gpu ?? ''
  if (SOFTWARE_GPU.test(gpu) || WEAK_GPU.test(gpu)) return 'low'
  const mobile = info.touch && Math.min(info.width, info.height) < 820
  const lowMemory = info.memory !== undefined && info.memory <= 2
  const fewCores = info.cores !== undefined && info.cores <= 4
  if (lowMemory) return 'low'
  if (mobile) return fewCores ? 'low' : 'medium'
  if ((info.memory !== undefined && info.memory <= 4) || fewCores) return 'medium'
  if (INTEGRATED_GPU.test(gpu)) return 'medium'
  return 'high'
}

export function settingsFor(tier: Tier): QualitySettings {
  return { tier, ...SETTINGS[tier] }
}

export function parseTier(value: string | null): Tier | null {
  return value === 'high' || value === 'medium' || value === 'low' ? value : null
}

/** Đọc thông tin thiết bị từ trình duyệt (chỉ chạy ở client). */
export function readDeviceInfo(gl: WebGLRenderingContext | WebGL2RenderingContext | null): DeviceInfo {
  let gpu: string | undefined
  if (gl) {
    const ext = gl.getExtension('WEBGL_debug_renderer_info')
    gpu = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER))
  }
  const nav = navigator as Navigator & { deviceMemory?: number }
  return {
    gpu,
    memory: nav.deviceMemory,
    cores: nav.hardwareConcurrency || undefined,
    width: window.screen.width,
    height: window.screen.height,
    touch: matchMedia('(pointer: coarse)').matches,
  }
}

/**
 * Theo dõi frame time; gọi onDegrade khi máy chạy chậm kéo dài.
 * Trả về hàm nhận dt (giây) mỗi frame.
 */
export function createFrameMonitor(onDegrade: () => boolean, budgetMs = 22, windowSec = 3) {
  let acc = 0
  let frames = 0
  let slowFor = 0
  let cooldown = 2 // bỏ qua vài giây đầu (compile shader)
  let exhausted = false
  return (dt: number) => {
    if (exhausted) return
    if (cooldown > 0) {
      cooldown -= dt
      return
    }
    acc += dt
    frames++
    if (acc < 1) return
    const avgMs = (acc / frames) * 1000
    acc = 0
    frames = 0
    slowFor = avgMs > budgetMs ? slowFor + 1 : 0
    if (slowFor >= windowSec) {
      slowFor = 0
      cooldown = 2
      exhausted = !onDegrade()
    }
  }
}
