<p align="center"><img src="icons/icon-128.png" width="96" height="96" alt="KATY Focus cat logo"></p>

<h1 align="center">KATY Focus</h1>
<p align="center"><b>Instagram and YouTube without the hooks.</b><br>
A free, open-source Chrome extension that hides the feeds, Reels, Shorts, Explore, related videos and autoplay,<br>
and keeps what you came for: messages, search, subscriptions, profiles and the links people send you.</p>

<p align="center"><a href="https://github.com/MAYANKKONTEY/KATY-Focus-/raw/main/katy-focus.zip"><b>⬇ Download katy-focus.zip</b></a></p>

| Popup: Instagram | Popup: YouTube | Settings |
|---|---|---|
| ![Popup, Instagram tab](docs/screenshots/popup.png) | ![Popup, YouTube tab](docs/screenshots/popup-youtube.png) | ![Settings](docs/screenshots/settings.png) |

| Instagram Reels blocked | YouTube home without recommendations | YouTube video without related videos |
|---|---|---|
| ![Reels blocked](docs/screenshots/reels-blocked.png) | ![YouTube home](docs/screenshots/youtube-home.png) | ![YouTube watch page](docs/screenshots/youtube-watch.png) |

*Screenshots of Instagram and YouTube pages come from the automated test pages, not the real sites.*

## Install in one minute (no coding)

