# Sensibull MTM & Expiry Profit Recorder

Chrome (Manifest V3) extension for https://web.sensibull.com/option-strategy-builder

## Install
1. Unzip this folder.
2. Open `chrome://extensions`, turn on **Developer mode**.
3. Click **Load unpacked** and pick the unzipped folder.
4. Open the Sensibull option strategy builder (e.g. `?instrument_symbol=NIFTY`). Refresh if it was already open.

## Use
- A **Record MTM and expiry Profit** button appears right after `#acr-history`
  (fallback: `#acr-open`, then the Greeks table row).
- Click it: set date/time (defaults to now), pick expiry, enter Expiry profit, MTM and India VIX, then **Save**.
- **Show graph** opens a second modal: date/time on X, MTM on Y, for the selected expiry. Hover a point for details.
- Graph modal also has **Export JSON backup** and **Import JSON**.

## Storage
Records live in `chrome.storage.local` (with `unlimitedStorage`). Clearing cookies, site data,
history or Ctrl+Shift+Del does not touch it. It is removed only if you remove the extension or
clear its storage manually. Use Export JSON as a backup.

## Notes
- Current expiry is read from the page expiry selector (structural XPath first, then stable-class fallback, so Sensibull class-name changes do not break it). The main-page table shows only that expiry.
  If the right one is missing, choose **Other date...** and pick it.
- Record fields: date/time, symbol, expiry, expiry profit, MTM, India VIX.
