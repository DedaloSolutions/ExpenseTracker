/** Reti domestiche e VPN personali, dove l'HTTP senza certificato è accettabile. */
function isPrivateHost(host: string): boolean {
  if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.lan') || host === '[::1]' || /^\[f[cd]/.test(host))
    return true

  const match = /^(\d+)\.(\d+)\.\d+\.\d+$/.exec(host)

  if (!match)
    return false

  const [first, second] = [Number(match[1]), Number(match[2])]

  return first === 127 || first === 10
    || (first === 192 && second === 168)
    || (first === 172 && second >= 16 && second <= 31)
    || (first === 100 && second >= 64 && second <= 127)
}

/**
 * Normalizza l'indirizzo inserito dall'utente.
 * @returns Null se non è valido o se userebbe HTTP su internet, dove il token sarebbe leggibile da altri
 */
export function parseServerUrl(input: string): string | null {
  const text = input.trim()
  let url: URL

  try {
    url = new URL(/^[a-z]+:\/\//i.test(text) ? text : `https://${text}`)
  } catch {
    return null
  }

  if (!url.hostname || url.username || url.password)
    return null

  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && isPrivateHost(url.hostname)))
    return null

  return url.origin
}

export const createPairingLink = (origin: string, code: string) => `${origin}/settings#pair=${code}`

export function parsePairingLink(link: string): { url: string, code: string } | null {
  const [address, code] = link.trim().split('#pair=')
  const url = address && parseServerUrl(address)

  return url && code && /^[A-Z0-9]+$/.test(code) ? { url, code } : null
}
