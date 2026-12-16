import { defineStore } from 'pinia'
import { shallowRef } from 'vue'

const STORAGE_KEY = 'synra.favoritePlugins'

function readFavorites(): string[] {
  try {
    const items: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '[]')
    if (!Array.isArray(items))
      return []
    const ids = items.filter((item): item is string => typeof item === 'string' && !!item)
    return Array.from(new Set(ids))
  }
  catch {
    return []
  }
}

export const useFavoritePluginsStore = defineStore('favoritePlugins', () => {
  const ids = shallowRef(readFavorites())

  function save(next: string[]): void {
    ids.value = next
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(ids.value))
    }
    catch {
      // The current window still keeps the choice if persistent storage is unavailable.
    }
  }

  function remove(id: string): boolean {
    if (!ids.value.includes(id))
      return false
    save(ids.value.filter(item => item !== id))
    return true
  }

  function toggle(id: string): void {
    if (!remove(id))
      save([...ids.value, id])
  }

  return { ids, remove, toggle }
})
