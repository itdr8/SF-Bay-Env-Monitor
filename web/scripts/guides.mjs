import { readFileSync } from 'node:fs'
import { reports } from './reports.mjs'

// Generate the public HTML and the sitemap from the same list in dev and build.
// No client rendering, Pages rewrite or Function is required on these routes.
function resources() {
  const files = reports()
  for (const [family, folder, fonts] of [
    ['inter', '@fontsource-variable/inter', ['wght-normal']],
    ['newsreader', '@fontsource-variable/newsreader', ['wght-normal', 'wght-italic']],
    ['ibm-plex-mono', '@fontsource/ibm-plex-mono', ['500-normal']],
  ]) {
    const base = 'node_modules/' + folder + '/'
    files.set('/fonts/' + family + '-license.txt', readFileSync(base + 'LICENSE'))
    for (const font of fonts) {
      const name = family + '-latin-' + font + '.woff2'
      files.set('/fonts/' + name, readFileSync(base + 'files/' + name))
    }
  }
  return files
}
export function guides() {
  return {
    name: 'atlas-guides',
    configureServer(server) {
      const files = resources()
      server.middlewares.use((req, res, next) => {
        const path = req.url.split('?')[0]
        if (!files.has(path)) return next()
        res.setHeader(
          'Content-Type',
          path.endsWith('.xml')
            ? 'application/xml'
            : path.endsWith('.woff2')
              ? 'font/woff2'
              : path.endsWith('.txt')
                ? 'text/plain'
                : 'text/html; charset=utf-8',
        )
        res.end(files.get(path))
      })
    },
    generateBundle() {
      for (const [path, source] of resources()) {
        this.emitFile({
          type: 'asset',
          fileName: path.slice(1) + (path.endsWith('/') ? 'index.html' : ''),
          source,
        })
      }
    },
  }
}
