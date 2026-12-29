import { Capacitor } from '@capacitor/core'
import { createRepositories } from '~/database'
import { createDatabase } from '~/database/database'
import { migrate } from '~/database/migrations'
import { createClock } from '~/sync/clock'

// Diverso da quello della vecchia app, che resta intatto sul telefono
const DATABASE_NAME = 'expensetracker-v2'

export default defineNuxtPlugin({
  name: 'database',
  async setup() {
    const connection = Capacitor.isNativePlatform()
      ? await import('~/database/drivers/native').then(({ openNative }) => openNative(DATABASE_NAME))
      : await import('~/database/drivers/web').then(({ openWeb }) => openWeb(DATABASE_NAME))

    const clock = createClock()
    const dataVersion = ref(0)
    // Avvisa le altre schede aperte, che rileggono i dati
    const channel = new BroadcastChannel(DATABASE_NAME)
    channel.onmessage = () => dataVersion.value++

    const database = createDatabase(connection, {
      now: clock.now,
      onChange() {
        dataVersion.value++
        channel.postMessage(null)
      }
    })

    await migrate(database)

    return {
      provide: { clock, database, dataVersion, repositories: createRepositories(database) }
    }
  }
})
