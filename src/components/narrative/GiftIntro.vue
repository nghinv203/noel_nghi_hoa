<script setup lang="ts">
import { computed } from 'vue'
import { audio } from '../../audio/audio'
import { storyConfig } from '../../config/story.config'
import { director } from '../../state/director'
import PrimaryButton from '../ui/PrimaryButton.vue'

const cfg = storyConfig.gift
// bản 2D không có quả cầu để chạm: chỉ còn nút
const canTapGlobe = computed(() => director.state.stage !== 'fallback')
const letters = [...cfg.address]
const words = cfg.title.split(' ')
// thời điểm (ms) các lớp chữ bắt đầu hiện, nối tiếp nhau như một câu được nói ra
const T_WORDS = 450 + letters.length * 120 + 250

function open() {
  void audio.init() // cử chỉ người dùng đầu tiên: được phép bật âm thanh
  director.interact()
}
</script>

<template>
  <form class="intro" :style="{ '--t-words': `${T_WORDS}ms`, '--n-words': words.length }" @submit.prevent="open">
    <div class="top">
      <h1 class="title" :aria-label="`${cfg.address} ${cfg.title}`">
        <span class="address" aria-hidden="true">
          <span v-for="(ch, i) in letters" :key="i" class="ch" :data-ch="ch" :style="{ '--i': i }">{{ ch }}</span>
          <svg class="swash" viewBox="0 0 220 24" preserveAspectRatio="none" aria-hidden="true">
            <path d="M6 16 C 52 4, 96 24, 142 13 S 204 6, 214 11" pathLength="1" />
          </svg>
        </span>
        <span class="line" aria-hidden="true">
          <template v-for="(w, i) in words" :key="i">
            <span class="w" :style="{ '--i': i }">{{ w }}</span>{{ ' ' }}
          </template>
        </span>
      </h1>
      <p class="subtitle" lang="en">{{ cfg.subtitle }}</p>
    </div>

    <div class="bottom">
      <div class="cta">
        <PrimaryButton type="submit">{{ cfg.action }}</PrimaryButton>
      </div>
      <p v-if="canTapGlobe" class="hint">{{ cfg.tapHint }}</p>
    </div>
  </form>
</template>

<style scoped>
.intro {
  position: absolute;
  inset: 0;
  display: grid;
  grid-template-rows: auto 1fr auto;
  text-align: center;
  color: var(--snow);
  pointer-events: none; /* phần giữa để trống: chạm xuyên xuống quả cầu 3D */
}
.top,
.bottom {
  display: grid;
  justify-items: center;
  pointer-events: auto;
  padding-left: calc(1.25rem + var(--safe-left));
  padding-right: calc(1.25rem + var(--safe-right));
}
/* scrim tím đêm: chỉ đủ để chữ đọc được, không phủ quả cầu */
.top {
  padding-top: calc(64px + var(--safe-top));
  padding-bottom: 3.5rem;
  background: linear-gradient(180deg, rgb(37 28 56 / 0.78) 0%, rgb(46 36 67 / 0.5) 62%, rgb(46 36 67 / 0) 100%);
}
.bottom {
  grid-row: 3;
  padding-top: 3rem;
  padding-bottom: calc(1.6rem + var(--safe-bottom));
  background: linear-gradient(0deg, rgb(37 28 56 / 0.7) 0%, rgb(46 36 67 / 0.4) 60%, rgb(46 36 67 / 0) 100%);
}
.title {
  margin: 0;
  display: grid;
  justify-items: center;
  font-family: var(--font-story);
  font-weight: 500;
}

