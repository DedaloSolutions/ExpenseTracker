import { createBackup, type SpaceRows } from '#shared/utils/backup'
import { toIsoDate } from '#shared/utils/date'
import { scopedId } from '#shared/utils/scoped-id'
import type { SyncTable } from '#shared/utils/sync'

type Text = [it: string, en: string]

interface DemoCategory {
  name: Text
  color: string
  icon: string
  /** Spese al mese */
  count: number
  /** Importi in euro */
  from: number
  to: number
  notes: Text[]
  /** Giorno fisso, per affitto e bollette */
  day?: number
}

interface DemoPlanned {
  name: Text
  amount: number
  /** Posizione della categoria nello spazio */
  category: number
  /** Giorni da oggi alla scadenza, negativi se è già passata */
  dueIn: number
  savingSince: number
  repeatMonths: number
}

interface DemoSpace {
  name: Text
  color: string
  icon: string
  categories: DemoCategory[]
  planned: DemoPlanned[]
}

const MONTHS = 14

const spaces: DemoSpace[] = [
  {
    // Senza nome: è lo spazio iniziale, che l'app chiama "Personale" nella lingua scelta
    name: ['', ''], color: 'teal', icon: 'user',
    categories: [
      { name: ['Bar e caffè', 'Coffee'], color: 'amber', icon: 'coffee', count: 7, from: 1.3, to: 5, notes: [['Colazione', 'Breakfast'], ['', '']] },
      { name: ['Ristoranti', 'Eating out'], color: 'red', icon: 'utensils', count: 3, from: 14, to: 48, notes: [['Pizza con gli amici', 'Pizza with friends'], ['Pranzo di lavoro', 'Work lunch'], ['Sushi', 'Sushi']] },
      { name: ['Carburante', 'Fuel'], color: 'orange', icon: 'fuel', count: 2, from: 35, to: 62, notes: [['', '']] },
      { name: ['Trasporti', 'Transport'], color: 'sky', icon: 'car', count: 2, from: 2, to: 24, notes: [['Treno', 'Train'], ['Parcheggio', 'Parking']] },
      { name: ['Vestiti', 'Clothing'], color: 'violet', icon: 'shirt', count: 1, from: 19, to: 95, notes: [['Scarpe', 'Shoes'], ['Maglione', 'Jumper']] },
      { name: ['Salute', 'Health'], color: 'pink', icon: 'heart-pulse', count: 1, from: 8, to: 70, notes: [['Farmacia', 'Pharmacy'], ['Visita', 'Check-up']] },
      { name: ['Sport', 'Sport'], color: 'lime', icon: 'dumbbell', count: 1, from: 39, to: 39, day: 3, notes: [['Palestra', 'Gym']] },
      { name: ['Tempo libero', 'Leisure'], color: 'fuchsia', icon: 'clapperboard', count: 2, from: 8, to: 32, notes: [['Cinema', 'Cinema'], ['Concerto', 'Concert']] },
      { name: ['Libri', 'Books'], color: 'emerald', icon: 'book-open', count: 1, from: 9, to: 26, notes: [['', '']] },
      { name: ['Regali', 'Gifts'], color: 'red', icon: 'gift', count: 1, from: 15, to: 55, notes: [['Compleanno', 'Birthday']] }
    ],
    planned: [
      { name: ['Revisione auto', 'Car inspection'], amount: 79, category: 3, dueIn: -2, savingSince: 90, repeatMonths: 24 },
      { name: ['Bollo auto', 'Car tax'], amount: 186, category: 3, dueIn: 65, savingSince: 200, repeatMonths: 12 },
      { name: ['Assicurazione auto', 'Car insurance'], amount: 480, category: 3, dueIn: 130, savingSince: 235, repeatMonths: 12 },
      { name: ['Dentista', 'Dentist'], amount: 240, category: 5, dueIn: 95, savingSince: 30, repeatMonths: 0 }
    ]
  },
  {
    name: ['Casa', 'Home'], color: 'blue', icon: 'house',
    categories: [
      { name: ['Spesa', 'Groceries'], color: 'emerald', icon: 'shopping-cart', count: 7, from: 12, to: 84, notes: [['Supermercato', 'Supermarket'], ['Mercato', 'Farmers market'], ['', '']] },
      { name: ['Affitto', 'Rent'], color: 'blue', icon: 'house', count: 1, from: 720, to: 720, day: 5, notes: [['', '']] },
      { name: ['Bollette', 'Bills'], color: 'amber', icon: 'zap', count: 1, from: 58, to: 140, day: 14, notes: [['Luce e gas', 'Power and gas']] },
      { name: ['Internet', 'Internet'], color: 'sky', icon: 'smartphone', count: 1, from: 27.9, to: 27.9, day: 10, notes: [['Fibra', 'Fibre']] },
      { name: ['Animali', 'Pets'], color: 'orange', icon: 'paw-print', count: 1, from: 18, to: 46, notes: [['Crocchette', 'Cat food']] }
    ],
    planned: [
      { name: ['Tassa rifiuti', 'Waste tax'], amount: 210, category: 2, dueIn: 110, savingSince: 70, repeatMonths: 12 }
    ]
  }
]

