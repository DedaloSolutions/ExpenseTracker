import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'solutions.dedalo.expensetracker',
  appName: 'ExpenseTracker',
  webDir: '.output/public',
  plugins: {
    SystemBars: {
      // I margini sicuri arrivano dal CSS con env(safe-area-inset-*)
      insetsHandling: 'native',
      initialViewportFitValueHint: 'cover'
    }
  }
}

export default config
