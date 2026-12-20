// Card and payment providers may only send people back to our own site. Hostname suffix checks are not
// enough: any other project on the shared preview domains, or an odd port, would also pass.
const PROJECT = 'bbabef89-1715-4237-a293-328432b251f5';
const HOSTS = [
  /^(www\.)?jamesblond\.co\.nz$/,
  /^(preview--)?jamesblondrentals\.lovable\.app$/,
  new RegExp(`^([a-z0-9-]+--)?${PROJECT}\\.(lovable\\.app|lovableproject\\.com)$`),
];
const LOCAL = ['localhost', '127.0.0.1'];

/** True when the address is on our own website (or a developer's own machine). */
export function ownSiteUrl(url: URL): boolean {
  if (url.username || url.password) return false;
  // Local development only ever sends the developer back to their own computer.
  if (LOCAL.includes(url.hostname)) return url.protocol === 'http:' || url.protocol === 'https:';
  return url.protocol === 'https:' && url.port === '' && HOSTS.some(h => h.test(url.hostname));
}
