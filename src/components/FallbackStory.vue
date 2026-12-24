<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { storyConfig } from '../config/story.config'
import { director, type BeatId } from '../state/director'

/**
 * Bản minh hoạ 2D khi thiết bị không có WebGL: cùng câu chuyện, cùng nội dung,
 * cùng các nút; chỉ thay nền 3D bằng tranh SVG + tuyết CSS.
 */
const s = director.state
let timers: number[] = []
const later = (fn: () => void, ms: number) => timers.push(window.setTimeout(fn, ms))

function enter(beat: BeatId) {
  timers.forEach(clearTimeout)
  timers = []
  switch (beat) {
    case 'gift':
      director.setPhase('await')
      break
    case 'letter':
      later(() => director.setPhase('await'), 900)
      break
    case 'crystal':
      later(() => director.setPhase('await'), 1400)
      break
    case 'finale':
      later(() => director.setPhase('end'), 1600)
      break
    default:
      later(() => director.setPhase('caption'), 800)
      later(() => director.setPhase('ready'), 3200)
  }
}

function interact() {
  director.setPhase('cinematic')
  if (s.beat === 'gift') later(() => director.advance(true), 900)
  else later(() => director.setPhase('reading'), 700)
}

let offBeat: () => void
let offInteract: () => void
onMounted(() => {
  offBeat = director.onBeat(enter)
  offInteract = director.onInteract(interact)
  director.setLoadProgress(1)
  director.setStage('fallback')
  director.start()
})
onBeforeUnmount(() => {
  timers.forEach(clearTimeout)
  offBeat?.()
  offInteract?.()
})

const flakes = Array.from({ length: 42 }, (_, i) => ({
  left: (i * 37) % 100,
  delay: -((i * 1.7) % 12),
  dur: 9 + ((i * 2.3) % 7),
  size: 3 + ((i * 7) % 5),
}))
const night = computed(() => s.beat === 'finale' || s.beat === 'gift')
// Màn ngang: giữ trọn minh hoạ (meet) thay vì cắt mất phần trên (slice)
const landscapeQuery = window.matchMedia('(min-aspect-ratio: 1/1)')
const landscape = ref(landscapeQuery.matches)
const onAspect = (e: MediaQueryListEvent) => (landscape.value = e.matches)
landscapeQuery.addEventListener('change', onAspect)
onBeforeUnmount(() => landscapeQuery.removeEventListener('change', onAspect))
const opened = computed(() => s.beat !== 'gift' || s.phase === 'cinematic')
</script>

