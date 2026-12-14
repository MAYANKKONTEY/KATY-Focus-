# Privacy

KATY Focus collects nothing.

- It makes no network requests of its own and has no server, account or analytics.
- Your choices (which parts to hide, your mode and daily limit) are saved with
  `chrome.storage.sync`. If Chrome sync is on, Chrome copies them to your other
  Chrome browsers; nobody else receives them.
- Today’s time on Instagram and YouTube and the number of block screens are saved with
  `chrome.storage.local`, only on this computer, and start again at midnight.
- It reads Instagram and YouTube pages only inside your browser, to decide what to
  hide. Nothing from those pages is stored or sent anywhere. It does not read your
  watch history, messages or account details.
- “Copy report” in the popup puts a short technical summary on your clipboard so you
  can choose to attach it to a bug report. It is never sent automatically.
- “Export” on the settings page saves your settings to a file on your computer.

Permissions:

| Permission | Why |
|---|---|
| `storage` | Save your choices and today’s time. |
| `alarms` | Restore the toolbar icon when a pause ends. |
| Access to instagram.com | Hide parts of Instagram, check the open Instagram tab from the popup, and reload open Instagram tabs from the welcome page when you ask. |
| Access to www.youtube.com | Hide parts of YouTube, switch off its Autoplay, check the open YouTube tab from the popup, and reload open YouTube tabs from the welcome page when you ask. |
