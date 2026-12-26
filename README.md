# Sensibull MTM & Expiry Profit Recorder

Chrome extension (Manifest V3) for the Sensibull option strategy builder (`https://web.sensibull.com/option-strategy-builder`). Version 1.2.2.

## Features

- **Record MTM and expiry Profit** button: saves date and time, expiry, expiry profit, MTM, India VIX and NIFTY.
- **NIFTY auto-fill:** read from the page when the record box opens and after each save. You can edit it before saving. MTM, expiry profit and India VIX are typed by hand.
- **Records table** for the current expiry, with delete.
- **Graph** of MTM against time for the selected expiry. The tooltip shows expiry profit, India VIX and NIFTY.
- **NIFTY and India VIX range lines** for the expiry selected on the page:
  - Line start and end: lowest and highest value
  - Open: value in the earliest record of that expiry
  - Current: live NIFTY from the page. If it cannot be read, and always for India VIX, the last saved value is shown as "Last".
- **Export / Import** of records as JSON.

## Install or update

1. Put `manifest.json` and `content.js` in the extension folder.
2. Open `chrome://extensions` and turn on Developer mode.
3. New install: click **Load unpacked** and pick the folder. Update: click **Reload**.
4. Refresh the Sensibull tab.

**Do not click Remove to update.** Removing the extension deletes all saved records. Export a backup first.

## Data

Records are stored in `chrome.storage.local`. Each record:

```json
{
  "id": "uuid",
  "ts": 1798108353000,
  "symbol": "NIFTY",
  "expiry": "2027-01-05",
  "expiryProfit": 47490,
  "mtm": 10215,
  "vix": 12.66,
  "nifty": 25280.4,
  "savedAt": 1798108369742
}
```

`ts` and `savedAt` are milliseconds since 1970 (UTC).

## Import behaviour

Records are matched on symbol, time and expiry.

- No match: the record is added.
- Match, and the stored record has no `nifty`: only `nifty` is filled in.
- Otherwise: skipped. Existing values are never overwritten.

## If something stops showing

The extension finds elements by their position on the page, so a Sensibull redesign can break it. Update these constants in `content.js`:

| Constant | Used for |
|---|---|
| `NIFTY_XPATH` | NIFTY spot value |
| `RANGE_XPATH` | Box where the range lines appear |
| `EXPIRY_XPATH` | Selected expiry (has a fallback search) |
| `ANCHOR_SELECTORS` | Position of the record button |

## Known limitation

NIFTY is required when saving, and auto-fill works only for the `NIFTY` symbol. For other symbols, type the NIFTY value by hand.
