# QYD Court Booker for Windows WeChat

A local frontend for configuring one court and running one scheduled attempt through the user's existing 趣运动 session. The selection path uses normal mini-program queries and handlers without screenshots, OCR or scrolling. Automatic payment and order cancellation are not implemented.

## Start

Double-click `Start.cmd`, or open http://127.0.0.1:18766 if the service is already running. Keep Windows WeChat and 趣运动 logged in. If the debugger has just started, close and reopen the mini-program. Leave it on search results, the venue page, or an empty court grid. Clear any earlier dry-run selection before arming.

Defaults: 三林体育中心室内综合馆, latest released date, Sunday, court 11, **12:00–13:00**, one hour, CNY 60 price ceiling, 15-second release grace. The price ceiling is a configurable limit, not a quoted price. This integration supports this venue's ordinary independent court slots only.

Settings are saved in the browser. Starting the tool never arms it automatically. The earlier Android ADB tool remains separate at port 18765.

The interface defaults to Simplified Chinese. Use **语言 / Language** in the header to switch to English; the browser remembers the choice separately from booking settings. Labels, countdowns, results, known errors and displayed run logs switch immediately, including during an active run. Language changes do not submit an action or alter the armed target. Service logs and diagnostic API paths retain their original text. Refresh an already-open page to load the updated interface.

## Schedule a booking

1. Choose the court, hour, expected weekday and price ceiling. Keep the manual date override empty for the normal release.
2. Click **Check readiness**. It verifies login, page state, an empty selection and the absence of an unpaid order.
3. Set **Run once at**, in **Shanghai time (UTC+8)**. The suggested time is the next Monday at 00:00:00. Monday November 16, 2026 targets Sunday November 22: the target date must be both the latest released date and the run date plus six days.
4. Set **Scheduled action** to **Create unpaid booking · manual payment**, then click **Arm scheduled run**. This authorizes one order attempt at that time. Confirm that the monitor shows an armed run and its target date.
5. Keep the PC awake and do not operate the mini-program during execution. At **Unpaid booking verified**, complete payment manually in WeChat before its countdown expires.

**Book now · unpaid order** starts that same booking flow immediately. It still checks the date and weekday. An existing unpaid order blocks execution; the tool never cancels it. Member-card payment, rescheduling, relays, light-control purchases, extra goods and bundled or multi-hour slots are excluded.

**Stop run** disarms the timer or requests a stop between actions. An in-flight request cannot be undone. If the status is **uncertain**, inspect WeChat before another attempt. The tool does not retry an order request, even after a timeout.

## Rehearse without an order

Expand **Rehearsal & release settings**, enter an already released manual date, and set the matching weekday or **Any · rehearsal**.

- **Query target** only queries availability. It is exploratory and does not enforce the expected weekday or run-date rule.
- **Dry run · no order** queries and selects the exact slot, then stops on the court grid.
- To rehearse the timer, choose **Select only · no order** as the scheduled action and arm a future time.

Selection does not reserve or lock the court. Clear it in WeChat after rehearsal. Clear the manual date override and restore Sunday before a Monday release run.

## Timing, stopping and recovery

The timer runs in the Node service, independently of the browser. Closing or refreshing the browser does not cancel an armed run. Controls are locked while it is active, and the target is copied when armed so later edits cannot change it.

Readiness is checked before arming and again within five seconds of the trigger. At the trigger, the service checks released dates and queries the exact court. If the new date has not appeared, only that read-only lookup is retried, with 500 ms between responses, for the configured grace period. A running network request can extend beyond that period. A sold-out slot, network error or order attempt is not retried. The court grid is refreshed even if it was already open; a new midnight date does not need to exist in the old date-button list.

The service uses this PC's clock interpreted in UTC+8. Synchronize Windows time beforehand. It does not wake a sleeping PC or unlock Windows. A scheduled trigger more than five seconds late stops instead of running a stale booking. These are best-effort Windows timers; network and venue latency still apply.

The run journal in `runtime/last-run.json` records whether an order was attempted and can include the order ID and payment deadline. Keep this file private. A restarted service marks an active run interrupted and **never resumes or rearms it**. Browser preferences are separate from this journal.

While the recorded payment window is open, the visible browser can request a fresh status check for that order. The service verifies the order details before displaying an unpaid reminder. A historical booking alone cannot trigger that reminder. If the status is unverified, check the order in WeChat.

Use **Stop run** first, then `Stop.cmd` to terminate the service and its debugger. Reopen 趣运动 afterward to restore its normal debugger connection. Stopping does not cancel any booking, change global proxy settings, or close unrelated Node applications.

## Implementation and payment boundary

The service discovers the correct mini-program context by app ID, then invokes the inspected request wrapper and page handlers. Authentication and cloud-generated dynamic signatures remain within WeChat; session credentials are not exported to the frontend or saved in the journal. This is not a standalone HTTP client and depends on the current WeChat and mini-program versions.

The normal path is: query → exact selection → native `onSave` to order review → validate venue/date/slot/price → native `onInsertOrder`, once → verify the newly created order ID on `pages/order/pay/pay` and its nonexpired payment window. The review is restricted to ordinary payment mode; member-card booking could charge immediately and is rejected unless the native review can switch to ordinary payment first. No payment-page handler is invoked.

The local HTTP interface exposes connection checks, target queries, run controls and a read-only status check for the recorded order. It accepts no caller-supplied order IDs, arbitrary JavaScript, endpoint URLs or payment commands. Host, Origin and local session token checks protect mutations. Services listen only on 127.0.0.1. Stop requests and per-operation expiry guards also apply inside the mini-program, before later actions.

## Verified on November 15, 2026

Windows WeChat 4.1.15.56, actual mini-program runtime 25799, 趣运动 app ID `wxbb9c3b35727d8ce8`.

A live scheduled dry run selected November 20, court 11, 12:00–13:00, with displayed selection total CNY 46. The browser was closed while armed; the service still ran. The trigger was **15 ms late**, the query took **1268 ms**, and refresh plus selection took **1146 ms**, about **2.41 seconds** combined. Arming and stopping a separate timer also passed. Browser testing reported no JavaScript errors. Observed requests contained no order-creation, order-review, cancellation or payment calls. See `../docs/validation.md` for the sanitized validation record.

The November 15 rehearsal stopped at selection. Simulated page and request tests cover exact-target guards, one insertion attempt, wrong dates, changed prices, member-card rejection and the payment boundary. The rehearsal does not establish performance during a midnight release.

Run the Windows tests from the project root.

```powershell
npm test
```

The automated checks use simulated device state for all order operations. No automated test submits a live order. The interface can be viewed at the local service URL.

## Files and dependencies

- `scheduler.mjs`: one-shot scheduling, target-date guards, release waiting, stop handling and run status.
- `bridge.mjs`: debugger connection and sanitized queries.
- `mini-runtime.mjs`: restricted, guarded operations inside the mini-program.
- `payment-monitor.mjs`: verifies the latest order status and expires reminders.
- `server.mjs`: loopback HTTP API and run journal.
- `index.html`, `app.js`, `style.css`: browser UI and saved preferences.
- `Start.cmd`, `Stop.cmd`: local launch and shutdown helpers.

This client is part of the parent QYD Court Booker project. Run `../Setup.cmd` after a fresh checkout; dependencies live under the project root. The debugger is installed at `../.tools/WMPFDebugger`, with logs in `runtime/`. See `../docs/third-party.md` for the pinned upstream revision, GPL-2.0-only license and Frida checksum. No proxy or trusted-certificate changes are needed.
