# QYD Court Booker

A local booking assistant for one badminton court and one hour at 三林体育中心室内综合馆. It uses an existing 趣运动 session in WeChat. The Windows client supports Simplified Chinese and English. An Android phone connected over USB can serve as a fallback.

**Booking creates an unpaid order.** Finish payment manually in WeChat. Neither client pays, cancels existing orders, or arms a task on startup. Use **Dry run · no order** for the first rehearsal.

## First setup

Use Windows x64 with Node.js 22+, Git and Windows WeChat. From the project root, run the following in PowerShell.

```powershell
.\Setup.cmd
.\Start.cmd
```

For Android support, install Python 3.11+ with the Windows `py` launcher and run `.\Setup.cmd -WithAdb`. Follow the [device setup instructions](adb/README.md) and launch `.\adb\Start.cmd`.

Setup installs the locked Node dependencies, checks out a pinned debugger, binds both debugger listeners to loopback and verifies the official Frida archive against its published SHA-256. See [external components](docs/third-party.md) for versions and licenses. If the download fails, supply the same archive with `-FridaArchive <path>`. Close both services before rerunning setup.

## Daily use

| Client | Start | Stop | Local address |
| --- | --- | --- | --- |
| [Windows WeChat](windows/README.md) | `Start.cmd` | `Stop.cmd` | http://127.0.0.1:18766 |
| [Android over ADB](adb/README.md) | `adb\Start.cmd` | `adb\Stop.cmd` | http://127.0.0.1:18765 |

Double-click a launcher to start or reopen its service. For Windows, keep WeChat open and reopen 趣运动 after the debugger starts. Leave the mini-program on the search results, venue page or empty court grid. For Android, start on the venue search results. Use only one client for a given booking.

1. Run **Check readiness**. The default target is Sunday, court 11, 12:00–13:00, with a CNY 60 ceiling.
2. Rehearse with an available date and matching weekday. A dry run leaves the slot selected without reserving it. Clear the selection and manual date afterward.
3. For the Monday midnight release, leave the manual date empty. The target is the execution date plus six days in Shanghai time. Arm one run and keep the PC awake.
4. Check the order and pay in WeChat before the countdown ends. If the outcome is uncertain, check WeChat before trying again.

Closing the browser leaves a scheduled task running. Use the UI's Stop action to disarm it before stopping the service. See the [validation history](docs/validation.md) for the scope of past device rehearsals and simulated order tests.

## Tests

From an installation prepared with Setup, run the following commands in the project root. The Python suite also works with a standard Python 3.11+ installation without ADB packages.

```powershell
npm test
py -3 -m unittest discover -s adb\tests -v
```

On a **fresh test-only checkout**, run `npm ci --ignore-scripts` before `npm test`. This replaces `node_modules` and removes the manually installed Frida binding from a working installation. Run `.\Setup.cmd` to restore Windows debugging support.

Tests simulate device and order operations. They do not require WeChat, a connected phone or a live order.

## Local files

Keep the following files out of version control and shared archives.

- `.tools/`, `node_modules/` and `.venv/` contain local dependencies. Recreate them with Setup after moving or cloning the project.
- `adb/device.local.json` optionally stores the ADB path and device serial. Browser preferences are saved separately at each local address.
- `windows/runtime/` can contain order identifiers and debugger logs. `adb/runtime/` can contain screenshots of the phone.

## License

QYD Court Booker is licensed under the [GNU General Public License, version 2 only](LICENSE) (SPDX `GPL-2.0-only`).

[Third-party components](docs/third-party.md) retain their own licenses. Setup downloads WMPFDebugger separately and changes its two WebSocket listeners to bind to the local machine.
