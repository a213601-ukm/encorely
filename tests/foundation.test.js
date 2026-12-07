import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

/**
 * M0 foundation smoke tests: the application shell files exist, are wired together
 * correctly, and the design tokens carry the approved palette. These guard the
 * foundation while later milestones replace placeholder pages.
 */

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

describe('M0 application foundation', () => {
  it('has an App.jsx using HashRouter and the seven approved routes', () => {
    const app = readFileSync(join(root, 'src/App.jsx'), 'utf8')
    expect(app).toContain('HashRouter')
    for (const route of [
      '/',
      '/onboarding',
      '/dashboard',
      '/timeline',
      '/budget',
      '/checklist',
      '/share',
    ]) {
      expect(app).toContain(`"${route}"`)
    }
  })

  it('mounts via ReactDOM.createRoot in main.jsx', () => {
    const main = readFileSync(join(root, 'src/main.jsx'), 'utf8')
    expect(main).toContain('createRoot')
    expect(main).toContain('tokens.css')
  })

  it('configures Vite with relative base for GitHub Pages subpaths', () => {
    const config = readFileSync(join(root, 'vite.config.js'), 'utf8')
    expect(config).toContain("base: './'")
  })

  it('defines the approved core palette in tokens.css', () => {
    const tokens = readFileSync(join(root, 'src/styles/tokens.css'), 'utf8')
    for (const color of ['#15111f', '#271b38', '#a78bfa', '#ec4899', '#f5f3ff']) {
      expect(tokens.toLowerCase()).toContain(color)
    }
  })

  it('honours prefers-reduced-motion globally', () => {
    const responsive = readFileSync(join(root, 'src/styles/responsive.css'), 'utf8')
    expect(responsive).toContain('prefers-reduced-motion')
  })

  it('ships an original SVG favicon', () => {
    const favicon = readFileSync(join(root, 'public/favicon.svg'), 'utf8')
    expect(favicon).toContain('<svg')
    expect(favicon).toContain('#A78BFA')
    expect(favicon).toContain('#EC4899')
  })
})
