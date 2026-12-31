/** Where the web app is served. Set EXPO_PUBLIC_GETAWAY_URL to point a build somewhere else. */
export const SITE = process.env.EXPO_PUBLIC_GETAWAY_URL ?? 'https://getaway-crew-2-dev.pages.dev/';

export type Tab = 'home' | 'trips' | 'crew' | 'profile';

export function tabUrl(tab: Tab) {
  const url = new URL(SITE);
  url.searchParams.set('shell', 'native');
  url.searchParams.set('tab', tab);
  return url.href;
}
