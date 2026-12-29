/** Caselle visibili senza aprire l'elenco completo: due righe da quattro. */
const VISIBLE = 8

/**
 * Categorie da proporre subito: tutte se ci stanno, altrimenti le più usate, lasciando posto ad "Altre".
 * Restano nell'ordine di partenza, così non si spostano a ogni spesa.
 * @param usage Numero di spese recenti per ID di categoria
 * @param selectedId Categoria scelta, sempre visibile
 */
export function shortlistCategories<T extends { id: string }>(categories: T[], usage: Map<string, number>, selectedId?: string): T[] {
  if (categories.length <= VISIBLE)
    return categories

  const rank = ({ id }: T) => id === selectedId ? Infinity : usage.get(id) ?? 0
  const chosen = new Set([...categories].sort((a, b) => rank(a) === rank(b) ? 0 : rank(b) - rank(a)).slice(0, VISIBLE - 1))
  return categories.filter(category => chosen.has(category))
}

const simplify = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()

/** Cerca nel nome, senza badare ad accenti e maiuscole. */
export function searchCategories<T extends { name: string }>(categories: T[], query: string): T[] {
  return categories.filter(({ name }) => simplify(name).includes(simplify(query)))
}
