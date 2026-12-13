# KATY Focus: Instagram without the hooks

A free Chrome extension that does for Instagram what distraction blockers like
Unhook do for YouTube. It hides the feed, Reels, Explore, and suggested and
sponsored posts, and leaves the parts you open Instagram on purpose for:
messages, search, profiles, and the posts people send you.

![Popup](docs/screenshots/popup.png)

| Reels tab blocked | Home feed hidden |
|---|---|
| ![Reels blocked](docs/screenshots/reels-blocked.png) | ![Feed hidden](docs/screenshots/home-feed-hidden.png) |

*Screenshots are from the automated test page, not from the real Instagram.*

## Install (no coding)

1. Download `katy-focus-0.1.0.zip` and unzip it.
2. Open `chrome://extensions` and switch on **Developer mode** (top right).
3. Click **Load unpacked** and choose the unzipped folder.
4. Pin the cat in the toolbar and open instagram.com. Tabs that were already
   open need one reload.

## What it can hide

| Option | On by default | How it works |
|---|---|---|
| Home feed: Hide / Following only / Show | Hide | page address |
| Stories bar | off | best-effort |
| Suggested posts | on | best-effort |
| Sponsored posts | on | best-effort |
| Videos and reels in the feed | off | best-effort |
| “Suggested for you” accounts | on | best-effort |
| Reels tab (the endless scroll) | on | page address |
| Reels button in the menu | on | link address |
| Reels opened from a link | off | page address |
| Reels tab on profiles | off | page and link address |
| Explore grid (search still works) | on | page address |
| Explore button | on | link address |
| Hashtag and place pages | off | page address |
| Stories and highlights | off | page address |
| “More posts from …” under a post | on | best-effort |
| Threads link | off | link address |

Also: one master switch, **Pause 15 min** (ends on its own), a grey toolbar
icon while off or paused, and light and dark themes.

**Page address / link address** rules use Instagram's URLs (`/reels/`,
`/explore/`, …). They keep working when Instagram redesigns its pages.

**Best-effort** rules read the page's structure (`<main>`, `<article>`, link
targets) and English labels such as “Sponsored” and “Suggested for you”.
Instagram's class names are machine-generated, so none are used, but these
rules can still break when Instagram changes its site or when Instagram is
shown in another language.

## Something not hidden?

Open the popup on the Instagram tab. **This tab** shows what the extension
found on the page: the main column, posts, buttons, and each best-effort match.
**Copy report** copies that summary (no personal data) so it can be attached to
a bug report.

## How it works

| Piece | Job |
|---|---|
| `src/content.css` | Hiding rules. Chrome injects them before Instagram draws anything, so hidden parts never flash. Each rule waits for an attribute on `<html>`, such as `data-kf-hide-reels-button`. |
| `src/content.js` | Sets those attributes from your settings, follows Instagram's in-page navigation (it never reloads), covers blocked sections with a full-page screen, and pauses and mutes their videos. |
| `src/routes.js` | Classifies each address (`/reels/…`, `/reel/…`, `/explore/…`, profiles, …) and decides whether it is blocked. |
| `src/detect.js` | Best-effort marking of sponsored and suggested posts, the stories bar, account suggestions and “More posts from”. It re-checks on every pass, so a mark that stops fitting is removed. |
| `popup/` | Settings, pause, and the **This tab** check. |
| `src/background.js` | Toolbar icon state and the end of a pause. |

No build step and no dependencies: the folder is the extension.

Unhook's EULA does not allow copying or adapting its code. This extension
follows the same general pattern (CSS keyed on `<html>` attributes, settings in
`chrome.storage.sync`) but was written from scratch. It is not affiliated with
Unhook.

## Develop

```bash
npm test             # unit tests (Node 20+)
npm run test:e2e     # loads the extension in Chromium against a mock Instagram (needs Playwright)
npm run package      # dist/katy-focus-<version>.zip
npm run icons        # re-render icons from icons/icon.svg
```

The end-to-end tests serve a **mock** Instagram app at `https://www.instagram.com`
with a strict content-security policy, and drive it like the real site
(`history.pushState` navigation, autoplaying videos). The mock's layout is an
educated guess. Passing tests do not prove that the real Instagram matches it.

## Privacy

Nothing is collected or sent anywhere. See [PRIVACY.md](PRIVACY.md).

## License

MIT
