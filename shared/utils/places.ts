export interface Position {
  latitude: number
  longitude: number
  /** Raggio di incertezza in metri. */
  accuracy: number
}

/** Oltre questa incertezza non si distingue più un negozio dal vicino. */
export const MAX_ACCURACY = 100
/** Spese entro questa distanza appartengono allo stesso luogo. */
export const PLACE_RADIUS = 100
/** I promemoria partono solo per i luoghi davvero abituali. */
export const REMINDER_MIN_EXPENSES = 3
/** Android ne accetta al massimo 100 per app. */
export const MAX_REMINDER_PLACES = 50

type Coordinates = Pick<Position, 'latitude' | 'longitude'>

/** Distanza in metri sulla superficie terrestre. */
export function distance(a: Coordinates, b: Coordinates): number {
  const radians = (degrees: number) => degrees * Math.PI / 180
  const latitude = Math.sin(radians(b.latitude - a.latitude) / 2)
  const longitude = Math.sin(radians(b.longitude - a.longitude) / 2)
  const h = latitude ** 2 + Math.cos(radians(a.latitude)) * Math.cos(radians(b.latitude)) * longitude ** 2

  return 2 * 6_371_000 * Math.asin(Math.min(1, Math.sqrt(h)))
}

export const isUsable = ({ latitude, longitude, accuracy }: Position) =>
  Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180 && accuracy <= MAX_ACCURACY

/** Il luogo più vicino tra quelli che comprendono la posizione. */
export function findPlace<T extends Coordinates & { radiusMeters: number }>(position: Coordinates, places: T[]): T | null {
  return places
    .map(place => ({ place, meters: distance(position, place) }))
    .filter(({ place, meters }) => meters <= place.radiusMeters)
    .sort((a, b) => a.meters - b.meters)[0]?.place ?? null
}
