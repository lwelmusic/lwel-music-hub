/** @type {import('next').NextConfig} */
module.exports = {
  // Anyone who opens the old address is sent to the main address (temporary redirect for now;
  // switch permanent to true after a week of everything working).
  async redirects() {
    return [
      {
        source: '/:path*',
        has: [{ type: 'host', value: 'lwel-music-hub.vercel.app' }],
        destination: 'https://lwelmusic.com/:path*',
        permanent: false
      }
    ]
  }
}
