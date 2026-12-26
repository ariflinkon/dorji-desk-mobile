import type { CapacitorConfig } from '@capacitor/cli'

/**
 * The phone app: the same pages as the website, kept inside the app, with the API of the server in .env.app.
 * The id is also in config/dorji.php of the server, and can never change once the app is in a store.
 */
const config: CapacitorConfig = {
  appId: 'net.geckox.dorji',
  appName: 'দর্জি ও টেইলার্স',
  webDir: 'dist-app',
  backgroundColor: '#F3F6F5',
  plugins: {
    // The app hides it when it knows what to show.
    SplashScreen: { launchAutoHide: false, backgroundColor: '#00585E' },
    SystemBars: { insetsHandling: 'native', initialViewportFitValueHint: 'cover', style: 'DARK' },
    LocalNotifications: { smallIcon: 'ic_notice', iconColor: '#00585E' },
  },
}
export default config
