<p align="center"><img src="icons/icon-128.png" width="96" height="96" alt="KATY Focus cat logo"></p>

<h1 align="center">KATY Focus</h1>
<p align="center"><b>Instagram without the hooks.</b><br>
A free, open-source Chrome extension that hides Instagram’s feed, Reels, Explore and ads,<br>
and keeps what you came for: messages, search, profiles and the posts people send you.</p>

<p align="center"><a href="https://github.com/MAYANKKONTEY/KATY-Focus-/raw/main/katy-focus.zip"><b>⬇ Download katy-focus.zip</b></a></p>

| Popup | Reels blocked | Daily limit, modes, every option |
|---|---|---|
| ![Popup](docs/screenshots/popup.png) | ![Reels blocked](docs/screenshots/reels-blocked.png) | ![Settings](docs/screenshots/settings.png) |

*Screenshots of Instagram pages come from the automated test page, not the real site.*

## Install in one minute (no coding)

1. [Download katy-focus.zip](https://github.com/MAYANKKONTEY/KATY-Focus-/raw/main/katy-focus.zip) and unzip it.
2. Open `chrome://extensions` and switch on **Developer mode** (top right).
3. Click **Load unpacked** and choose the unzipped folder.
4. A welcome page opens: pick a mode and, if you like, a daily limit. Done.

Made for Chrome 102 or newer. Other Chromium browsers such as Edge and Brave load extensions the same way, but have not been tested.

## What it does

**Three modes, one click each:**

| | Gentle | Focused (default) | Strict |
|---|:-:|:-:|:-:|
| Ads and suggested posts | hidden | hidden | hidden |
| Home feed | only people you follow | hidden | hidden |
| Reels tab and Explore | open | blocked | blocked |
| Reels sent to you | open | open | blocked |
| Stories, hashtag pages, profile Reels | open | open | blocked |
| Grey mode | off | off | on |
| “Open for 5 min” on block screens | yes | yes | no |

Every option can also be switched one by one. Changing one shows the mode as **Custom**.

**Habits:**

- **Daily limit** (10 min to 2 h). When the day’s time is used, everything except Messages closes until midnight. Time counts only while Instagram is the tab in front, and never behind a block screen.
- **Today panel:** minutes on Instagram today, a meter towards your limit, and how often KATY stepped in.
- **Open for 5 min:** a block screen offers a 5-minute pass after a 10-second wait, so opening Reels anyway is a choice, not a reflex.
- **Grey mode:** Instagram in black and white, so it pulls at you less.
- **Pause** for 5 min, 15 min or 1 hour from the toolbar, or press **Alt+Shift+K** to pause for 15 minutes and again to resume (change the key at `chrome://extensions/shortcuts`).

**Always kept:** Messages, search, your profile, other people’s profiles, and a post or reel someone sends you (unless you choose Strict).

## Every option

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
| Offer “Open for 5 min” | on | n/a |

**Page and link address** rules use Instagram’s URLs (`/reels/`, `/explore/`, …), so they keep working when Instagram redesigns its pages.

**Best-effort** rules read the page’s structure (`<main>`, `<article>`, link targets) and English labels such as “Sponsored” and “Suggested for you”. No Instagram class names are used, but these rules can still break when Instagram changes its site, or when Instagram is shown in another language.

## Something not hidden?

On the Instagram tab, click the KATY cat → **This tab** → **Details**. It lists what KATY found on the page. **Copy report** copies that list (no personal data). Paste it into a [new issue](https://github.com/MAYANKKONTEY/KATY-Focus-/issues/new/choose).

## Privacy

Nothing leaves your browser. There is no server, no account, no analytics. Settings are saved with Chrome’s own storage; today’s time is stored only on this computer. See [PRIVACY.md](PRIVACY.md).

## How it works

| File | Job |
|---|---|
| `src/content.css` | Hiding rules, injected before Instagram draws anything so nothing flashes. Each rule waits for an attribute on `<html>`, such as `data-kf-hide-reels-button`. |
| `src/content.js` | Sets those attributes from your settings, follows Instagram’s in-page navigation, shows block screens (pausing and muting their videos), counts time, and enforces the daily limit. |
| `src/routes.js` | Classifies each address (`/reels/…`, `/reel/…`, `/explore/…`, profiles, …) and decides what is blocked. |
| `src/detect.js` | Best-effort marking of sponsored and suggested posts, the stories bar, account suggestions and “More posts from”. It re-checks on every pass, so a mark that stops fitting is removed. |
| `src/settings.js` | Defaults, validation, modes and the option list that every page is built from. |
| `src/background.js` | Adds up today’s time from all tabs, toolbar icon, pause alarm, keyboard shortcut, welcome page. |
| `ui/`, `popup/`, `options/`, `welcome/` | The popup, settings page and welcome page. |

No build step and no dependencies: the folder is the extension.

KATY Focus is inspired by distraction blockers like Unhook for YouTube, but it is not affiliated with Unhook and shares no code with it.

## Develop

```bash
npm test             # unit tests (Node 20+)
npm run test:e2e     # loads the extension in Chromium against a mock Instagram (needs Playwright)
npm run package      # builds katy-focus.zip
npm run icons        # re-renders icons from icons/icon.svg
```

The end-to-end tests serve a **mock** Instagram app at `https://www.instagram.com` with a strict content-security policy, and drive it like the real site: in-page navigation, autoplaying videos, a slow-loading feed. The mock’s layout is an educated guess. Passing tests do not prove that the real Instagram matches it, which is why reports from real use matter.

Contributions are welcome, especially selector fixes backed by a report from the popup.

## License

[MIT](LICENSE)
