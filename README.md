# Climb

A personal content system with a ranked ladder. Capture video and reel ideas, develop them into a hook, points, script, shot list and references, move them from idea to published, and earn LP to climb from Iron to Challenger. Missing the weekly goal (one YouTube video and one reel made for Instagram) costs LP.

It is a web app you install on your phone's home screen (Safari → Share → Add to Home Screen) and on a computer.

## How it is built

- Plain HTML, CSS and JavaScript modules. No build step: edit a file and push.
- [Supabase](https://supabase.com) keeps the data (ideas, LP log, reference images). Each user sees only their own rows.
- GitHub Pages serves the app from the `main` branch.

| File | What it holds |
|---|---|
| `js/engine.js` | **All game rules** (`RULES`): LP values, multipliers, decay, slots, season length. Rank is replayed from the LP log, so a rule change applies to the whole history. |
| `js/app.js` | Screens and interactions |
| `js/db.js` | Everything that talks to Supabase |
| `js/badges.js` | The rank badges |
| `js/config.js` | Supabase project URL and publishable key (safe to be public) |
| `styles.css` | The black and white design |
| `supabase/migrations/` | Database tables and access rules. With the Supabase GitHub integration on, new files here are applied when pushed to `main`. |
| `sw.js` | Lets the app open offline and fast, and shows phone notifications |
| `supabase/functions/notify/` | Sends due reminders (called every 15 minutes). The app plans the reminders, so the rules stay in `js/engine.js` only. |

## One-time setup

1. **Supabase → Authentication → URL Configuration**: set **Site URL** to `https://rassmy0x01.github.io/climb/`, so confirmation and password-reset emails open the app.
2. **GitHub → Settings → Pages**: deploy from branch `main`, folder `/ (root)`.
3. In the app, **Create account** with your email and a password, confirm it from the email, then sign in.
4. **Supabase → Authentication → Sign In / Providers**: turn off **Allow new users to sign up**, so nobody else can make an account.

## Notifications

The app writes the next weeks of reminders to `push_queue` whenever something changes. The `notify` function sends the ones that are due to every device that turned notifications on (Profile → Notifications). Its signing keys are made on first run and kept in `push_keys`, which only the function can read.