/** Numeri casuali ma sempre uguali: la demo mostra a tutti le stesse spese. */
function createRandom(seed: number) {
  return () => {
    seed = seed + 0x6D2B79F5 | 0
    let value = Math.imul(seed ^ seed >>> 15, 1 | seed)
    value = value + Math.imul(value ^ value >>> 7, 61 | value) ^ value
    return ((value ^ value >>> 14) >>> 0) / 4294967296
  }
}

/** Backup con più di un anno di spese inventate, l'ultima nel giorno di oggi. */
export function createDemoBackup(now: Date, locale: string): string {
  const random = createRandom(7)
  const translate = ([it, en]: Text) => locale === 'it' ? it : en
  const today = toIsoDate(now)
  const daysFromNow = (days: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, 12)

  let lastId = 0
  const nextId = () => scopedId('5f0c1c1e-de00-4000-8000-000000000000', `00000000-0000-4000-8000-${String(++lastId).padStart(12, '0')}`)
  const record = (createdAt: number) => ({ id: nextId(), created_at: createdAt, updated_at: createdAt, deleted_at: null })

  return createBackup(spaces.map(({ name, color, icon, categories, planned }) => {
    const rows: SpaceRows = { categories: [], expenses: [], planned_expenses: [] } satisfies Record<SyncTable, unknown[]>
    const start = daysFromNow(-MONTHS * 31).getTime()

    for (const [position, category] of categories.entries()) {
      const row = { ...record(start), name: translate(category.name), color: category.color, icon: category.icon, position }
      rows.categories.push(row)

      for (let index = 0; index < MONTHS * category.count; index++) {
        const month = now.getMonth() - Math.floor(index / category.count)
        const days = new Date(now.getFullYear(), month + 1, 0).getDate()
        const day = category.day ?? 1 + Math.floor(random() * days)
        const date = new Date(now.getFullYear(), month, day, 8 + Math.floor(random() * 12))
        const amount = category.from + random() * (category.to - category.from)
        const note = category.notes[Math.floor(random() * category.notes.length)]!

        // Nel mese in corso restano solo i giorni già passati
        if (toIsoDate(date) <= today)
          rows.expenses.push({
            ...record(date.getTime()),
            date: toIsoDate(date),
            amount_cents: Math.round(amount * 100),
            note: translate(note),
            category_id: row.id,
            generation: 0
          })
      }
    }

    // Anche il primo del mese l'app non deve sembrare vuota
    rows.expenses.push({ ...record(now.getTime()), date: today, amount_cents: 480, note: '', category_id: rows.categories[0]!.id!, generation: 0 })

    for (const item of planned) {
      const due = daysFromNow(item.dueIn)
      rows.planned_expenses.push({
        ...record(daysFromNow(-item.savingSince).getTime()),
        name: translate(item.name),
        amount_cents: item.amount * 100,
        category_id: rows.categories[item.category]!.id!,
        due_date: toIsoDate(due),
        due_day: due.getDate(),
        repeat_months: item.repeatMonths,
        saving_from: toIsoDate(daysFromNow(-item.savingSince))
      })
    }

    return { space: { id: nextId(), name: translate(name), color, icon }, rows }
  }), now)
}
