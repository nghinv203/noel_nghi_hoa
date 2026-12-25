<script setup lang="ts">
import { storyConfig } from '../../config/story.config'
import { director } from '../../state/director'
import PrimaryButton from '../ui/PrimaryButton.vue'

const secret = storyConfig.secret
</script>

<template>
  <div class="secret">
    <article class="note" aria-labelledby="secret-title">
      <h2 id="secret-title" class="title">{{ secret.title }}</h2>
      <p v-for="(p, i) in secret.paragraphs" :key="i" class="para">{{ p }}</p>
      <p class="sign">{{ secret.signature }}</p>
    </article>
    <PrimaryButton autofocus @click="director.advance()">{{ storyConfig.ui.continue }}</PrimaryButton>
  </div>
</template>

<style scoped>
.secret {
  display: grid;
  justify-items: center;
  gap: 1.1rem;
}
.note {
  position: relative;
  width: min(100%, 26rem);
  padding: 1.6rem 1.6rem 1.2rem;
  background: var(--paper);
  border-radius: var(--radius-paper);
  box-shadow: var(--shadow-paper);
  font-family: var(--font-story);
  font-size: var(--text-letter);
  font-weight: 500;
  line-height: 1.65;
  text-align: left;
  transform-origin: 50% 100%;
  animation: open 1200ms var(--ease-out) both;
}
/* nếp gấp giữa của mảnh giấy nhỏ */
.note::after {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  top: 50%;
  height: 1px;
  background: rgb(59 42 58 / 0.07);
}
@keyframes open {
  0% {
    opacity: 0;
    transform: perspective(700px) rotateX(70deg) scale(0.7);
  }
  55% {
    opacity: 1;
  }
}
.title {
  margin: 0 0 0.5rem;
  font-size: 0.8rem;
  font-family: var(--font-ui);
  font-weight: 500;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--accent);
}
.para {
  margin: 0 0 0.8em;
}
.sign {
  margin: 0;
  text-align: right;
  font-family: var(--font-sign);
  font-weight: 600;
  font-size: 1.8em;
  color: var(--accent);
}
/* Điện thoại xoay ngang: tờ giấy thấp hơn màn hình và cuộn được, nút luôn nằm trong tầm mắt */
@media (orientation: landscape) and (max-height: 540px) {
  .secret {
    gap: 0.7rem;
  }
  .note {
    max-height: calc(100dvh - 48px - 0.7rem - 2.4rem - var(--safe-top) - var(--safe-bottom));
    padding: 1.1rem 1.3rem 0.8rem;
    overflow-y: auto;
    overscroll-behavior: contain;
    pointer-events: auto;
    font-size: 1.05rem;
    line-height: 1.5;
  }
  .note::after {
    display: none;
  }
}
@media (prefers-reduced-motion: reduce) {
  .note {
    animation: fade 400ms ease both;
  }
  @keyframes fade {
    from {
      opacity: 0;
    }
  }
}
</style>
