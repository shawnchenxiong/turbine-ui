<template>
  <el-tooltip
    :content="content"
    :placement="placement"
    :effect="effect"
    :show-after="showAfter"
    :enterable="enterable"
    :disabled="!overflowed"
    v-bind="$attrs"
  >
    <span
      ref="triggerRef"
      :style="{
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap',
        display: 'inline-block',
        width: '100%',
        minWidth: 0,
      }"
    >
      <slot />
    </span>
  </el-tooltip>
</template>

<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount, watch, nextTick } from 'vue'
import { useResizeObserver } from '@vueuse/core'

const props = withDefaults(defineProps<{
  content?: string
  placement?: string
  effect?: string
  showAfter?: number
  enterable?: boolean
}>(), {
  placement: 'top-start',
  effect: 'dark',
  showAfter: 300,
  enterable: false,
})

const triggerRef = ref<HTMLElement>()
const overflowed = ref(false)

const checkOverflow = () => {
  if (!triggerRef.value) return
  const el = triggerRef.value
  overflowed.value = el.scrollWidth > el.clientWidth + 1
}

let ro: ReturnType<typeof useResizeObserver> | null = null

onMounted(() => {
  nextTick(checkOverflow)
  if (triggerRef.value) {
    ro = useResizeObserver(triggerRef, checkOverflow)
  }
})

watch(() => props.content, () => nextTick(checkOverflow))

onBeforeUnmount(() => {
  ro?.stop()
})
</script>
