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
| `sw.js` | Lets the app open offline and fast |

## One-time setup

1. **Supabase → Authentication → Email Templates → Magic Link**: put `{{ .Token }}` in the message, so the email carries a 6-digit code.
2. Sign in once in the app to create your account, then **Authentication → Sign In / Providers → turn off "Allow new users to sign up"**, so nobody else can make an account.
3. **GitHub → Settings → Pages**: deploy from branch `main`, folder `/ (root)`.
