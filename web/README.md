# pocketlog web

A mobile-first, offline budget diary. An optional photo turns a spend into a receipt post. Amounts can stay private to friends. Stickers, comments, points and a forgiving streak sit on top of the log.

The look follows the Soft mint brand: flat mint background, Azeret Mono for money, Hanken Grotesk for UI, Shantell Sans for captions, die-cut stickers and a stamp-and-receipt logo.

## Run

```sh
cd web
npm install
npm run dev
```

Open the URL Vite prints (usually http://localhost:5173). The layout is phone-width first. On a wide window it sits in a phone frame.

```sh
npm run build     # typecheck + static build in dist/
npm run preview   # serve dist/ locally
npm run typecheck
npm run icons     # rebuild PWA icons from public/favicon.svg
```

`dist/` is a static site. It can be hosted on any static host. Paths are relative, so a sub-path works too. The build includes a web app manifest and a service worker that caches the app shell, fonts and sample photos for offline use.

## What’s in the app

- **Feed** — friends, receipt cards (photo or quick-log slip), private amounts, sticker reactions.
- **Opened post** — reactions, comments, and for your own posts a friend/owner preview plus the private toggle.
- **Log** — the green + button. Photo from the camera or a file, or no photo. Amount, category, optional caption, private toggle, date.
- **Stats, calendar, history, saved** — the money screens from the tracker prototype.
- **Notices and you** — reminder voice, and the name, budget and reminder times. These two screens were not in the static prototypes.

Sample friends (Mika, Jo, Sam, Lou, Rin) and a few weeks of history are generated on each load. Receipts you log, your reactions, comments, goals and settings stay in IndexedDB on this device (`pocketlog` database). Nothing is sent anywhere.

## Data layer

UI code only talks to `DataStore` in `src/data/store.ts`. `LocalStore` (`src/data/localStore.ts`) is the on-device implementation. A shared backend can implement the same interface: reads stay synchronous from a cache, writes return promises, and `subscribe` refreshes the screen. Swap the `new LocalStore()` in `src/main.ts` when that exists.

## Points, streaks, reminders

- 10 points for logging, +5 with a photo, +5 when you log it on the same day.
- A logging streak forgives a missed day with a streak saver (you start with one, and earn another every 7 logged days, up to 2).
- Reminders follow breakfast, lunch, shopping and an evening “anything else today?” wrap-up. After a few logs, the meal and shopping times can follow when you usually log. They show in the app when it is open at that minute. System notifications are optional, from the You screen.
