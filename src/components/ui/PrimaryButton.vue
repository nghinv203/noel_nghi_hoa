<script setup lang="ts">
import { onMounted, ref } from 'vue'

const props = withDefaults(defineProps<{ variant?: 'primary' | 'quiet' | 'ghost-light'; autofocus?: boolean; type?: 'button' | 'submit' }>(), {
  variant: 'primary',
  autofocus: false,
  type: 'button',
})
defineEmits<{ click: [MouseEvent] }>()

const el = ref<HTMLButtonElement | null>(null)
onMounted(() => {
  if (props.autofocus) el.value?.focus({ preventScroll: true })
})
</script>

<template>
  <button ref="el" :type="type" class="btn" :class="`btn--${variant}`" @click="$emit('click', $event)">
    <slot />
  </button>
</template>

<style scoped>
.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  min-height: 48px;
  padding: 0 1.6rem;
  border-radius: var(--radius-pill);
  border: 1px solid transparent;
  font-family: var(--font-ui);
  font-weight: 500;
  font-size: var(--text-ui);
  letter-spacing: 0.005em;
  cursor: pointer;
  transition:
    transform 220ms var(--ease-out),
    background-color var(--dur-press) var(--ease-out),
    box-shadow var(--dur-press) var(--ease-out);
  -webkit-user-select: none;
  user-select: none;
}
.btn:active {
  transform: scale(0.97);
}
.btn--primary {
  background: var(--accent);
  color: var(--on-accent);
  /* bóng khuếch tán rộng + viền sáng mảnh phía trên: nút "nổi" mềm thay vì dán phẳng */
  box-shadow:
    inset 0 1px 0 rgb(255 255 255 / 0.18),
    0 12px 28px -12px rgb(180 71 95 / 0.5),
    0 2px 6px -2px rgb(180 71 95 / 0.25);
}
.btn--primary:active {
  background: var(--accent-press);
}
.btn--quiet {
  background: rgb(251 248 244 / 0.7);
  color: var(--ink);
  border-color: var(--ink-faint);
}
.btn--ghost-light {
  background: rgb(251 248 244 / 0.12);
  color: var(--snow);
  border-color: rgb(251 248 244 / 0.45);
}
@media (hover: hover) {
  .btn:hover:not(:active) {
    transform: translateY(-2px);
  }
  .btn--primary:hover {
    background: var(--accent-press);
    box-shadow:
      inset 0 1px 0 rgb(255 255 255 / 0.22),
      0 18px 32px -12px rgb(180 71 95 / 0.6),
      0 3px 8px -2px rgb(180 71 95 / 0.3);
  }
  .btn--quiet:hover {
    background: rgb(251 248 244 / 0.95);
  }
  .btn--ghost-light:hover {
    background: rgb(251 248 244 / 0.22);
  }
}
@media (prefers-reduced-motion: reduce) {
  .btn:hover:not(:active) {
    transform: none;
  }
}
</style>