<template>
  <div class="fallback" :class="{ night, [`beat-${s.beat}`]: true }" role="img" :aria-label="storyConfig.ui.fallbackNote">
    <div class="ground" aria-hidden="true" />
    <svg class="scene" viewBox="0 0 400 700" :preserveAspectRatio="landscape ? 'xMidYMax meet' : 'xMidYMax slice'" aria-hidden="true">
      <defs>
        <radialGradient id="fb-heart" cx="40%" cy="35%" r="70%">
          <stop offset="0" stop-color="#FFF1F5" />
          <stop offset="0.5" stop-color="#F7B6C8" />
          <stop offset="1" stop-color="#D9718E" />
        </radialGradient>
        <radialGradient id="fb-glow">
          <stop offset="0" stop-color="#FFE3EB" stop-opacity="0.9" />
          <stop offset="1" stop-color="#FFE3EB" stop-opacity="0" />
        </radialGradient>
      </defs>
      <!-- đồi xa -->
      <path class="hill-far" d="M-20 470 Q60 410 150 455 T330 440 T430 460 V700 H-20Z" fill="#EFE6F4" />
      <path class="hill-near" d="M-20 520 Q90 470 200 505 T430 495 V700 H-20Z" fill="#F7F1F6" />
      <!-- rừng thông nhỏ -->
      <g fill="#3B6B5C">
        <path d="M30 505 l18 -48 l18 48z" /><path d="M70 500 l14 -38 l14 38z" />
        <path d="M318 500 l16 -44 l16 44z" /><path d="M352 508 l18 -50 l18 50z" />
      </g>
      <g fill="#FBF8FB">
        <path d="M42 475 l6 -16 l6 16z" /><path d="M80 474 l4 -11 l4 11z" />
        <path d="M328 470 l6 -14 l6 14z" /><path d="M364 474 l6 -15 l6 15z" />
      </g>
      <!-- nhà nhỏ -->
      <g transform="translate(40 520)">
        <rect width="54" height="38" fill="#F6E3D3" /><path d="M-6 0 L27 -26 L60 0z" fill="#C98F8F" />
        <rect x="8" y="12" width="10" height="10" fill="#FFC77A" /><rect x="36" y="12" width="10" height="10" fill="#FFC77A" />
      </g>
      <g transform="translate(300 515)">
        <rect width="58" height="40" fill="#E6DDF5" /><path d="M-6 0 L29 -28 L64 0z" fill="#8E7CB8" />
        <rect x="22" y="14" width="12" height="12" fill="#FFC77A" />
      </g>
      <!-- cây thông lớn -->
      <g v-if="s.beat !== 'gift'" class="tree">
        <rect x="192" y="560" width="16" height="24" fill="#B98563" />
        <path d="M200 330 L262 470 H138z" fill="#2F5D50" />
        <path d="M200 380 L282 530 H118z" fill="#3E7465" />
        <path d="M200 440 L300 575 H100z" fill="#2F5D50" />
        <g class="lights">
          <circle v-for="i in 18" :key="i" :cx="200 + Math.sin(i * 1.7) * (18 + i * 4.2)" :cy="372 + i * 10.5" r="3.2" :fill="['#FFE4B0', '#FFC2D1', '#D9CCFF'][i % 3]" :style="{ animationDelay: `${i * 0.13}s` }" />
        </g>
        <path d="M200 312 l6 13 h14 l-11 8 l4 14 l-13 -8 l-13 8 l4 -14 l-11 -8 h14z" fill="#E2C27D" />
      </g>
      <!-- hai bạn nhỏ -->
      <g v-if="s.beat !== 'gift'" class="friends" transform="translate(200 640)">
        <g transform="translate(-34 0)">
          <ellipse cy="-22" rx="18" ry="22" fill="#D7A47E" /><circle cy="-54" r="17" fill="#D7A47E" />
          <circle cx="-12" cy="-68" r="6" fill="#D7A47E" /><circle cx="12" cy="-68" r="6" fill="#D7A47E" />
          <ellipse cy="-49" rx="7" ry="5" fill="#F6E3CC" /><circle cx="-6" cy="-57" r="2" fill="#2B1F2A" /><circle cx="6" cy="-57" r="2" fill="#2B1F2A" />
          <rect x="-15" y="-40" width="30" height="7" rx="3.5" fill="#C9566F" />
        </g>
        <g transform="translate(32 0)">
          <ellipse cy="-20" rx="16" ry="20" fill="#FBF6F4" /><circle cy="-50" r="16" fill="#FBF6F4" />
          <ellipse cx="-6" cy="-80" rx="5" ry="15" fill="#FBF6F4" /><ellipse cx="6" cy="-80" rx="5" ry="15" fill="#FBF6F4" />
          <ellipse cx="-6" cy="-80" rx="2.5" ry="11" fill="#F7C9D4" /><ellipse cx="6" cy="-80" rx="2.5" ry="11" fill="#F7C9D4" />
          <circle cx="-5" cy="-52" r="2" fill="#2B1F2A" /><circle cx="5" cy="-52" r="2" fill="#2B1F2A" />
          <circle cx="-10" cy="-46" r="3" fill="#F49AB2" opacity="0.6" /><circle cx="10" cy="-46" r="3" fill="#F49AB2" opacity="0.6" />
          <rect x="-13" y="-37" width="26" height="6" rx="3" fill="#B9A3E3" />
        </g>
        <path v-if="s.beat === 'confession' && s.phase !== 'cinematic'" class="small-heart" d="M0 -60 c-6 -5 -11 -8 -11 -13 a5 5 0 0 1 11 -2 a5 5 0 0 1 11 2 c0 5 -5 8 -11 13z" fill="#FF9DB8" />
      </g>
      <!-- hộp quà -->
      <g v-if="s.beat === 'gift'" class="gift" :class="{ opened }" transform="translate(200 470)">
        <circle r="120" fill="url(#fb-glow)" class="gift-glow" />
        <rect x="-60" y="-20" width="120" height="96" rx="6" fill="#F4B9C8" />
        <rect x="-10" y="-20" width="20" height="96" fill="#E2C27D" />
        <g class="lid"><rect x="-66" y="-44" width="132" height="26" rx="5" fill="#F4B9C8" /><rect x="-10" y="-44" width="20" height="26" fill="#E2C27D" />
          <path d="M0 -44 c-30 -30 -48 -6 -20 2z M0 -44 c30 -30 48 -6 20 2z" fill="#E2C27D" /></g>
      </g>
      <!-- phong thư -->
      <g v-if="s.beat === 'letter'" transform="translate(200 360)"><g class="float">
        <rect x="-70" y="-45" width="140" height="90" rx="4" fill="#F6EBDD" stroke="#E2C27D" />
        <path d="M-70 -45 L0 10 L70 -45" fill="none" stroke="#E2C27D" />
        <circle cy="8" r="12" fill="#C9566F" />
      </g></g>
      <!-- trái tim pha lê -->
      <g v-if="s.beat === 'crystal' || s.beat === 'finale'" :transform="night ? 'translate(200 270)' : 'translate(200 330)'"><g class="float">
        <circle r="90" fill="url(#fb-glow)" />
        <path d="M0 40 C-46 8 -60 -18 -40 -38 C-22 -54 -4 -42 0 -28 C4 -42 22 -54 40 -38 C60 -18 46 8 0 40z" fill="url(#fb-heart)" opacity="0.92" />
        <path d="M-30 -30 C-24 -40 -12 -40 -8 -32" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round" opacity="0.7" />
      </g></g>
    </svg>
    <div class="snow" aria-hidden="true">
      <span v-for="(f, i) in flakes" :key="i" :style="{ left: `${f.left}%`, width: `${f.size}px`, height: `${f.size}px`, animationDelay: `${f.delay}s`, animationDuration: `${f.dur}s` }" />
    </div>
    <p class="note">{{ storyConfig.ui.fallbackNote }}</p>
  </div>
