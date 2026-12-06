import { synraConfig } from '@synra/theme/unocss'

import { defineConfig, presetWind4 } from 'unocss'

import { icons } from './src/app/icon-map'
import { nav } from './src/messages/nav'

// UnoCSS supplies layout utilities and the Carbon icons used by the host.
const synra = synraConfig({ preflight: 'app' })

export default defineConfig({
  ...synra,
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
