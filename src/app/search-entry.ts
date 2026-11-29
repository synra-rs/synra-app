import type { InjectionKey } from 'vue'

export const openSearchKey: InjectionKey<(trigger?: HTMLElement) => void> = Symbol('openSearch')
