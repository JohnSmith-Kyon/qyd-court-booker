# QYD Court Booker for Android

Local Windows UI controlling the existing Android WeChat mini-program over USB ADB. No OCR, private API, login extraction, or automatic payment.

## Device setup

1. Run `.\Setup.cmd -WithAdb` from the [project root](../README.md). Enable USB debugging and authorize this PC on the phone.
2. Run `adb devices` with Android SDK Platform-Tools and identify the authorized phone. If ADB is not on PATH, use the full path to `adb.exe`. The installed Python package also provides `.\.venv\Lib\site-packages\adbutils\binaries\adb.exe` on Windows.
3. Double-click `adb\Start.cmd` to open http://127.0.0.1:18765. Under **Device & rehearsal settings**, check the full ADB path and enter the serial from step 2. The browser saves these values when you check readiness.

The service looks for ADB on PATH and leaves the device serial blank by default. To set defaults for this installation, create the ignored file `adb/device.local.json` and restart the ADB service. Both keys are optional. Saved browser settings take precedence.

```json
{
  "adb": "C:/Android/platform-tools/adb.exe",
  "serial": "YOUR_DEVICE_SERIAL"
}
```

Defaults: 三林体育中心室内综合馆, latest date, Sunday, court 11, 12:00–13:00, CNY 60 ceiling. The ceiling is configurable; it is not a quoted venue price. Settings are saved in this browser. The tool never arms itself when launched.

## Before a booking

1. Connect the authorized phone through USB. Keep Windows awake, the phone unlocked, and WeChat in the foreground. Prevent notification overlays and do not operate the phone during a run.
2. In 趣运动, search for 三林体育中心 and leave the venue search results visible. The result must include the exact configured venue name.
3. Click **Check readiness**. This does not navigate or create an order.
4. For Monday's release, leave Sunday as the expected weekday and arm the next Monday at `00:00:00`, Shanghai time. The release-day target is **run date + 6 days**, so Monday November 16 targets Sunday November 22.
5. Watch the monitor. After **Booking locked**, finish payment on the phone before its countdown expires.

**Book now** immediately attempts to create an unpaid order. **Arm scheduled booking** authorizes one attempt at the specified time. **Stop** interrupts between device calls; an in-flight call cannot be undone. After an order attempt, inspect the phone before rerunning. No existing orders are automatically canceled.

## Rehearse without an order

Expand device settings, choose a manual date that is already available, and choose its weekday or Any. Click **Dry run · no order**. It stops after verifying one selected court/time, before submitting the order. Return the phone to search results and clear the manual override before a real run.

## Timing and boundaries

- Persistent uiautomator2 connection; fixed calibrated gestures; no screenshot or OCR analysis in the critical path. Hierarchy reads verify navigation, dates, selection, price, and order details.
- Date and court scrolls use a 0.30-second gesture. Shorter gestures were unreliable in the measured device session. Court scrolls are batched before reading the hierarchy.
- Only the active first WebView is parsed. WeChat caches old pages with plausible bounds, which must not be used for selection checks.
- A stale release date triggers bounded venue re-entry for up to the release grace period; this is not a guaranteed deadline because an in-flight page load can finish later. There is no repeated order creation attempt.
- The final `确认支付` control is explicitly forbidden. `立即支付` on the verified order review page creates the unpaid booking. A nonexpired payment countdown is required for success.
- Diagnostic/result screenshots are written only on failure or completion. They can include information currently visible on your phone; keep the folder private.
- The browser's displayed status is polled separately and does not add device calls. Closing the browser does not stop an armed worker; use **Stop** first.
- Scheduling uses this PC's clock in UTC+8; synchronize Windows time beforehand. The tool does not wake a sleeping PC or unlock a phone. Network/server latency and stock availability still determine success.

## Calibrated scope

The gestures were calibrated on a **1200 × 2670** portrait display for 三林's 13 courts. Other venues, screen sizes, display scaling and changes to the 趣运动 layout require recalibration. Changing the venue field alone does not establish compatibility. Later hours use bounded vertical scrolling and have not been rehearsed on the device.

## Verification

On November 15, 2026, a real-device dry run selected November 20, court 11, 12:00–13:00 in **8.596 seconds**, from venue entry through exact selection verification. Order review guards were also verified on the device without pressing `立即支付`. Earlier manual ADB exploration reached the final payment confirmation page. The finished script has **not** been tested against midnight competition or used to create a live order; its remaining submission path is covered by simulated device tests.

Run tests with the prepared Python interpreter and `python -m unittest discover -s tests -v` from this directory. Fixtures are reduced to relevant UI nodes and contain no phone number.

## Files

- `app.py`: loopback HTTP service, session/Origin checks, single worker.
- `booker.py`: device state machine and booking guards.
- `index.html`, `app.js`, `style.css`: local configuration UI.
- `runtime/`: screenshots and service diagnostics, created on demand.

The local service listens only on 127.0.0.1:18765. To terminate it, first stop any booking from the UI, then run `Stop.cmd`. It only targets this installation's Python service.
