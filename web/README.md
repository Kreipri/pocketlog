# pocketlog web

A mobile-first, offline budget diary. An optional photo turns a spend into a receipt post. Amounts can stay private to friends. Stickers, comments, points and a forgiving streak sit on top of the log.

The look follows a warm kraft pocket journal with soft pastel pops: dot-grid kraft paper, vintage cream receipts with light washi-tape accents, Azeret Mono for the wordmark and amounts, Hanken Grotesk for the interface, Shantell Sans for handwritten headings and captions, die-cut stickers, and a stamp-and-receipt logo.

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

`dist/` is a static site. It can be hosted on any static host. Paths are relative, so a sub-path works too. The build includes a web app manifest and a service worker that caches the app shell, fonts and sample photos for offline use. An open tab or a home-screen icon reloads once when a new build takes over, so it does not keep the previous interface.

## What’s in the app

- **Sample and My budget** — Sample is the demo (Mika, Jo, Sam, Lou, Rin). It does not change the real budget. My budget is the signed-in log. The wordmark opens the menu that switches them. Signed out, My budget asks for a sign-in.
- **Feed** — friends, receipt cards (photo or quick-log slip), private amounts, sticker reactions. Hold a sticker and drag it onto a photo. Tap one that’s already there to peel it off. The first time, the feed says how. Tap a day to open that day’s receipt: each spend with a small photo, your total, and a barcode.
- **Your face and your stickers** — after you sign in and pick a username, pocketlog asks for hair, colours, and a display name, and saves them on the account. Sample does not ask. Later, the face in My budget’s friends row and Edit your face in You open the same screen. Add a sticker from a photo. Built-in stickers stay.
- **Account** — log in with email and password, or with Google, once a Supabase project is connected. Until then the screens explain that, and nothing on the phone is sent anywhere. After sign-up, a default username is ready. Keep it, or type your own, then the face, then My budget.
- **Opened post** — reactions, comments, and for your own posts Edit this receipt. The edit sheet shows what a friend sees, next to the private switch. Tap the expand control on a photo to see it large.
- **Log** — the green + button. Back camera or a file from the library, then rotate, flip, and a phone or square crop. Flash stays on the phone. Amount, category, optional caption, private toggle, date.
- **Currency** — on You, next to the monthly budget. It changes the symbol. Amounts stay the numbers you logged.
- **Daily allowance** — on You, under the monthly budget, seven amounts from Monday through Sunday. A blank day is 0. The feed shows today, this week, and this month as spent/allowance. The week is those seven days added up. Spent is your own logs, including private amounts. Sample and My budget each keep their own.
- **Stats, calendar, history, saved** — the money screens from the tracker prototype.
- **Notices and you** — reminder voice, and the name, budget and reminder times. These two screens were not in the static prototypes.

Sample keeps its own IndexedDB key (`sample`): demo friends, demo posts, and anything you change while Sample is on. It does not ask for a username or a face. My budget uses the `state` key and, once you are signed in, your account. Switching modes does not copy one into the other. On My budget, add a friend by name. The name stays in the row even when that person has no account. If the name is an existing username, that account is linked and their shared posts show in the feed. A private amount stays private. Sample friends never become account friends.

## Data layer

UI code only talks to `DataStore` in `src/data/store.ts`. `LocalStore` (`src/data/localStore.ts`) is the on-device implementation. When you are signed in, `src/data/account.ts` mirrors your own rows through that same store. Reads stay synchronous from the on-device cache, writes return promises, and `subscribe` refreshes the screen.

## Accounts

Sign-up and log-in render either way. With no `VITE_SUPABASE_URL` or `VITE_SUPABASE_ANON_KEY`, both screens say that sign-in turns on once the Supabase project is connected, and they will not accept a password. Dragging stickers, custom stickers, and the avatar keep working in IndexedDB.

