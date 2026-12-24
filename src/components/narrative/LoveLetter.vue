<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { storyConfig } from '../../config/story.config'
import { director } from '../../state/director'
import PrimaryButton from '../ui/PrimaryButton.vue'

const letter = storyConfig.letter
const scroller = ref<HTMLElement | null>(null)
onMounted(() => scroller.value?.focus({ preventScroll: true }))
</script>

<template>
  <div ref="scroller" class="reader" tabindex="-1" aria-label="Lá thư của Nghị">
    <article class="paper">
      <p class="greeting">{{ letter.greeting }}</p>
      <p v-for="(p, i) in letter.paragraphs" :key="i" class="para">{{ p }}</p>
      <p class="closing">{{ letter.closing }}</p>
      <p class="sign">{{ letter.signature }}</p>
    </article>
    <div class="actions">
      <PrimaryButton @click="director.advance()">{{ letter.action }}</PrimaryButton>
    </div>
  </div>
</template>

<style scoped>
.reader {
  position: absolute;
  inset: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch;
  padding: calc(84px + var(--safe-top)) 1.1rem calc(2rem + var(--safe-bottom));
  background: linear-gradient(180deg, rgb(59 42 58 / 0.18), rgb(59 42 58 / 0.38));
  outline: none;
  pointer-events: auto;
  scrollbar-color: rgb(59 42 58 / 0.3) transparent;
}
.paper {
  position: relative;
  width: min(100%, 36rem);
  margin: 0 auto;
  padding: clamp(1.6rem, 5vw, 3rem) clamp(1.4rem, 5vw, 3.2rem) clamp(1.8rem, 5vw, 3rem);
  background: var(--paper);
  border-radius: var(--radius-paper);
  box-shadow: var(--shadow-paper);
  font-family: var(--font-story);
  font-size: var(--text-letter);
  font-weight: 500;
  line-height: 1.72;
  color: var(--ink);
  transform-origin: 50% 0;
  animation: unfold 1100ms var(--ease-out) both;
}
/* nếp gấp mờ của tờ thư */
.paper::before,
.paper::after {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  height: 1px;
  background: rgb(59 42 58 / 0.06);
}
.paper::before {
  top: 33.3%;
}
.paper::after {
  top: 66.6%;
}
@keyframes unfold {
  from {
    opacity: 0;
    transform: perspective(900px) rotateX(-28deg) scaleY(0.6);
  }
  60% {
    opacity: 1;
  }
}
.greeting {
  margin: 0 0 1rem;
  font-weight: 600;
  font-size: 1.15em;
}
.para {
  margin: 0 0 1em;
}
.closing {
  margin: 1.4em 0 0.2em;
  font-style: italic;
}
.sign {
  margin: 0;
  text-align: right;
  font-family: var(--font-sign);
  font-weight: 600;
  font-size: 2em;
  color: var(--accent);
}
.actions {
  display: flex;
  justify-content: center;
  margin: 1.6rem 0 0.5rem;
  animation: unfold-btn 600ms var(--ease-out) 900ms both;
}
@keyframes unfold-btn {
  from {
    opacity: 0;
  }
}
@media (prefers-reduced-motion: reduce) {
  .paper {
    animation: fade-only 500ms ease both;
  }
  @keyframes fade-only {
    from {
      opacity: 0;
    }
  }
}
</style>
