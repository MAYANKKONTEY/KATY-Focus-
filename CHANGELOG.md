# Changelog

## 0.3.0 (2026-12-14)

**YouTube support.** The same extension now works on www.youtube.com, with its own tab in the popup, its own section on the settings page, its own on/off switch and its own daily limit.

- **Home page:** hide the recommended videos, or open Subscriptions instead.
- **Shorts:** open a Short as a normal video (no swiping to the next one), block Shorts, or leave them. Hide the Shorts button, Shorts shelves, Shorts in search results and the Shorts tab on channels.
- **Watching:** hide related videos, end-screen videos, comments and live chat. Switch off YouTube’s Autoplay (best-effort; if you switch it back on, KATY leaves it on for that video).
- **More:** hide the side menu’s Explore section, block topic pages (Gaming, Trending, Explore) and #hashtag pages, hide the notification bell, grey thumbnails.
- Modes (Gentle, Focused, Strict) now set both sites. The YouTube rules use YouTube’s component names, not English labels, so they work in any language. They were checked against the real youtube.com.
- `npm run smoke:youtube` checks the rules against the real site.

**Bug fixes**

- A page no longer redirects, and a block screen no longer counts, before your saved settings have loaded. Before, a page could be handled with the default settings for a moment (for example, a blocked Short was redirected instead of blocked).
- Videos that a block screen paused or muted are resumed and unmuted when the block screen goes, if KATY was the one that paused or muted them.
- Importing a settings file only takes valid values, says how many settings were loaded, and accepts backups from 0.2.
- Time is counted while a video with sound plays in a visible tab (for example, on a second screen), not only while the window is focused.
- Needs Chrome 105 or newer (the hiding rules use `:has()`).

## 0.2.0 (2026-12-13)

- **Modes:** Gentle, Focused and Strict, one click each, in the popup, the settings page and the welcome page. Changing one option shows "Custom".
- **Daily limit** (10 min to 2 hours): once the day's time is used, everything but Messages closes until midnight. Time is counted only in this browser, only while Instagram is the focused tab, and never behind a block screen.
- **Today panel:** time on Instagram today, a meter towards the limit, and how often KATY stepped in.
- **"Open for 5 min"** on block screens, clickable after a 10-second wait, for that section in that tab only. Can be switched off; Strict mode switches it off.
- **Grey mode:** Instagram in black and white.
- **Pause** for 5 min, 15 min or 1 hour, and a keyboard shortcut (Alt+Shift+K) to pause for 15 minutes or resume.
- **Welcome page** on first install: pick a mode and an optional limit, and reload open Instagram tabs in one click.
- **Settings page** with every option, export and import of settings, and reset.
- Popup redesigned to fit Chrome's 600 px popup height.
- Renamed to KATY Focus.

## 0.1.0 (2026-12-13)

- First version: hide the home feed (or show only accounts you follow); block the Reels tab, Explore, hashtag pages, stories, single reels and profile reels; hide the Reels, Explore and Threads buttons; best-effort hiding of sponsored and suggested posts, the stories bar, account suggestions and "More posts from"; 15-minute pause; "This tab" check with a copyable report.
