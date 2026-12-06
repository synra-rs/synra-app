import { synraConfig } from '@synra/theme/unocss'

import { defineConfig, presetWind4 } from 'unocss'

import { icons } from './src/app/icon-map'
import { nav } from './src/messages/nav'

// UnoCSS supplies layout utilities and the Carbon icons used by the host.
const synra = synraConfig({ preflight: 'app' })

export default defineConfig({
  ...synra,
  theme: {
    font: {
      sans: 'var(--synra-font-sans)',
      mono: 'var(--synra-font-mono)'
    },
    text: {
      'xs': { fontSize: '0.75rem' },
      'sm': { fontSize: 'var(--synra-font-caption)' },
      'base': { fontSize: 'var(--synra-font-body)' },
      'md': { fontSize: '1rem' },
      'lg': { fontSize: '1.25rem' },
      'xl': { fontSize: '1.625rem' },
      '2xl': { fontSize: '2.125rem' }
    }
  },
  presets: [
    presetWind4({
      dark: 'class',
      preflights: {
        reset: true,
        theme: true
      }
    }),
    ...(synra.presets ?? [])
  ],

  /**
   * ★ **The navigation's icons, named in data rather than in markup.**
   *
   * UnoCSS extracts class names from source *text*, so a name that only ever appears as a value (`messages.nav.home`'s
   * `icon`) is invisible to it — which is exactly how `i-carbon-home` and `i-carbon-settings` came to be missing while
   * the other two icons rendered. Deriving the list from the same object the sidebar renders from means the two can
   * never disagree, and adding a page stays one edit.
   */
  safelist: [
    ...Object.values(nav).map(page => page.icon),
    icons.search
  ]
})
