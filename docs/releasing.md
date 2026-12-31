# Releasing Getaway

One release updates everything. The website, the Android app, and copies installed on iPhone, Mac and Windows all show `planner/`, and each keeps the last full release on the device.

**Nothing goes to the live page until Alain has approved it in the artifact.**

## Design or feature change (over the air)
1. Change `planner/`.
2. `node release/stamp.mjs`, then commit what it wrote. The check on the pull request fails if this was skipped.
3. Push the test site branch and look at it, or open the Getaway test app.
4. After approval, put the same commit on `development/independent-cloudflare-supabase` (developer page), check it, then on `live`.

The live address is the Cloudflare Worker `gataway`, which runs `release/live-worker.js` and shows the Pages project `getaway-live` (production branch `live`, whole repository, no build).

People get it the next time they open or return to the app. If they have already touched the screen, they are asked first. A release that has only partly arrived is never shown, and only changed files are downloaded.

To undo a release, put the previous commit back on `live`.

## Android change (needs a new app file)
Only for changes in `android/`. Raise `versionCode` and `versionName` in `android/app/build.gradle`, then:

```
cd android
GETAWAY_KEYSTORE=<folder with getaway.jks and signing.properties> gradle :app:assembleRelease
cp app/build/outputs/apk/live/release/app-live-release.apk ../planner/download/Getaway.apk
cp app/build/outputs/apk/preview/release/app-preview-release.apk ../planner/download/Getaway-test.apk
cd .. && node release/stamp.mjs
```

Installed apps then offer the download page. Every version must be signed with the same key, or phones refuse the update. The key is not in this repository.

- `live` opens https://getaway.ajdapp.org/
- `preview` is "Getaway test". It opens the test site and installs beside the live app.
