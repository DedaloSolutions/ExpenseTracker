import { useEventListener } from '@vueuse/core'

const DURATION = 250

/**
 * Pannello che si trascina con il dito: verso il basso si chiude, verso l'alto occupa tutto lo schermo.
 * @param content Elemento del pannello, assente quando è chiuso
 */
export function useSheet(
  content: Ref<HTMLElement | null>,
  { isOpen, close, isExpandable }: { isOpen: () => boolean, close: () => void, isExpandable: () => boolean }
) {
  const isMobile = useIsMobile()
  const isExpanded = ref(false)

  let start: { x: number, y: number } | null = null
  let isDragging = false
  let limits = { natural: 0, full: 0 }
  let position = { height: 0, offset: 0 }
  let last = { y: 0, time: 0 }
  let velocity = 0
  let timer: ReturnType<typeof setTimeout> | undefined

  watch(content, () => {
    clearTimeout(timer)
    start = null
    isDragging = false
    isExpanded.value = false
  })

  /** Se sotto il dito qualcosa può ancora scorrere in quella direzione, il gesto è suo. */
  function canScroll(target: Element | null, isDown: boolean): boolean {
    for (let element = target; element && element !== content.value; element = element.parentElement) {
      const { scrollTop, scrollHeight, clientHeight } = element

      if (scrollHeight > clientHeight + 1 && /auto|scroll/.test(getComputedStyle(element).overflowY)
        && (isDown ? scrollTop > 0 : scrollTop + clientHeight < scrollHeight - 1))
        return true
    }

    return false
  }

  function begin(target: Element, isDown: boolean): boolean {
    if ((!isDown && (isExpanded.value || !isExpandable())) || canScroll(target, isDown))
      return false

    const element = content.value!
    clearTimeout(timer)
    element.style.transition = 'none'

    // Se è a tutto schermo, l'altezza del contenuto è quella misurata prima di ingrandirlo
    if (!isExpanded.value)
      limits = { natural: element.offsetHeight, full: isExpandable() ? window.innerHeight : element.offsetHeight }

    return true
  }

  function settle(target: 'natural' | 'full') {
    const element = content.value

    if (!element)
      return

    isExpanded.value = target === 'full'
    element.style.transition = `height ${DURATION}ms ease-out, translate ${DURATION}ms ease-out`
    element.style.height = target === 'full' ? '100dvh' : `${limits.natural}px`
    element.style.translate = '0 0'

    // Tornato alle sue dimensioni, il pannello segue di nuovo il contenuto
    timer = setTimeout(() => {
      element.style.transition = ''

      if (target === 'natural')
        element.style.height = element.style.maxHeight = element.style.translate = ''
    }, DURATION)
  }

  function release() {
    start = null

    if (!isDragging)
      return

    isDragging = false
    const target = releaseSheet(position, velocity, isExpanded.value, limits)

    if (target !== 'closed')
      return settle(target)

    close()
    // Con modifiche non salvate la chiusura va confermata: intanto il pannello torna al suo posto
    timer = setTimeout(() => isOpen() && settle('natural'), 50)
  }

  useEventListener(content, 'touchstart', ({ touches, timeStamp }: TouchEvent) => {
    start = isMobile.value && touches.length === 1 ? { x: touches[0]!.clientX, y: touches[0]!.clientY } : null
    last = { y: start?.y ?? 0, time: timeStamp }
    velocity = 0
  }, { passive: true })

  useEventListener(content, 'touchmove', (event: TouchEvent) => {
    if (!start)
      return

    const { clientX, clientY } = event.touches[0]!
    const delta = clientY - start.y

    if (!isDragging) {
      if (delta === 0 && clientX === start.x)
        return

      isDragging = event.cancelable && Math.abs(delta) > Math.abs(clientX - start.x) && begin(event.target as Element, delta > 0)

      if (!isDragging) {
        start = null
        return
      }
    }

    event.preventDefault()
    position = dragSheet(delta, isExpanded.value, limits)
    velocity = (clientY - last.y) / Math.max(1, event.timeStamp - last.time)
    last = { y: clientY, time: event.timeStamp }

    const { style } = content.value!
    style.maxHeight = 'none'
    style.height = `${position.height}px`
    style.translate = `0 ${position.offset}px`
  }, { passive: false })

  useEventListener(content, ['touchend', 'touchcancel'], release)

  return { isExpanded }
}
