<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { director } from '../state/director'
import type { Experience } from '../engine/experience'

const emit = defineEmits<{ fatal: [] }>()
const canvas = ref<HTMLCanvasElement | null>(null)
const veil = ref<HTMLElement | null>(null)
const debugEl = ref<HTMLElement | null>(null)
const debug = new URLSearchParams(location.search).has('debug')
let experience: Experience | null = null
let disposed = false

async function loadFonts() {
  const families = ['500 1em "Cormorant Garamond"', 'italic 500 1em "Cormorant Garamond"', '500 1em "Be Vietnam Pro"', '600 1em "Dancing Script"']
  try {
    await Promise.race([
      Promise.all(families.map((f) => document.fonts.load(f, 'Giáng Sinh ạ ề ữ'))),
      new Promise((r) => setTimeout(r, 2500)), // không chặn mãi nếu font lỗi
    ])
  } catch {
    /* dùng font dự phòng */
  }
}

function fail(err?: unknown) {
  if (err) console.warn('[garden] chuyển sang bản minh hoạ:', err)
  experience?.dispose()
  experience = null
  emit('fatal')
}

onMounted(async () => {
  try {
    await loadFonts()
    director.setLoadProgress(0.06)
    const { createExperience } = await import('../engine/experience')
    if (disposed) return
    experience = await createExperience({
      canvas: canvas.value!,
      veil: veil.value!,
      director,
      reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
      debugEl: debugEl.value,
      onFatal: () => fail('webgl context lost'),
    })
    if (disposed) {
      experience.dispose()
      return
    }
    director.setStage('story')
  } catch (err) {
    fail(err)
  }
})

onBeforeUnmount(() => {
  disposed = true
  experience?.dispose()
  experience = null
})
</script>

<template>
  <div class="canvas-host">
    <canvas ref="canvas" class="gl" aria-label="Khu vườn Giáng Sinh 3D" role="img" />
    <div ref="veil" class="veil" aria-hidden="true" />
    <pre v-if="debug" ref="debugEl" class="debug" aria-hidden="true" />
  </div>
</template>

<style scoped>
.canvas-host {
  position: absolute;
  inset: 0;
}
.gl {
  display: block;
  width: 100%;
  height: 100%;
  touch-action: none;
  outline: none;
}
.veil {
  position: absolute;
  inset: 0;
  background: #fdf8f3;
  opacity: 1;
  pointer-events: none;
}
.debug {
  position: absolute;
  left: 8px;
  bottom: calc(8px + var(--safe-bottom));
  margin: 0;
  padding: 4px 8px;
  font: 11px/1.4 ui-monospace, monospace;
  color: #fff;
  background: rgb(0 0 0 / 0.55);
  border-radius: var(--radius-paper);
  pointer-events: none;
  z-index: 50;
}
</style>