</template>

<style scoped>
.fallback {
  position: absolute;
  inset: 0;
  overflow: hidden;
  background: linear-gradient(180deg, #a9c3ec 0%, #d3c3ee 45%, #fbd8df 75%, #fbf6f6 100%);
  transition: background 1.5s ease;
}
.fallback.night {
  background: linear-gradient(180deg, #3a3a72 0%, #6e6299 45%, #c79cc6 78%, #e7dcef 100%);
}
/* Mặt tuyết nối tiếp mặt đất của SVG xuống dưới khu chữ */
.ground {
  position: absolute;
  inset: 63.5% 0 0;
  background: #f7f1f6;
}
@media (min-aspect-ratio: 1/1) {
  /* SVG "meet" để trống hai bên: kéo đồi xa + mặt tuyết ra hết bề ngang */
  .ground {
    inset: 43% 0 0;
    background: linear-gradient(180deg, #efe6f4 0%, #efe6f4 18%, #f7f1f6 26%);
  }
}
/* Trang đầu: giờ xanh, đồi và mặt tuyết nhuộm tím để hợp chữ sáng và nền chữ tối */
.beat-gift .hill-far {
  fill: #6e6496;
}
.beat-gift .hill-near {
  fill: #857aa6;
}
.beat-gift .ground {
  background: #857aa6;
}
@media (min-aspect-ratio: 1/1) {
  /* màn ngang: mặt đất lộ tới chân trời → bắt đầu bằng đúng màu trời để không có vạch cứng */
  .beat-gift .ground {
    background: linear-gradient(180deg, #6e6299 0%, #857aa6 22%);
  }
}
/* Minh hoạ chỉ chiếm phần trên; phần đáy là khu chữ (nền tuyết của gradient nối tiếp mặt đất) */
.scene {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 64%;
}
@media (min-aspect-ratio: 1/1) {
  /* minh hoạ đúng tỉ lệ ở giữa, hai mép mờ dần vào dải tuyết trải ngang */
  .scene {
    left: 50%;
    width: auto;
    aspect-ratio: 400 / 700;
    transform: translateX(-50%);
    mask-image: linear-gradient(90deg, transparent, #000 22%, #000 78%, transparent);
  }
}
.lights circle {
  animation: twinkle 2.4s ease-in-out infinite;
}
@keyframes twinkle {
  50% {
    opacity: 0.35;
  }
}
.float {
  animation: float 4s ease-in-out infinite;
}
@keyframes float {
  50% {
    transform: translate(0, -8px);
  }
}
.gift .lid {
  transition: transform 700ms var(--ease-out);
}
.gift.opened .lid {
  transform: translate(40px, -60px) rotate(25deg);
}
.gift-glow {
  opacity: 0.4;
  transition: opacity 700ms ease;
}
.gift.opened .gift-glow {
  opacity: 1;
}
.snow span {
  position: absolute;
  top: -10px;
  border-radius: 50%;
  background: #fff;
  opacity: 0.85;
  animation: fall linear infinite;
}
@keyframes fall {
  to {
    transform: translate(30px, 105vh);
  }
}
.note {
  position: absolute;
  top: calc(76px + var(--safe-top));
  left: 50%;
  transform: translateX(-50%);
  width: min(92%, 28rem);
  margin: 0;
  font-size: 0.8rem;
  text-align: center;
  color: var(--ink-soft);
}
.night .note {
  display: none;
}
@media (prefers-reduced-motion: reduce) {
  .snow span,
  .float,
  .lights circle {
    animation: none;
  }
  .snow {
    display: none;
  }
}
</style>
