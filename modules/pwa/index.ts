import { createHash } from 'node:crypto'
import { glob, readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { defineNuxtModule } from 'nuxt/kit'

const local = (path: string) => fileURLToPath(new URL(path, import.meta.url))

/** Rende l'app installabile e utilizzabile offline dal browser. Non serve all'APK, che ha già i file inclusi. */
export default defineNuxtModule({
  meta: { name: 'pwa' },
  setup(_, nuxt) {
    const { app, nitro, runtimeConfig } = nuxt.options

    if (nuxt.options.dev || !process.env.BUILD_TARGET)
      return

    runtimeConfig.public.isPwa = true
    nitro.publicAssets = [...nitro.publicAssets ?? [], { dir: local('./public'), maxAge: 0 }]

    app.head.link = [
      ...app.head.link ?? [],
      { rel: 'manifest', href: `${app.baseURL}manifest.webmanifest` },
      { rel: 'apple-touch-icon', href: `${app.baseURL}apple-touch-icon.png` }
    ]
    app.head.meta = [
      ...app.head.meta ?? [],
      { name: 'theme-color', content: '#f1f5f9', media: '(prefers-color-scheme: light)' },
      { name: 'theme-color', content: '#020617', media: '(prefers-color-scheme: dark)' }
    ]

    // I file sono già al loro posto, ma il server non ne ha ancora fatto l'elenco: sw.js ne farà parte
    nuxt.hook('nitro:build:public-assets', async ({ options }) => {
      const root = options.output.publicDir
      const files: string[] = []

      for await (const entry of glob('**/*.*', { cwd: root, withFileTypes: true })) {
        const path = join(entry.parentPath, entry.name).slice(root.length + 1).replaceAll('\\', '/')

        // latest.json serve a Nuxt per scoprire le versioni nuove: non va mai conservato
        if (entry.isFile() && !/(^|\/)(latest\.json|sw\.js)$|\.(html|map|gz|br)$/.test(path))
          files.push(path)
      }

      files.sort()
      // L'elenco contiene l'identificativo della build, quindi cambia a ogni versione
      const version = createHash('sha256').update(files.join('\n')).digest('hex').slice(0, 12)
      const source = await readFile(local('./sw.js'), 'utf8')

      await writeFile(join(root, 'sw.js'), source
        .replace('\'__VERSION__\'', JSON.stringify(version))
        .replace('[\'__FILES__\']', JSON.stringify(files)))
    })
  }
})
