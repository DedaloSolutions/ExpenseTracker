import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'solutions.dedalo.expensetracker',
  appName: 'ExpenseTracker',
  webDir: 'www',
  plugins: {
    StatusBar: {
      overlaysWebView: false
    }
  }
};

export default config;
