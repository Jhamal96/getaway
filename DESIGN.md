# Design

One design system for the web app (`index.html`), the organizer page (`admin/`) and the installable app (`mobile/`). The brand is Miami Edition: dusk navy, aqua, sunset pink and coral, warm off-white, DM Sans, and the palm and sunset mark.

Tokens live in the `:root` block at the top of `index.html`. Use them. Do not add one-off colors, sizes or fonts. `admin/index.html` repeats the color tokens and `mobile/src/appearance.tsx` holds the few the native bar needs, so change those together.

## Color
- `--background`, `--card`, `--surface`, `--popup` are reading surfaces and are always opaque.
- `--primary` marks the one main action on a screen, links and the current tab. Aqua on dark, deep teal on light so text passes contrast.
- `--night` and `--on-night` are for the countdown poster, which stays dark in every theme.
- Status colors always come with words.
- Themes: South Beach (light), Vice Sunset, Midnight Miami, AMOLED.

## Type
DM Sans, served from `assets/fonts`. Six sizes, `--text-xs` to `--text-2xl`; the countdown number is the only larger text. Body is 17px. Sentence case everywhere, and no small label above headings.

## Shape and space
Buttons are capsules. Fields use `--r-control`, cards `--r-card`, sheets `--r-sheet`. Page margin is `--gutter`. Touch targets are at least 44px.

## Liquid Glass
- Glass is only for controls that float above content: tab bar, create button, a trip's section bar, sign-in button over the poster.
- Never on cards, forms, lists, money or anything people read. Never glass on glass.
- One treatment, no setting for it.
- It turns solid for reduced transparency, increased contrast, and browsers without backdrop blur. The lens effect at the edges only runs in Chromium.
- In `mobile/` the tab bar is the system one: Liquid Glass on iOS 26 and later, the standard bar on older iOS, Material on Android.

## Motion
- Motion explains a change: the tab indicator slides, sheets rise from the edge they return to, buttons press in.
- `--ease-out` for things entering, `--ease-sheet` for sheets. Under 300ms, except sheets.
- Only transform and opacity. Reduced motion and the Motion setting both turn it off.

## Words
Say what the button does ("Plan a getaway", "Join crew"). Dates read "Jan 16 to 22". Do not write arrows or symbols in text; use the icon set.

## Home
The next trip's countdown leads, then "Needs you": votes, payments and tasks waiting on the person signed in.
