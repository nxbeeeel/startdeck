// Keep watching: which pages each service's reader runs on. A reader is only switched on
// (js/background.js) after you allow that service in Settings → Keep watching.
const amazon = ['in', 'com', 'co.uk', 'de', 'ca', 'com.au', 'com.mx', 'co.jp', 'fr', 'es', 'it'];
export const WATCH_SITES = {
  prime: {
    origins: ['https://*.primevideo.com/*'],
    more: amazon.map((t) => `https://*.amazon.${t}/*`), // Prime Video inside Amazon's own sites
    matches: (o) => (o.includes('amazon.') ? o.replace(/\/\*$/, '/gp/video/*') : o),
    js: ['js/watch-prime.js'],
  },
  netflix: { origins: ['https://www.netflix.com/*'], js: ['js/watch-core.js', 'js/watch-netflix.js'] },
  hotstar: { origins: ['https://*.hotstar.com/*', 'https://*.jiohotstar.com/*'], js: ['js/watch-core.js', 'js/watch-hotstar.js'] },
};
