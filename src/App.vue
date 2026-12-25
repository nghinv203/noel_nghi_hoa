<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { audio } from './audio/audio'
import FallbackStory from './components/FallbackStory.vue'
import FinalCard from './components/narrative/FinalCard.vue'
import LoveLetter from './components/narrative/LoveLetter.vue'
import GiftIntro from './components/narrative/GiftIntro.vue'
import SecretLetter from './components/narrative/SecretLetter.vue'
import StoryText from './components/narrative/StoryText.vue'
import StoryCanvas from './components/StoryCanvas.vue'
import LoadingScreen from './components/ui/LoadingScreen.vue'
import PrimaryButton from './components/ui/PrimaryButton.vue'
import StoryProgress from './components/ui/StoryProgress.vue'
import { storyConfig, type Caption } from './config/story.config'
import { director } from './state/director'

const s = director.state
const fallback = ref(new URLSearchParams(location.search).has('fallback'))
onMounted(() => {
  if (fallback.value) director.setStage('fallback')
})

const captions = storyConfig.captions as Record<string, Caption>
const caption = computed<Caption | null>(() => captions[s.beat] ?? null)
// mở đầu và kết thúc đều là chạng vạng tím: chrome chuyển sang biến thể sáng
const night = computed(() => s.beat === 'finale' || (s.beat === 'gift' && s.stage !== 'loading'))

type Panel = 'entry' | 'caption' | 'letter' | 'secret' | 'final' | null
const panel = computed<Panel>(() => {
  if (s.stage === 'loading') return null
  if (s.beat === 'gift') return s.phase === 'await' ? 'entry' : null
  if (s.beat === 'letter' && s.phase === 'reading') return 'letter'
  if (s.beat === 'crystal' && s.phase === 'reading') return 'secret'
  if (s.beat === 'finale') return s.phase === 'end' ? 'final' : null
  if (caption.value && (s.phase === 'caption' || s.phase === 'ready' || s.phase === 'await')) return 'caption'
  return null
})

const prompt = computed(() => {
  if (s.phase !== 'await') return null
  if (s.beat === 'letter') return { hint: storyConfig.prompts.envelope, button: storyConfig.prompts.envelopeButton }
  if (s.beat === 'crystal') return { hint: storyConfig.prompts.heart, button: storyConfig.prompts.heartButton }
  return null
})

function interact() {
  void audio.init()
  director.interact()
}

function toFallback() {
  fallback.value = true
}
</script>

<template>
  <main class="app" :class="{ 'app--night': night }">
    <StoryCanvas v-if="!fallback" @fatal="toFallback" />
    <FallbackStory v-else />
    <div class="vignette" aria-hidden="true" />

    <div class="overlay">
      <Transition name="fade">
        <header v-if="s.stage !== 'loading'" class="chrome">
          <StoryProgress :beat="s.beat" :light="night" />
        </header>
      </Transition>

      <Transition name="rise" mode="out-in">
        <section v-if="panel === 'entry'" key="entry" class="intro-layer">
          <GiftIntro />
        </section>

        <section v-else-if="panel === 'caption' && caption" :key="`caption-${s.beat}`" class="dock">
          <StoryText :caption="caption" />
          <Transition name="rise" mode="out-in">
            <div v-if="prompt" key="prompt" class="cta">
              <p class="hint">{{ prompt.hint }}</p>
              <PrimaryButton autofocus @click="interact">{{ prompt.button }}</PrimaryButton>
            </div>
            <div v-else-if="s.phase === 'ready'" key="next" class="cta">
              <PrimaryButton autofocus @click="director.advance()">{{ storyConfig.ui.continue }}</PrimaryButton>
            </div>
          </Transition>
        </section>

        <LoveLetter v-else-if="panel === 'letter'" key="letter" />

        <section v-else-if="panel === 'secret'" key="secret" class="dock">
          <SecretLetter />
        </section>

        <section v-else-if="panel === 'final'" key="final" class="dock dock--top">
          <FinalCard />
        </section>
      </Transition>
    </div>

    <!-- vẽ sẵn khu chữ sau màn loading: lần đầu trình duyệt dựng dải nền + chữ tốn hơn 100 ms, đừng để rơi vào giữa cảnh quay -->
    <section v-if="s.stage === 'loading'" class="dock" aria-hidden="true" inert>
      <StoryText :caption="captions.garden" />
      <PrimaryButton>{{ storyConfig.ui.continue }}</PrimaryButton>
    </section>

    <Transition name="fade">
      <LoadingScreen v-if="s.stage === 'loading'" :progress="s.loadProgress" />
    </Transition>

    <p v-if="audio.state.error" class="audio-error" role="status">{{ storyConfig.ui.audioError }}</p>
  </main>
