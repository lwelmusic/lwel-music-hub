export default function robots() {
  return {
    rules: [{ userAgent: '*', allow: '/', disallow: ['/admin', '/dashboard', '/upload', '/reset', '/api/'] }],
    sitemap: 'https://lwelmusic.com/sitemap.xml'
  }
}
