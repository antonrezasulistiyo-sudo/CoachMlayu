# CoachMlayu · Running Coach

CoachMlayu is a single-user, installable running-coach PWA. It uses a static frontend and Vercel serverless functions; there is no build step or database.

## Features

- Distance-specific plans for 5K, 10K, Half Marathon, Marathon and Ultra 50K, with race-week placement on the actual race weekday.
- Five running days (Tue/Wed/Thu/Sat/Sun) in the main weekly structure, recovery weeks, peak and taper where appropriate.
- Endurance Bridge while the race date or formal training-block start is undecided.
- Garmin Connect Personal API read-only sync for activities, Self Evaluation, recovery metrics and running heart-rate zones.
- Activity-linked pain feedback, daily check-in, training trends and explainable adaptive guidance.
- Responsive compact layout for mobile and desktop.

## Vercel deployment

Framework preset: **Other**. Build command and output directory: leave empty.

Set these environment variables in **Preview** and **Production**:

1. `GARMIN_PERSONAL_API_KEY` — the Garmin Personal API key. It is read only by the server-side functions.
2. `COACHMLAYU_ACCESS_CODE` — a separate random access code, at least 20 characters. Use a password manager to generate a long random value. Do not put it in GitHub or send it in chat.

After adding or changing either variable, redeploy the corresponding Vercel environment.

## First-time access

1. Open the deployed app.
2. Go to **Profil → Garmin Connect**.
3. Enter `COACHMLAYU_ACCESS_CODE` and press **Simpan kode akses**.
4. Press **Uji koneksi Garmin**, then **Sinkronkan aktivitas**.

The access code is held in the current browser session (session storage), not in the app's training-data record. It may need to be entered again after the browser session ends.

## Privacy and data behavior

- Every `/api/garmin/*` endpoint checks the separate access code before contacting Garmin or returning personal activity/recovery data.
- The Garmin API key and Garmin bearer token stay server-side. Garmin calls are read-only.
- Training settings, activity snapshots, pain feedback and check-ins are stored in the browser's local storage on that device. They do not automatically sync to another device and clearing browser site data can remove them.
- The app does not write workouts or health data back to Garmin.
- Adaptive recommendations are transparent monitoring heuristics, not medical diagnoses, official Garmin Training Readiness, or injury predictions. Missing values are not interpreted as zero or as proof of recovery.

## Training-block dates

The default block duration is distance-specific: 5K 10 weeks, 10K 12 weeks, Half Marathon 14 weeks, Marathon 16 weeks, and Ultra 50K 20 weeks. The automatic start date is aligned to Monday and places the race week at the end of the block. The race is scheduled on its actual weekday, with easy shakeouts and rest around it.

You can manually override the block start date. The resulting calendar duration must remain within the supported range: 5K 8–12 weeks, 10K 8–14 weeks, Half Marathon 10–18 weeks, Marathon 16 weeks, and Ultra 50K 16–26 weeks. An invalid range is rejected instead of silently moving the race week away from the end.

If the race date is not known yet, leave it empty and use Endurance Bridge. You may optionally set a manual block start; without a race date, the selected distance's default duration is used and no race event is inserted.

## Development

The app is intentionally build-free. Frontend modules are loaded directly from `index.html`; server-side Garmin routes live in `api/garmin/`; shared access verification lives in `lib/garmin-auth.js`.

Run the automated calendar and profile-save regression tests with Node.js 18 or newer:

```bash
node --test tests/*.test.js
```

The tests cover all five distance defaults, all seven race weekdays, manual date validation, race-week placement, and preservation/archiving of workout logs when saving profile changes.
