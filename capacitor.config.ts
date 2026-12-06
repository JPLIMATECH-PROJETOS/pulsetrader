import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.jplimatech.pulsetradealert',
  appName: 'PulseTradeAlert',
  webDir: 'dist',
  server: {
    url: 'https://pulsetradealert.lovable.app',
    cleartext: false
  }
};

export default config;
