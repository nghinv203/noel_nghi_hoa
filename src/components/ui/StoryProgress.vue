<script setup lang="ts">
import { computed } from 'vue'
import { storyConfig } from '../../config/story.config'
import { BEATS, type BeatId } from '../../state/director'

const props = defineProps<{ beat: BeatId; light?: boolean }>()
const index = computed(() => BEATS.indexOf(props.beat))
</script>

<template>
  <div
    class="progress"
    :class="{ 'progress--light': light }"
    role="progressbar"
    :aria-valuemin="1"
    :aria-valuemax="BEATS.length"
    :aria-valuenow="index + 1"
    :aria-valuetext="storyConfig.ui.progress(index + 1, BEATS.length)"
  >
    <span
      v-for="(b, i) in BEATS"
      :key="b"
      class="dot"
      :class="{ 'dot--done': i < index, 'dot--now': i === index }"
    />
  </div>
</template>

<style scoped>
.progress {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 10px 14px;
  border-radius: var(--radius-pill);
  background: rgb(251 248 244 / 0.62);
  border: 1px solid var(--ink-faint);
}
.dot {
  width: 6px;
  height: 6px;
  border-radius: var(--radius-pill);
  background: rgb(59 42 58 / 0.22);
  transition:
    width 400ms var(--ease-out),
    background-color 400ms var(--ease-out);
}
.dot--done {
  background: rgb(180 71 95 / 0.55);
}
.dot--now {
  width: 20px;
  background: var(--accent);
}
.progress--light {
  background: rgb(251 248 244 / 0.12);
  border-color: rgb(251 248 244 / 0.35);
}
.progress--light .dot {
  background: rgb(251 248 244 / 0.35);
}
.progress--light .dot--done {
  background: rgb(247 201 212 / 0.7);
}
.progress--light .dot--now {
  background: var(--pink);
}
</style>
