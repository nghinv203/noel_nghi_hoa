<script setup lang="ts">
import { computed } from 'vue'
import type { Caption } from '../../config/story.config'

const props = defineProps<{ caption: Caption }>()
// lời kể hiện theo từng từ, như đang được nói ra; bản đầy đủ nằm trong .sr-only cho trình đọc màn hình
const words = computed(() => props.caption.line.split(' '))
const enDelay = computed(() => `${500 + words.value.length * 70}ms`)
</script>

<template>
  <div class="story" aria-live="polite">
    <p class="line">
      <span class="sr-only">{{ caption.line }}</span>
      <span aria-hidden="true">
        <template v-for="(w, i) in words" :key="i">
          <span class="w" :style="{ '--i': i }">{{ w }}</span>{{ ' ' }}
        </template>
      </span>
    </p>
    <p v-if="caption.en" class="en" lang="en" :style="{ animationDelay: enDelay }">{{ caption.en }}</p>
  </div>
</template>

<style scoped>
.story {
  text-align: center;
}
.line {
  margin: 0 auto;
  max-width: 24em;
  font-family: var(--font-story);
  font-weight: 500;
  font-size: var(--text-caption);
  line-height: 1.24;
  letter-spacing: -0.005em;
  text-wrap: balance;
}
.w {
  display: inline-block;
  animation: word-in 900ms var(--ease-out) calc(120ms + var(--i) * 70ms) both;
}
@keyframes word-in {
  from {
    opacity: 0;
    transform: translateY(9px);
    filter: blur(6px);
  }
}
.en {
  margin: 0.55rem 0 0;
  font-family: var(--font-story);
  font-style: italic;
  font-size: var(--text-en);
  color: var(--ink-soft);
  animation: appear 900ms var(--ease-out) both;
}
@keyframes appear {
  from {
    opacity: 0;
    transform: translateY(8px);
  }
}
@media (prefers-reduced-motion: reduce) {
  .w,
  .en {
    animation-name: appear-still;
  }
  @keyframes appear-still {
    from {
      opacity: 0;
    }
  }
}
</style>
