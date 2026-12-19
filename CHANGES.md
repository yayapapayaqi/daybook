# What changed from the first draft

The first draft of Daybook was a general journal with to-dos, a schedule, emotion sliders, goals, a calendar and a year in review. It worked, but it looked like many other apps and asked a lot each night.

The rebuild centres it on one habit: **your year, one song at a time.** Each night takes about a minute.

## At a glance

| | First draft | Now |
|---|---|---|
| **Main idea** | A journal with lots of features | One song, one feeling, one line a night |
| **Pages** | Today, Calendar, Goals, Year in review, Settings | Tonight, Mosaic, Recaps, Settings (plus Goals with Classic on) |
| **Mood** | Sliders for six emotions | A 5×5 feelings pad: tap one word, such as "content" or "restless" |
| **Writing** | A big empty page | One line with a daily prompt, and a full page if you want more |
| **Look** | Generic app style | Paper and ink, with Fraunces and Newsreader fonts, plus a dark mode |
| **Looking back** | One year-in-review page | A mosaic plus weekly, monthly and yearly recaps you can share as an image |
| **To-dos, schedule, goals** | Always shown | Hidden by default. Turn them on in Settings → Classic |

## New things

- **Tonight**: three steps on one page. Pick a song (search or paste a link), tap a feeling, write a line. A record sleeve for the day fills in as you go.
- **The sleeve**: each day shows as a record sleeve, coloured by its album art.
- **Mosaic**: every day as a coloured square, by month or by year.
- **Recaps**: week, month and year, with your most-played song, the feeling you felt most, and a line you wrote. "Share" makes a picture sized for phone stories.
- **"On this day"**: shows what you kept a week, a month and a year ago.
- **Nightly prompts**: 30 short questions that rotate, with "Ask me something else" if one doesn't fit.
- **New icon** and reminder wording: "Tonight's sleeve is empty".

## Unchanged

- Your writing stays on your device, plus your own Google Drive if you sign in.
- It works offline and can be installed like an app.
- Downloading your journal, sync between devices, reminders and Spotify all work as before.
- Older entries still open. Their emotion ratings show under "Feelings in detail" when Classic is on.

## Where the new code is

| What | File |
|---|---|
| Tonight page | `src/pages/Today.tsx` |
| Mosaic | `src/pages/Mosaic.tsx` |
| Recaps | `src/pages/Recap.tsx`, `src/pages/Review.tsx` |
| Feelings pad | `src/components/FeelPad.tsx`, `src/lib/feel.ts` |
| Sleeve and tiles | `src/components/Sleeve.tsx` |
| Album colours | `src/lib/tint.ts` |
| Share picture | `src/lib/share.ts` |
| Recap maths | `src/lib/recap.ts` |
| Prompts | `src/lib/prompts.ts` |
| Look and colours | `src/styles/themes.css`, `src/styles/app.css` |
