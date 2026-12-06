import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, join, relative } from 'node:path'
import { failures, here, notes, sources } from './common'

export async function checkPageButtons(): Promise<void> {
  const require = createRequire(import.meta.url)
  const entry = require.resolve('@synra/theme/ui.css')
  const [main, palette, controls] = await Promise.all([
    readFile(join(here, 'src', 'main.ts'), 'utf8'),
    readFile(join(dirname(entry), 'palette.css'), 'utf8'),
    readFile(join(dirname(entry), 'controls.css'), 'utf8')
  ])
  const sharedTargets = /@media\s*\((?:any-)?pointer:\s*coarse\)[\s\S]*?--synra-control-height:/.test(palette)
    && controls.includes('min-block-size: var(--synra-control-height)')
  if (!main.includes('import \'@synra/theme/ui.css\'') || !sharedTargets)
    failures.push({ check: 'page-buttons', detail: 'The host must load the shared controls with adaptive pointer targets' })
  notes.push('page-buttons: shared theme supplies adaptive control targets')
}

export async function checkMobileViewport(): Promise<void> {
  const html = await readFile(join(here, 'index.html'), 'utf8')
  const viewport = /<meta\s+name="viewport"[^>]*>/i.exec(html)?.[0] ?? ''
  if (!/width=device-width/i.test(viewport) || !/user-scalable\s*=\s*no/i.test(viewport)
    || !/maximum-scale\s*=\s*1(?:\.0+)?[,\s"]/i.test(viewport)
    || !/viewport-fit=cover/i.test(viewport)) {
    failures.push({ check: 'mobile-viewport', detail: 'The mobile viewport must support the native canvas and safe areas' })
  }
  notes.push('mobile-viewport: native zoom and safe-area behavior')
}

export async function checkTerminalTouchPath(): Promise<void> {
  const app = await readFile(join(here, 'src', 'App.vue'), 'utf8')
  const terminalCss = await readFile(join(here, 'src', 'debug', 'console.css'), 'utf8')
  const hasVerticalPan = /\.debug-term[\s\S]*?touch-action:\s*pan-y\s*;/.test(terminalCss)
  const hasMomentumScroll = /-webkit-overflow-scrolling:\s*touch/.test(terminalCss)
  const hasControlledOverscroll = /overscroll-behavior-y:\s*contain/.test(terminalCss)
  if (/touchmove/.test(app) || !hasVerticalPan || !hasMomentumScroll || !hasControlledOverscroll)
    failures.push({ check: 'terminal-touch-path', detail: 'The terminal must keep single-finger vertical scrolling independent from parent touchmove handlers' })
  notes.push('terminal-touch-path: viewport pan and momentum scrolling stay local to the terminal')
}

export async function checkDevServerContract(): Promise<void> {
  const tauri = JSON.parse(await readFile(join(here, 'src-tauri', 'tauri.conf.json'), 'utf8')) as { build?: { devUrl?: string } }
  const devUrl = tauri.build?.devUrl
  const port = devUrl
    ? new URL(devUrl).port
    : ''
  const vite = await readFile(join(here, 'vite.config.ts'), 'utf8')
  if (!port || !new RegExp(`port:\\s*${port}\\b`).test(vite) || !/strictPort:\s*true/.test(vite))
    failures.push({ check: 'dev-server-contract', detail: 'Tauri devUrl and Vite strict port must remain aligned' })
  notes.push(`dev-server-contract: Tauri devUrl and Vite stay on localhost:${port || 'unknown'}`)
}

export async function checkDialogNames(): Promise<void> {
  let counted = 0
  for (const file of await sources(join(here, 'src'))) {
    if (!file.endsWith('.vue'))
      continue
    const text = await readFile(file, 'utf8')
    for (const match of text.matchAll(/<(AppDialog|dialog|section)\b(?:"[^"]*"|'[^']*'|[^>"'])*>/g)) {
      const tag = match[0]
      if (match[1] === 'section' && !tag.includes('role="dialog"'))
        continue
      counted += 1
      if (!(/\s:?(?:aria-label(?:ledby)?|title)=/.test(tag))) {
        const line = text.slice(0, match.index).split('\n').length
        failures.push({ check: 'dialog-names', detail: `${relative(here, file)}:${line} opens an unnamed dialog` })
      }
    }
  }
  notes.push(`dialog-names: ${counted.toString()} dialogs are named`)
}

export async function checkControlNames(): Promise<void> {
  const files = await sources(join(here, 'src'))
  const controls = [
    { tag: 'select', pattern: /<select\b(?:"[^"]*"|'[^']*'|[^>"'])*>/g },
    { tag: 'input', pattern: /<input\b(?:"[^"]*"|'[^']*'|[^>"'])*>/g },
    { tag: 'textarea', pattern: /<textarea\b(?:"[^"]*"|'[^']*'|[^>"'])*>/g }
  ] as const
  const counts: string[] = []
  for (const { tag, pattern } of controls) {
    let counted = 0
    for (const file of files) {
      if (!file.endsWith('.vue'))
        continue
      const text = await readFile(file, 'utf8')
      for (const match of text.matchAll(pattern)) {
        if (/type="hidden"/.test(match[0]))
          continue
        counted += 1
        if (/\s:?(?:aria-label(?:ledby)?|id)=/.test(match[0]))
          continue
        // Named by containment: something between the control and the nearest `<label>` opening tag.
        const before = text.slice(0, match.index)
        const openedLabel = before.lastIndexOf('<label')
        const closedLabel = before.lastIndexOf('</label>')
        if (openedLabel > closedLabel)
          continue
        const line = before.split('\n').length
        failures.push({
          check: 'control-names',
          detail: `${relative(here, file)}:${line.toString()} draws an \`${tag}\` with no \`aria-label\`, no \`id\` and no enclosing label`
        })
      }
    }
    counts.push(`${counted.toString()} ${tag}`)
  }
  notes.push(`control-names: ${counts.join(', ')} are named`)
}

export async function checkTouchBreakpoints(): Promise<void> {
  for (const file of await sources(join(here, 'src'))) {
    if (!file.endsWith('.vue'))
      continue
    const text = await readFile(file, 'utf8')
    if (/@media[^{}]*pointer:\\s*coarse[^{}]*max-width|@media[^{}]*max-width[^{}]*pointer:\\s*coarse/.test(text))
      failures.push({ check: 'touch-breakpoints', detail: `${relative(here, file)} must select touch targets by input capability alone` })
  }
  notes.push('touch-breakpoints: touch targets are independent of viewport width')
}

export async function checkCornerLadder(): Promise<void> {
  const files = await sources(join(here, 'src'))
  let counted = 0
  for (const file of files) {
    if (!file.endsWith('.vue'))
      continue
    const text = await readFile(file, 'utf8')
    // ★ Comments are stripped first: this rule is about the class the browser gets, and a note that says "not bare
    //   `rounded`" is the opposite of a violation. The strip keeps newlines so positions still map to the file.
    const code = text
      .replace(/<!--[\s\S]*?-->/g, comment => comment.replace(/[^\n]/g, ' '))
      .replace(/\/\*[\s\S]*?\*\//g, comment => comment.replace(/[^\n]/g, ' '))
      .replace(/\/\/[^\n]*/g, comment => comment.replace(/[^\n]/g, ' '))
    for (const match of code.matchAll(/\brounded(?![-:\w])|\brounded-(?:sm|md|lg|xl|2xl|3xl|none)\b/g)) {
      counted += 1
      const line = code.slice(0, match.index).split('\n').length
      failures.push({
        check: 'corner-ladder',
        detail: `${relative(here, file)}:${line.toString()} uses \`${match[0]}\`, which is not on the ladder — use rounded-control, rounded-surface or rounded-pill`
      })
    }
  }
  notes.push(
    counted === 0
      ? 'corner-ladder: every corner comes from the ladder'
      : `corner-ladder: ${counted.toString()} corner(s) off the ladder`
  )
}

export async function checkNativeButtons(): Promise<void> {
  const files = await sources(join(here, 'src'))
  let counted = 0
  for (const file of files) {
    if (!file.endsWith('.vue'))
      continue
    const text = await readFile(file, 'utf8')
    const code = text.replace(/<!--[\s\S]*?-->/g, comment => comment.replace(/[^\n]/g, ' '))
    // ★ No character cap and no `?>`: the tag ends at the first `>` outside a quoted value. The first version was
    //   `/[\s\S]{0,800}?>/`, which cuts at 800 characters — the longest tag in the tree is 505, so it holds today and
    //   would fail silently tomorrow — and stops at a `>` inside an attribute, the same mistake `dialog-names` and
    //   `control-names` each had (16.155, 16.156).
    for (const match of code.matchAll(/<button\b(?:"[^"]*"|'[^']*'|[^>"'])*>/g)) {
      counted += 1
      if (/\bsynra-button\b/.test(match[0]) || /\bsearch-palette-option\b/.test(match[0]))
        continue
      const noBorder = /border-0|border-none/.test(match[0])
      const noFill = /bg-transparent/.test(match[0])
      if (!noBorder || !noFill) {
        const line = code.slice(0, match.index).split('\n').length
        const missing = [!noBorder && '`border-0`', !noFill && '`bg-transparent`'].filter(Boolean).join(' and ')
        failures.push({
          check: 'native-buttons',
          detail: `${relative(here, file)}:${line.toString()} draws a native \`<button>\` without ${missing} — the user agent's tile and frame show through`
        })
      }
    }
  }
  notes.push(`native-buttons: ${counted.toString()} native \`<button>\`${counted === 1
    ? ''
    : 's'} use shared or explicit styles`)
}

export async function checkFocusableNames(): Promise<void> {
  const files = await sources(join(here, 'src'))
  const regionTags = new Set(['section', 'main', 'aside', 'nav'])
  let counted = 0
  for (const file of files) {
    if (!file.endsWith('.vue'))
      continue
    const text = await readFile(file, 'utf8')
    // Quotes first, then the tag end — an attribute value may hold `>`.
    for (const match of text.matchAll(/<(section|main|aside|nav|div|span)\b(?:"[^"]*"|'[^']*'|[^>"'])*>/g)) {
      const tag = match[0]
      const index = /tabindex="(\d+)"/.exec(tag)
      if (!index)
        continue
      // `-1` is a script target, not a tab stop; its own text is its name.
      if (Number(index[1]) < 0)
        continue
      const isRegion = regionTags.has(match[1]!) || /:?role=/.test(tag)
      if (!isRegion)
        continue
      counted += 1
      // `aria-label` also covers `aria-labelledby`: the shorter pattern is a prefix of the longer one.
      if (!/aria-label/.test(tag)) {
        const line = text.slice(0, match.index).split('\n').length
        failures.push({
          check: 'focusable-names',
          detail: `${relative(here, file)}:${line.toString()} makes a region focusable with no \`aria-label\` or \`aria-labelledby\` — a screen reader announces its entire contents`
        })
      }
    }
  }
  notes.push(`focusable-names: ${counted.toString()} focusable region(s) are named`)
}