</template>

<style scoped>
.app {
  position: fixed;
  inset: 0;
  overflow: hidden;
  height: 100dvh;
}
/* Vignette pastel: bốn góc ngả tím nhẹ để mép cảnh 3D mềm đi và mắt tụ vào giữa */
.vignette {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: radial-gradient(130% 95% at 50% 42%, rgb(91 70 110 / 0) 58%, rgb(91 70 110 / 0.16) 100%);
}
/* gradient không chuyển tiếp được: lớp đêm nằm riêng và chỉ đổi độ mờ */
.vignette::after {
  content: '';
  position: absolute;
  inset: 0;
  opacity: 0;
  transition: opacity 1.5s ease;
  background: radial-gradient(130% 95% at 50% 42%, rgb(30 22 48 / 0) 55%, rgb(30 22 48 / 0.3) 100%);
}
.app--night .vignette::after {
  opacity: 1;
}
.overlay {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 10;
}
.overlay :deep(button),
.overlay :deep(input),
.overlay :deep(a),
.overlay :deep(details),
.overlay :deep(.reader) {
  pointer-events: auto;
}
.chrome {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: calc(14px + var(--safe-top)) calc(16px + var(--safe-right)) 0 calc(16px + var(--safe-left));
  z-index: 3;
}

/* Khu chữ phía dưới, có scrim kem để chữ luôn đọc được trên nền 3D */
.dock {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  display: grid;
  justify-items: center;
  gap: 1.1rem;
  padding: 5rem calc(1.25rem + var(--safe-right)) calc(1.6rem + var(--safe-bottom)) calc(1.25rem + var(--safe-left));
  /* nhiều chặng cho mép tan mềm; chỉ đậm đúng sau hàng chữ để vẫn thấy khu vườn */
  background: linear-gradient(0deg, rgb(252 246 247 / 0.94) 0%, rgb(252 246 247 / 0.88) 48%, rgb(252 246 247 / 0.76) 68%, rgb(252 246 247 / 0.28) 86%, rgb(252 246 247 / 0) 100%);
}
.intro-layer {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.dock--top {
  top: 0;
  bottom: auto;
  padding: calc(84px + var(--safe-top)) calc(1.25rem + var(--safe-right)) 5rem calc(1.25rem + var(--safe-left));
  /* chỉ tối quanh khối chữ: hai bên để hở cho trăng và cực quang */
  background: radial-gradient(38% 100% at 50% 12%, rgb(30 24 58 / 0.42) 0%, rgb(30 24 58 / 0.32) 55%, rgb(30 24 58 / 0) 100%);
}
.cta {
  display: grid;
  justify-items: center;
  gap: 0.5rem;
}
.hint {
  margin: 0;
  font-size: var(--text-small);
  color: var(--ink-soft);
}
@media (max-width: 900px) {
  .dock--top {
    background: linear-gradient(180deg, rgb(30 24 58 / 0.42) 0%, rgb(30 24 58 / 0.32) 60%, rgb(30 24 58 / 0) 100%);
  }
}

/* Điện thoại xoay ngang: chữ sang nửa phải, cảnh 3D dời sang nửa trái (xem CameraRig.format) */
@media (orientation: landscape) and (max-height: 540px) {
  .dock,
  .dock--top {
    inset: 0 0 0 auto;
    width: 54%;
    align-content: center;
    gap: 0.8rem;
    padding: calc(1rem + var(--safe-top)) calc(1.5rem + var(--safe-right)) calc(1rem + var(--safe-bottom)) 4.5rem;
    background: linear-gradient(270deg, rgb(252 246 247 / 0.94) 0%, rgb(252 246 247 / 0.9) 58%, rgb(252 246 247 / 0.72) 78%, rgb(252 246 247 / 0) 100%);
  }
  .dock--top {
    background: linear-gradient(270deg, rgb(30 24 58 / 0.66) 0%, rgb(30 24 58 / 0.5) 50%, rgb(30 24 58 / 0) 100%);
  }
}
.audio-error {
  position: absolute;
  top: calc(72px + var(--safe-top));
  right: calc(16px + var(--safe-right));
  max-width: 16rem;
  margin: 0;
  padding: 0.5rem 0.8rem;
  font-size: 0.78rem;
  border-radius: var(--radius-paper);
  background: rgb(251 248 244 / 0.9);
  color: var(--ink);
  z-index: 20;
}
</style>
