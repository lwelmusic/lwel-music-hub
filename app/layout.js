import './globals.css'
import Nav from '../components/Nav'
import PlayerProvider from '../components/PlayerProvider'
import IdleLogout from '../components/IdleLogout'
import InstallPrompt from '../components/InstallPrompt'
import PendingAvatar from '../components/PendingAvatar'
import SiteFooter from '../components/SiteFooter'

export const metadata = {
  metadataBase: new URL('https://lwelmusic.com'),
  openGraph: { siteName: 'LWEL Music Hub', images: ['/logo.jpg'], type: 'website' },
  icons: { icon: '/icon-192.png', apple: '/apple-touch-icon.png' },
  appleWebApp: { capable: true, title: 'LWEL Music', statusBarStyle: 'black-translucent' },
  title: 'LWEL Music Hub',
  description: 'A home for SDA music: choirs, singing groups and solo artists. Listen, download and share.',
  other: { 'google-adsense-account': 'ca-pub-8874308371575145' }
}

export const viewport = { themeColor: '#050b16' }

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-8874308371575145" crossOrigin="anonymous"></script>
      </head>
      <body>
        <PlayerProvider>
          <IdleLogout />
          <InstallPrompt />
          <PendingAvatar />
          <div className="shell">
            <Nav />
            <div className="content">
              <div className="wrap">
                <main>{children}</main>
                <SiteFooter />
              </div>
            </div>
          </div>
        </PlayerProvider>
      </body>
    </html>
  )
}
