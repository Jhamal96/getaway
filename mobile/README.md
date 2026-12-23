# Getaway Crew app

An Expo app with the system tab bar. Each tab shows the web app, so features and accounts stay in one place. On iOS 26 and later the bar is Liquid Glass.

```
npm install
npx expo run:ios      # or run:android
```

Liquid Glass needs a build made with Xcode 26 or later, run on iOS 26 or later.

The app loads the address in `src/site.ts`. To use another one:

```
EXPO_PUBLIC_GETAWAY_URL=https://example.pages.dev/ npx expo start
```

The web app hides its own tab bar when opened with `?shell=native&tab=home` (or `trips`, `crew`, `profile`).
