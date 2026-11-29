import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const lockfile = readFileSync(new URL('../src-tauri/Cargo.lock', import.meta.url), 'utf8')
const rustVersions = [
  ...lockfile.matchAll(/^\[\[package\]\]\r?\nname = "tauri"\r?\nversion = "([^"]+)"/gm)
]
const rustVersion = rustVersions[0]?.[1]
if (rustVersions.length !== 1 || !rustVersion)
  throw new Error('Expected one locked tauri crate in src-tauri/Cargo.lock')

const minor = (version: string): string => version.split('.').slice(0, 2).join('.')
for (const importer of ['synra-app', '@tauri-apps/plugin-autostart', '@tauri-apps/plugin-dialog']) {
  const resolveFrom = importer === 'synra-app'
    ? require
    : createRequire(require.resolve(importer))
  const { version } = resolveFrom('@tauri-apps/api/package.json') as { version: string }
  if (minor(version) !== minor(rustVersion))
    throw new Error(`${importer} resolves @tauri-apps/api ${version}, but Cargo.lock pins tauri ${rustVersion}. Match the major and minor versions.`)
}

console.log(`Tauri API versions agree with Rust tauri ${rustVersion}`)
