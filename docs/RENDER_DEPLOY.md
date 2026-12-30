# 1-Click Permanent Cloud Deploy on Render.com (FREE 24/7 HTTPS/WSS URL)

Your Render deployment blueprint (`render.yaml`) is already configured with `dockerContext: .`, auto-generated `JWT_SECRET`, `INTERNAL_SERVICE_TOKEN`, `CORS_ORIGIN: "*"` (for Android APK + web), and `/api/health` checks.

## Steps (Takes ~2 Minutes)
1. Create a new empty repository on [GitHub](https://github.com/new) named `TogetherTunes` (keep it Private or Public — `.env` is already gitignored!).
2. Push this folder:
   ```powershell
   cd "M:\test\ui refrence\TogetherTunes"
   git remote add origin https://github.com/<YOUR_USERNAME>/TogetherTunes.git
   git branch -M main
   git push -u origin main
   ```
3. Open [Render Blueprint Deploy](https://dashboard.render.com/blueprints) → **New Blueprint Instance** → select your `TogetherTunes` repo → click **Apply**.
4. Wait ~2–3 minutes until `togethertunes-backend` shows **Live**.
5. Copy your permanent URL (e.g., `https://togethertunes-backend.onrender.com`).
6. Open **`TogetherTunes-v2.3.apk`** on your phone → **Log In / Sign Up → Server Settings** → paste that URL → tap **Save & Test**!

> **Tip**: Render free-tier web services sleep after 15 minutes of inactivity and wake up in ~30 seconds on the first request (first `Save & Test` tap wakes it right up!). For instant always-on audio & persistent PostgreSQL storage, attach a free/starter Postgres database and set `DATABASE_URL` in Render's Environment tab.
