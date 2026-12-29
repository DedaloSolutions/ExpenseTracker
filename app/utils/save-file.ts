import { Capacitor } from '@capacitor/core'

/** Su Android apre la condivisione, altrove scarica il file. */
export async function saveFile(name: string, content: string): Promise<void> {
  if (!Capacitor.isNativePlatform()) {
    const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }))
    Object.assign(document.createElement('a'), { href: url, download: name }).click()
    // Un attimo dopo, perché il browser deve prima iniziare il download
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
    return
  }

  const [{ Directory, Encoding, Filesystem }, { Share }] = await Promise.all([
    import('@capacitor/filesystem'),
    import('@capacitor/share')
  ])

  // Cartella svuotata a ogni export: nella cache resta al massimo una copia
  await Filesystem.rmdir({ path: 'backup', directory: Directory.Cache, recursive: true }).catch(() => {})
  const { uri } = await Filesystem.writeFile({
    path: `backup/${name}`,
    data: content,
    directory: Directory.Cache,
    encoding: Encoding.UTF8,
    recursive: true
  })
  await Share.share({ title: name, files: [uri] })
}
