// The name people know their browser by, for the few places Startdeck mentions it.
// Edge and Chrome run the same extension; only the words differ.
export const browserName = (brands) => (brands?.some((b) => b.brand === 'Microsoft Edge') ? 'Edge' : 'Chrome');
export const BROWSER = browserName(globalThis.navigator?.userAgentData?.brands);