/* "Hoa," — chữ lớn, từng ký tự hiện ra từ một quầng sáng mềm rồi quầng sáng tan đi */
.address {
  position: relative;
  display: block;
  font-style: italic;
  font-size: clamp(4.6rem, 2.9rem + 9.5vw, 8.4rem);
  line-height: 0.95;
  letter-spacing: -0.02em;
  color: var(--pink);
  text-shadow: 0 0 36px rgb(247 201 212 / 0.45);
  padding-bottom: 0.12em;
}
.ch {
  position: relative;
  display: inline-block;
  animation: ch-in 1200ms var(--ease-out) calc(450ms + var(--i) * 120ms) both;
}
@keyframes ch-in {
  from {
    opacity: 0;
    transform: translateY(0.3em) rotate(-4deg);
  }
}
/* bản nhoè dựng sẵn bằng text-shadow, chỉ đổi độ mờ: animate filter: blur bắt máy vẽ lại chữ mỗi frame */
.ch::before {
  content: attr(data-ch);
  position: absolute;
  inset: 0;
  color: transparent;
  text-shadow: 0 0 14px rgb(255 226 234 / 0.95), 0 0 34px rgb(247 201 212 / 0.8);
  opacity: 0;
  animation: ch-glow 2200ms ease-in-out calc(450ms + var(--i) * 120ms) both;
  pointer-events: none;
}
@keyframes ch-glow {
  35% {
    opacity: 1;
  }
}
.swash {
  position: absolute;
  left: 8%;
  right: 2%;
  bottom: 0;
  width: 90%;
  height: 0.22em;
  overflow: visible;
}
.swash path {
  fill: none;
  stroke: var(--champagne);
  stroke-width: 1.6;
  stroke-linecap: round;
  vector-effect: non-scaling-stroke;
  stroke-dasharray: 1;
  stroke-dashoffset: 1;
  opacity: 0.85;
  animation: draw 1300ms var(--ease-out) calc(var(--t-words) - 200ms) forwards;
}
@keyframes draw {
  to {
    stroke-dashoffset: 0;
  }
}

/* Câu của brief: hiện theo từng từ */
.line {
  display: block;
  max-width: 18em;
  margin-top: 0.5rem;
  font-size: var(--text-title);
  line-height: 1.16;
  letter-spacing: -0.005em;
  text-wrap: balance;
}
.w {
  display: inline-block;
  animation: w-in 900ms var(--ease-out) calc(var(--t-words) + var(--i) * 60ms) both;
}
@keyframes w-in {
  from {
    opacity: 0;
    transform: translateY(10px);
  }
}
.subtitle {
  margin: 0.6rem 0 0;
  font-family: var(--font-story);
  font-style: italic;
  font-size: var(--text-en);
  color: rgb(251 248 244 / 0.72);
  animation: fade-up 900ms var(--ease-out) calc(var(--t-words) + var(--n-words) * 60ms + 250ms) both;
}

/* Nút chính + vòng sáng thở nhẹ mời chạm */
.cta {
  position: relative;
  animation: fade-up 900ms var(--ease-out) calc(var(--t-words) + var(--n-words) * 60ms + 550ms) both;
}
.cta::before {
  content: '';
  position: absolute;
  inset: -2px;
  border-radius: var(--radius-pill);
  box-shadow: 0 0 26px 5px rgb(247 201 212 / 0.5);
  opacity: 0;
  animation: breathe 3.2s ease-in-out 4s infinite; /* chỉ đổi độ mờ: không vẽ lại bóng mỗi frame */
  pointer-events: none;
}
@keyframes breathe {
  50% {
    opacity: 1;
  }
}
.hint {
  margin: 0.7rem 0 0;
  font-size: var(--text-small);
  color: rgb(251 248 244 / 0.66);
  animation: fade-up 900ms var(--ease-out) calc(var(--t-words) + var(--n-words) * 60ms + 900ms) both;
}
@keyframes fade-up {
  from {
    opacity: 0;
    transform: translateY(8px);
  }
}

/* Điện thoại xoay ngang: cả khối chữ nằm bên phải quả cầu */
@media (orientation: landscape) and (max-height: 540px) {
  .intro {
    inset: 0 0 0 auto;
    width: 54%;
    grid-template-rows: auto auto;
    align-content: center;
    background: linear-gradient(270deg, rgb(37 28 56 / 0.62) 0%, rgb(37 28 56 / 0.4) 55%, rgb(37 28 56 / 0) 100%);
  }
  .top,
  .bottom {
    grid-row: auto;
    padding: 0 calc(1.25rem + var(--safe-right)) 0 2.5rem;
    background: none;
  }
  .bottom {
    padding-top: 1.1rem;
  }
  .address {
    font-size: clamp(3.4rem, 21vh, 5.4rem);
  }
}

@media (prefers-reduced-motion: reduce) {
  .ch,
  .w,
  .subtitle,
  .cta,
  .hint {
    animation-name: fade-only;
    animation-duration: 600ms;
  }
  .cta::before,
  .ch::before {
    animation: none;
  }
  .swash path {
    animation: none;
    stroke-dashoffset: 0;
  }
  @keyframes fade-only {
    from {
      opacity: 0;
    }
  }
}
</style>
