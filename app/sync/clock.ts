/** Orologio del dispositivo, corretto in base a quello del server. */
export function createClock(deviceNow: () => number = Date.now) {
  let offset = 0

  return {
    deviceNow,
    now: () => Math.round(deviceNow() + offset),
    get offset() {
      return offset
    },
    setOffset(value: number) {
      offset = value
    }
  }
}

export type Clock = ReturnType<typeof createClock>
