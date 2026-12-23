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
- Glass is only for controls that float above content: tab bar, create button, a trip's back and options buttons, its section bar, menus, notices, and the sign-in button over the poster.
- Never on cards, forms, lists, money or anything people read. Never glass on glass.
- One treatment, no setting for it.
- It turns solid for reduced transparency, increased contrast, and browsers without backdrop blur. The lens effect at the edges only runs in Chromium.
- In `mobile/` the tab bar is the system one: Liquid Glass on iOS 26 and later, the standard bar on older iOS, Material on Android.

## Motion
- Motion explains a change: a trip's photo opens from its card into its page and shrinks back, the tab indicator slides, menus grow from their button, sheets rise from the edge they return to and can be dragged away, buttons press in.
- The poster's layers move at different speeds as you scroll, where the browser can do it off the main thread.
- `--ease-out` for things entering, `--ease-sheet` for sheets. Under 300ms, except sheets.
- Transform and opacity, plus the browser's own page transition. Reduced motion and the Motion setting both turn it off.

## Words
Say what the button does ("Plan a getaway", "Join crew"). Dates read "Jan 16 to 22". Do not write arrows or symbols in text; use the icon set.

## Patterns
- One main action per screen. Everything else for an item goes in its "more" menu, not in a row of buttons.
- A card that opens something is one button edge to edge. A row that opens something ends in a chevron.
- Each kind of trip has its own photo (`tripPhotos`). The title sits on the dark lower part of it.
- In a trip, the title moves into the top bar once the photo scrolls away.
- Questions before deleting use `ask()`, errors use `alert()`, which shows a notice. Do not use browser dialogs.
- Short answers in forms share a line with their label.

## Home
The number stands in the dusk sky with the skyline in front of it (`drawScene`). The next trip's countdown leads, then "Needs you": votes, payments and tasks waiting on the person signed in.