The browser only receives the project URL and the anon key (the legacy anon JWT, or the newer publishable key). Copy them into `web/.env` for local dev, from `.env.example`. Never put a service-role key, a secret key (`sb_secret_...`), or a Google client secret in the repo, in `web/.env`, or in GitHub Actions.

For the GitHub Pages build, `VITE_SUPABASE_URL` is a repository variable and `VITE_SUPABASE_ANON_KEY` is a repository secret. The workflow passes them into `npm run build` and does not print them. Until both are set, the live site stays in the not-connected state.

### What you paste

From the project’s [Connect dialog](https://supabase.com/dashboard/project/_?showConnect=true) or [Settings → API Keys](https://supabase.com/docs/guides/api/api-keys):

- Project URL → `VITE_SUPABASE_URL`
- Publishable key (`sb_publishable_...`) or legacy anon key → `VITE_SUPABASE_ANON_KEY`

That is the whole client config. Real email and Google login stay off until those two values are present at build time.

### Supabase

These steps match the current Supabase docs (password auth, redirect URLs, Sign in with Google, API keys).

1. Create a project. Email and password auth is enabled by default. On hosted projects, email confirmation is required by default, so a new account may need to open the confirmation mail before the first log-in.
2. In the SQL editor, run `web/supabase/schema.sql`. That creates `profiles`, `logs`, `reactions`, `custom_stickers`, and `friendships`, turns on row level security for each, and adds `email_for_username`, `username_available`, `add_friend`, and `my_friends`. A person can read their own rows. They can also read a friend’s log when the amount is not private. Usernames are unique, case-insensitive, 2–24 letters, numbers, or underscores. If the tables already exist, run the file again so the friendships section is applied. The publishable key cannot run this SQL.
3. Open [URL Configuration](https://supabase.com/dashboard/project/_/auth/url-configuration). Set Site URL to the live app, and add both of these to Redirect URLs. The app sends exactly these as `emailRedirectTo` / `redirectTo` (no hash):
   - `https://kreipri.github.io/pocketlog/`
   - `http://localhost:5173/`
   `npm run dev` serves that local URL. If Vite picks another port, add that origin’s URL with a trailing slash too. The allow list has to match, including the trailing slash.
4. Google, if you want the button to complete a sign-in. In [Google Auth Platform → Clients](https://console.cloud.google.com/auth/clients), create an OAuth client ID of type Web application.
   - Authorized JavaScript origins: `https://kreipri.github.io` and `http://localhost:5173` (origin only, no path).
   - Authorized redirect URI: the callback URL shown on the project’s [Google provider page](https://supabase.com/dashboard/project/_/auth/providers?provider=Google).
   - Scopes the docs require: `openid`, `.../auth/userinfo.email`, `.../auth/userinfo.profile`.
   - Put the client ID and client secret on that Google provider page. The secret stays in Google and in Supabase. Do not copy it into this repo.
5. Restart `npm run dev` after saving `web/.env`. Sign up asks for email and password. Log in asks for email or username, and password. Both screens have Continue with Google. After a session exists, pocketlog asks for a username if you have not chosen one, then for a face. Log out is on You. A friend added by name is stored on your profile settings, so the row still shows them when `add_friend` is not available.

The client uses the PKCE flow so the return URL is a `?code=` query on the page above, not a hash that would collide with `#/feed`.

Sticker positions are the center of the sticker as a percentage of the photo. Custom sticker images and receipt photos are stored on the account row for that person only. Sample friends are not uploaded.

## Points, streaks, reminders

- 10 points for logging, +5 with a photo, +5 when you log it on the same day.
- A logging streak forgives a missed day with a streak saver (you start with one, and earn another every 7 logged days, up to 2).
- Reminders follow breakfast, lunch, shopping and an evening “anything else today?” wrap-up. After a few logs, the meal and shopping times can follow when you usually log. They show in the app when it is open at that minute. System notifications are optional, from the You screen.