1. [Download katy-focus.zip](https://github.com/MAYANKKONTEY/KATY-Focus-/raw/main/katy-focus.zip) and unzip it.
2. Open `chrome://extensions` and switch on **Developer mode** (top right).
3. Click **Load unpacked** and choose the unzipped folder.
4. A welcome page opens: pick a mode and, if you like, a daily limit. Done.

Made for Chrome 105 or newer. Other Chromium browsers such as Edge and Brave load extensions the same way, but have not been tested.

## What it does

**Three modes, one click each.** A mode sets both sites at once.

| Instagram | Gentle | Focused (default) | Strict |
|---|:-:|:-:|:-:|
| Ads and suggested posts | hidden | hidden | hidden |
| Home feed | only people you follow | hidden | hidden |
| Reels tab and Explore | open | blocked | blocked |
| Reels sent to you | open | open | blocked |
| Stories, hashtag pages, profile Reels | open | open | blocked |
| Grey mode | off | off | on |

| YouTube | Gentle | Focused (default) | Strict |
|---|:-:|:-:|:-:|
| Home page | opens Subscriptions | recommendations hidden | recommendations hidden |
| A Short you open | Shorts player | normal video player | blocked |
| Shorts button, shelves and Shorts in search | shown | hidden | hidden |
| Related videos next to a video | shown | hidden | hidden |
| End-screen videos | hidden | hidden | hidden |
| Autoplay | off | off | off |
| Explore menu, topic and #hashtag pages | open | hidden / blocked | hidden / blocked |
| Comments, live chat, notification bell | shown | shown | hidden |
| Grey thumbnails | off | off | on |

| Both sites | Gentle | Focused | Strict |
|---|:-:|:-:|:-:|
| “Open for 5 min” on block screens | yes | yes | no |

Every option can also be switched one by one. Changing one shows the mode as **Custom**. Each site also has its own on/off switch.

**Habits:**

- **Daily limit for each site** (10 min to 2 h). When Instagram’s time is used, everything except Messages closes until midnight; when YouTube’s is used, YouTube closes until midnight. Time counts while the site is the tab in front, or while a YouTube video with sound plays in a visible tab, and never behind a block screen.
- **Today panel:** minutes on each site today, a meter towards your limit, and how often KATY stepped in.
- **Open for 5 min:** a block screen offers a 5-minute pass after a 10-second wait, so opening Reels or Shorts anyway is a choice, not a reflex.
- **Grey mode:** Instagram in black and white, and grey thumbnails on YouTube (the video you watch keeps its colours).
- **Pause** for 5 min, 15 min or 1 hour from the toolbar, or press **Alt+Shift+K** to pause for 15 minutes and again to resume (change the key at `chrome://extensions/shortcuts`).

**Always kept:**

- **Instagram:** Messages, search, your profile, other people’s profiles, and a post or reel someone sends you (unless you choose Strict).
- **YouTube:** search, Subscriptions, your library, playlists (including Watch later), channels, and any video you open from a link.

## Every option

### Instagram

| Option | Default | Works by |
|---|---|---|
| Home feed: Hide / Following / Show | Hide | page address |
| Stories bar | shown | best-effort |
| Suggested posts | hidden | best-effort |
| Sponsored posts | hidden | best-effort |
| Videos and reels in the feed | shown | best-effort |
| “Suggested for you” accounts | hidden | best-effort |
| Reels tab (the endless scroll) | blocked | page address |
| Reels button in the menu | hidden | link address |
| Reels opened from a link | open | page address |
| Reels tab on profiles | shown | page and link address |
| Explore grid (search still works) | blocked | page address |
| Explore button | hidden | link address |
| Hashtag and place pages | open | page address |
| Stories and highlights | open | page address |
| “More posts from …” under a post | hidden | best-effort |
| Threads link | shown | link address |
| Daily limit | none | time counter |
| Grey mode | off | page style |

### YouTube

| Option | Default | Works by |
|---|---|---|
| Home page: Hide / Subscriptions / Show | Hide | page address and page parts |
| “Explore” section in the side menu | hidden | page parts |
| Topic and #hashtag pages (Gaming, Trending, …) | blocked | page address |
| Opening a Short: Block / Normal player / Show | Normal player | page address |
| Shorts button, shelves, Shorts in search, channel Shorts tab | hidden | page parts and link address |
| Related videos next to a video | hidden | page parts |
| End-screen videos | hidden | page parts |
| Autoplay | turned off | best-effort |
| Comments | shown | page parts |
| Live chat | shown | page parts |
| Notification bell | shown | page parts |
| Daily limit | none | time counter |
| Grey thumbnails | off | page style |

### Both sites

| Option | Default | Works by |
|---|---|---|
| Offer “Open for 5 min” | on | n/a |

**Page and link address** rules use Instagram’s URLs (`/reels/`, `/explore/`, …), so they keep working when Instagram redesigns its pages.

**Best-effort** rules read the page’s structure (`<main>`, `<article>`, link targets) and English labels such as “Sponsored” and “Suggested for you”. No Instagram class names are used, but these rules can still break when Instagram changes its site, or when Instagram is shown in another language.

**Page parts** rules on YouTube use the names of YouTube’s own page components (`ytd-rich-grid-renderer`, `ytd-reel-shelf-renderer`, `ytm-shorts-lockup-view-model`, …) and do not depend on the language. They were checked against the real youtube.com in December 2026 (signed out). **Autoplay** is switched off by clicking YouTube’s own Autoplay switch once per video, so if you switch it back on, KATY leaves it on for that video.

## Something not hidden?

On the Instagram or YouTube tab, click the KATY cat → **This tab** → **Details**. It lists what KATY found on the page. **Copy report** copies that list (no personal data). Paste it into a [new issue](https://github.com/MAYANKKONTEY/KATY-Focus-/issues/new/choose).

## Privacy

Nothing leaves your browser. There is no server, no account, no analytics. Settings are saved with Chrome’s own storage; today’s time is stored only on this computer. See [PRIVACY.md](PRIVACY.md).

## How it works

| File | Job |
|---|---|
| `src/core.js` | Shared by both sites. Sets attributes on `<html>` from your settings, follows in-page navigation, shows block screens (pausing and muting their videos, and restoring them when the screen goes), counts time, and enforces each site’s daily limit. |
| `src/sites/instagram.js`, `src/sites/youtube.js` | One adapter per site: classifies each address (`/reels/…`, `/shorts/…`, `/watch`, `/explore/…`, …), decides what is blocked or redirected, and writes the text of its block screens. YouTube’s also switches off autoplay and opens Shorts in the normal player. |
| `src/sites/instagram.css`, `src/sites/youtube.css` | Hiding rules, injected before the site draws anything so nothing flashes. Each rule waits for an attribute on `<html>`, such as `data-kf-yt-hide-related`. |
| `src/sites/instagram-detect.js` | Best-effort marking of sponsored and suggested posts, the stories bar, account suggestions and “More posts from”. It re-checks on every pass, so a mark that stops fitting is removed. |
| `src/settings.js` | Sites, defaults, validation, modes and the option list that every page is built from. |
| `src/background.js` | Adds up today’s time for each site from all tabs, toolbar icon, pause alarm, keyboard shortcut, welcome page. |
| `ui/`, `popup/`, `options/`, `welcome/` | The popup, settings page and welcome page. |

No build step and no dependencies: the folder is the extension.

KATY Focus is inspired by distraction blockers like Unhook for YouTube, but it is not affiliated with Unhook and shares no code with it.

## Develop

```bash
npm test             # unit tests (Node 20+)
npm run test:e2e     # loads the extension in Chromium against mock Instagram and YouTube (needs Playwright)
npm run smoke:youtube  # checks the YouTube rules against the real youtube.com (needs network)
npm run package      # builds katy-focus.zip
npm run icons        # re-renders icons from icons/icon.svg
```

The end-to-end tests serve **mock** Instagram and YouTube apps at their real addresses, with strict content-security policies (YouTube’s with Trusted Types), and drive them like the real sites: in-page navigation, autoplaying videos, a slow-loading feed, YouTube’s Autoplay switch. The mock Instagram’s layout is an educated guess, because the real Instagram needs a login. The mock YouTube copies the component names seen on the real youtube.com, and `npm run smoke:youtube` checks the rules there directly. YouTube sometimes answers automated browsers with a “sorry” page; the smoke script reports those checks as SKIP.

Contributions are welcome, especially selector fixes backed by a report from the popup.

## License

[MIT](LICENSE)
