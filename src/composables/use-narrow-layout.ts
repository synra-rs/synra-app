import { onMounted, onUnmounted, readonly, ref } from 'vue'

export function useNarrowLayout() {
  const query = typeof window.matchMedia === 'function'
    ? window.matchMedia('(max-width: 639px), (pointer: coarse)')
    : undefined
  const narrow = ref(query?.matches ?? false)

  function apply(event: MediaQueryList | MediaQueryListEvent): void {
    narrow.value = event.matches
  }

  onMounted(() => {
    query?.addEventListener('change', apply)
  })

  onUnmounted(() => {
    query?.removeEventListener('change', apply)
  })

  return readonly(narrow)
}
