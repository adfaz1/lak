import type { CapacitorConfig } from '@capacitor/cli';

// «لك التاجر» — the merchant app (#/m) wrapped for iPhone and Android. The web build (`dist`) is bundled inside the
// app; the app starts on #/m (see src/main.tsx). Demo data stays on the phone, like the browser preview.
const config: CapacitorConfig = {
  appId: 'sa.lak.merchant',
  appName: 'لك التاجر',
  webDir: 'dist',
  backgroundColor: '#ffffff',
  android: { allowMixedContent: false },
  ios: { contentInset: 'never' },
  plugins: {
    SplashScreen: { launchShowDuration: 2000, launchAutoHide: true, backgroundColor: '#ffffff', showSpinner: false },
    LocalNotifications: { smallIcon: 'ic_stat_lak', iconColor: '#5c45d8' },
    SystemBars: { insetsHandling: 'css' },
  },
};

export default config;
