# Daybook

**Your year, one song at a time.** Each night, keep one song, one feeling and one line. It takes about a minute. Your days fill a mosaic in the colours of their songs, and every week, month and year turns into a recap you can share.

**Coming from the first draft?** [CHANGES.md](CHANGES.md) explains what changed and where the new code is.

## Try it on a Mac

**Easiest:** open Terminal (press ⌘ Space and type *Terminal*), paste this line and press Enter:

```bash
cd ~ && (test -d daybook-app || git clone https://github.com/yayapapayaqi/daybook.git daybook-app) && cd daybook-app && git pull && open "Start Daybook.command"
```

It downloads Daybook into a folder called `daybook-app` in your home folder and starts it. Your browser opens at **http://localhost:8787**. Leave the Terminal window it opens running while you use Daybook, and close that window to stop it.

**Next time:** open the `daybook-app` folder in Finder and double-click **Start Daybook.command**.

You need [Node.js](https://nodejs.org) 24 or later. The start file tells you if it's missing or too old.

### On Windows or Linux

Download the code (**Code → Download ZIP** on GitHub, then unzip it), open a terminal in that folder and run:

```bash
npm install
npm run build
npm start
```

Then open http://localhost:8787.

### On your phone

With Daybook running on your computer and your phone on the same Wi-Fi, find the computer's address (on a Mac, run `ipconfig getifaddr en0`) and open `http://THAT-ADDRESS:8787` on the phone. This is enough to try it. Installing to the Home Screen, offline use and reminders need HTTPS, so they only work once it's online (see [Put it online](#put-it-online)).

Everything works on one computer except Google sign-in and connecting Spotify, which need your own keys (below).

## What it does

- **Tonight:** a three-step check-in. Search a song or paste a link, tap how the day felt on a five-by-five feelings pad, and write a line (or open a full page if there's more to say).
- **The sleeve:** each day is drawn as a record sleeve, coloured by its album art.
- **Mosaic:** every day as a square, by month or by year.
- **Recaps:** weekly, monthly and yearly, with a share card made for your phone.
- **Private by design:** journals are saved on the device and, if you sign in, in a hidden folder in your own Google Drive. The server never stores journals.
- **Plans and goals:** to-dos, a schedule, detailed feelings and goals are still there for anyone who turns them on in Settings.

It runs in the browser, works offline and can be installed like an app. This is an early prototype. No keys or accounts come with it: to use Google sign-in or Spotify, you register your own copy.

## What's where

| Folder or file | What's in it |
|---|---|
| `Start Daybook.command` | Double-click to start Daybook on a Mac |
| `CHANGES.md` | What changed from the first draft |
| `src/pages/` | One file per screen: `Today.tsx` (Tonight), `Mosaic.tsx`, `Recap.tsx` and `Review.tsx` (Recaps), `Settings.tsx`, plus `Calendar.tsx` and `Goals.tsx` for Classic mode |
| `src/components/` | Pieces used on those screens, such as the song picker, feelings pad and sleeve |
| `src/lib/` | The logic behind them: saving, sync, recaps, colours, prompts. The `*.test.ts` files are the tests |
| `src/styles/` | Colours, fonts and layout |
| `server/` | The small server for Google sign-in, song search and reminders. It never stores journals |
| `shared/types.ts` | The shape of a journal entry, used by both the app and the server |
| `public/` | Icons, the app manifest and the privacy page |
| `.env.example` | Template for your own Google and Spotify keys |
| `Dockerfile`, `fly.toml` | For putting it online |

## Turn on Google sign-in (optional)

Without this, each device keeps its own separate journal. Google's menus change from time to time, so names may differ slightly.

1. Sign in to the Google Cloud console and create a project. It's free and needs no card.
2. In **APIs & Services → Library**, enable the **Google Drive API**.
3. In **Google Auth Platform**, fill in the app's name and contact email, and choose **External** as the audience.
4. Under **Data access**, add these three scopes. Use `drive.appdata`, not the plain `drive` one, which would give access to all of a person's files.
   - `openid`
   - `https://www.googleapis.com/auth/userinfo.email`
   - `https://www.googleapis.com/auth/drive.appdata`
5. Under **Audience**, add your own Google address as a test user.
6. Under **Clients**, create a **Web application** client with this redirect URI, exactly as written:

   ```
   http://localhost:8787/api/google/callback
   ```
7. Copy `.env.example` to a new file called `.env`, and paste in the client ID and secret. Keep `.env` private.
8. Restart Daybook. **Settings** now has a working **Continue with Google** button. Use a normal browser, because Google often blocks sign-in inside other apps.

While the app's status is **Testing**, only test users can sign in, and Google ends their connection after 7 days. To lift both limits, choose **Publish app** under **Audience**.

## Put it online

Using Daybook on your phone, or sharing it, needs it on the internet. Any host works if it has:

- **Node.js 24 or later**, or support for the included `Dockerfile`
- **A permanent disk** for the server's own data: reminder times and keys. If it's lost, no writing is lost, but everyone has to sign in and turn on reminders again.
- **HTTPS**, which installing, offline use and notifications depend on
- **No sleeping when idle**, or reminders won't be sent

### Example: Fly.io

`fly.toml` and `Dockerfile` are included. Fly.io needs an account with a card, and charges for what you use. These files haven't been tried on Fly.io itself yet.

1. Install [flyctl](https://fly.io/docs/flyctl/install/), then run `fly auth login`.
2. In `fly.toml`, replace both `CHANGE-ME`s with a name nobody else on Fly.io has, and set `primary_region` to a [city near you](https://fly.io/docs/reference/regions/).
3. Run `fly apps create NAME`, using the same name.
4. If you set up Google sign-in, copy the keys across: `grep '^GOOGLE_' .env | fly secrets import`
5. Put it online: `fly deploy --ha=false`. Run this again after any change. `--ha=false` keeps it to one machine, which the disk and reminders need.
6. Add `https://NAME.fly.dev/api/google/callback` to the redirect URIs of your Google client.

### Settings

Set these in the host's environment variables, or in `.env` on your own computer. All are optional.

| Name | What it does |
|---|---|
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Turn on “Continue with Google”. |
| `PUBLIC_URL` | Your address, such as `https://journal.example.com`. Google sends people back here, and push services use it as the contact for reminders. |
| `SPOTIFY_CLIENT_ID` | Turns on “Connect Spotify”. |
| `PORT` | Defaults to 8787. |
| `DATABASE` | Where to keep the server's own data. Defaults to `data/daybook.db`. |

## Connect Spotify (optional)

Searching for songs and pasting links work without this.

1. Create an app at https://developer.spotify.com/dashboard.
2. Add your address with a trailing slash as a redirect URI, such as `https://journal.example.com/`. On your own computer use `http://127.0.0.1:8787/`, because Spotify doesn't accept `localhost`.
3. Put the app's client ID in `SPOTIFY_CLIENT_ID` and restart.
4. Add each person's Spotify account to the app's user list. New Spotify apps only work for people on that list.

## Before you share your copy

- **Anyone with the address can use it**, each with their own separate journal.
- **Read `public/privacy.html`** and make sure it's true for your copy. People can open it from Settings.
- **Journals aren't encrypted by Daybook itself**, so Google can technically read the copy in Drive, as with other files there.
- **Disconnecting Daybook from a Google account deletes the copy in Drive.** Signing out is safe. “Download my journal” in Settings saves everything as a text file.
- **iPhone and iPad:** add Daybook to the Home Screen first, then sign in and turn on the reminder there. The installed app keeps its own copy, separate from Safari's.
- **Two devices, same day:** if both edit an entry while apart, both versions are kept, separated by “· · ·”.

## Work on the code

Run `npm test` for the tests. `npm run dev` starts a live version at http://127.0.0.1:5173 (macOS and Linux); Google sign-in only works with `npm start`.

## Licence

The code is under the [MIT License](LICENSE). The bundled fonts come from Fontsource and are under the SIL Open Font License; see `src/fonts/LICENSES.txt`.
