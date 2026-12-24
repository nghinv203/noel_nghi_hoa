<script setup lang="ts">
import { storyConfig } from '../../config/story.config'
import { director } from '../../state/director'
import PrimaryButton from '../ui/PrimaryButton.vue'

const f = storyConfig.finale
// Giữ "Hoa ❤️" trên cùng một dòng và cho emoji nhỏ lại để không lấn chữ
const title = (() => {
  const at = f.title.search(/\p{Extended_Pictographic}/u)
  if (at < 0) return { head: f.title, word: '', emoji: '' }
  const text = f.title.slice(0, at).trimEnd()
  const cut = text.lastIndexOf(' ') + 1
  return { head: text.slice(0, cut), word: text.slice(cut), emoji: f.title.slice(at) }
})()
</script>

<template>
  <div class="final">
    <h1 class="title">
      {{ title.head }}<span class="keep">{{ title.word }}<span v-if="title.emoji" class="emoji">&nbsp;{{ title.emoji }}</span></span>
    </h1>
    <p class="line">{{ f.line }}</p>
    <p class="sign" lang="en">{{ f.en }}</p>
    <div class="actions">
      <PrimaryButton autofocus @click="director.replay()">{{ storyConfig.ui.replay }}</PrimaryButton>
      <PrimaryButton variant="ghost-light" @click="director.restart()">{{ storyConfig.ui.restart }}</PrimaryButton>
    </div>
  </div>
</template>

<style scoped>
.final {
  display: grid;
  justify-items: center;
  text-align: center;
  color: var(--snow);
}
.title {
  margin: 0;
  font-family: var(--font-story);
  font-weight: 600;
  font-size: clamp(2.1rem, 1.4rem + 3.4vw, 4rem);
  line-height: 1.05;
  letter-spacing: -0.015em;
  animation: appear 1400ms var(--ease-out) both;
}
.keep {
  white-space: nowrap;
}
.emoji {
  font-size: 0.62em;
  vertical-align: 0.14em;
}
.line {
  margin: 0.8rem 0 0;
  max-width: 24em;
  font-family: var(--font-story);
  font-weight: 500;
  font-size: var(--text-en);
  line-height: 1.45;
  color: rgb(251 248 244 / 0.9);
  text-wrap: balance;
  animation: appear 1200ms var(--ease-out) 900ms both;
}
.sign {
  margin: 0.6rem 0 0;
  font-family: var(--font-sign);
  font-weight: 600;
  font-size: clamp(1.6rem, 1.3rem + 1vw, 2.1rem);
  color: var(--pink);
  animation: appear 1200ms var(--ease-out) 1.8s both;
}
.actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0.6rem;
  margin-top: 1.4rem;
  animation: appear 800ms var(--ease-out) 2.8s both;
}
@keyframes appear {
  from {
    opacity: 0;
    transform: translateY(8px);
  }
}
@media (prefers-reduced-motion: reduce) {
  .title,
  .line,
  .sign,
  .actions {
    animation-name: fade;
  }
  @keyframes fade {
    from {
      opacity: 0;
    }
  }
}
</style>
