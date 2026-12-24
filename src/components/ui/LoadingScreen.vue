<script setup lang="ts">
import { computed } from 'vue'
import { storyConfig } from '../../config/story.config'

const props = defineProps<{ progress: number }>()
const pct = computed(() => Math.round(props.progress * 100))
</script>

<template>
  <div class="loading" role="status" aria-live="polite">
    <svg class="ornament" viewBox="0 0 120 150" width="96" height="120" aria-hidden="true">
      <defs>
        <radialGradient id="bauble" cx="38%" cy="34%" r="70%">
          <stop offset="0" stop-color="#FFF4F6" />
          <stop offset="0.45" stop-color="#F7C9D4" />
          <stop offset="1" stop-color="#D98AA2" />
        </radialGradient>
      </defs>
      <path d="M60 2v18" stroke="#B9A3B6" stroke-width="1.5" />
      <rect x="49" y="18" width="22" height="13" rx="3" fill="#E9D3A6" />
      <circle cx="60" cy="88" r="52" fill="url(#bauble)" />
      <path d="M14 80c30 12 62 12 92 0" fill="none" stroke="#FBF3E8" stroke-width="5" opacity="0.85" />
      <path d="M17 100c28 10 58 10 86 0" fill="none" stroke="#E9D3A6" stroke-width="2.5" opacity="0.9" />
      <path
        d="M60 74c-6.5-4.6-10-8.2-10-12a5.4 5.4 0 0 1 10-2.8 5.4 5.4 0 0 1 10 2.8c0 3.8-3.5 7.4-10 12z"
        fill="#B4475F"
      />
      <ellipse cx="42" cy="64" rx="9" ry="14" fill="#fff" opacity="0.45" transform="rotate(30 42 64)" />
    </svg>
    <p class="greeting">{{ storyConfig.loading.greeting }}</p>
    <p class="detail">{{ storyConfig.loading.detail }}</p>
    <div class="bar" aria-hidden="true"><span :style="{ transform: `scaleX(${progress})` }" /></div>
    <p class="pct">{{ pct }}%</p>
  </div>
</template>

<style scoped>
.loading {
  position: fixed;
  inset: 0;
  z-index: 40;
  display: grid;
  place-content: center;
  justify-items: center;
  gap: 0.35rem;
  padding: 2rem;
  text-align: center;
  background:
    radial-gradient(120% 80% at 50% 0%, #d7ccef 0%, transparent 60%),
    linear-gradient(180deg, #e3d7f3 0%, #f7dfe5 100%);
}
.ornament {
  transform-origin: 60px 2px;
  animation: swing 3.6s ease-in-out infinite;
  margin-bottom: 1rem;
  filter: drop-shadow(0 14px 18px rgb(59 42 58 / 0.18));
}
@keyframes swing {
  0%,
  100% {
    transform: rotate(-5deg);
  }
  50% {
    transform: rotate(5deg);
  }
}
.greeting {
  margin: 0;
  font-family: var(--font-story);
  font-size: var(--text-caption);
  font-weight: 500;
  color: var(--ink);
}
.detail {
  margin: 0 0 1.2rem;
  color: var(--ink-soft);
  font-size: var(--text-small);
}
.bar {
  width: min(220px, 60vw);
  height: 3px;
  border-radius: var(--radius-pill);
  background: rgb(59 42 58 / 0.12);
  overflow: hidden;
}
.bar span {
  display: block;
  height: 100%;
  background: var(--accent);
  transform-origin: left;
  transition: transform 400ms var(--ease-out);
}
.pct {
  margin: 0.5rem 0 0;
  font-size: 0.8rem;
  color: var(--ink-soft);
  font-variant-numeric: tabular-nums;
}
@media (prefers-reduced-motion: reduce) {
  .ornament {
    animation: none;
  }
}
</style>
