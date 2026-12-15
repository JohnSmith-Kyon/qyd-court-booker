# Validation history

## Before migration: November 15, 2026

- Windows WeChat 4.1.15.56; mini-program runtime 25799.
- Scheduled selection rehearsal: November 20, court 11, 12:00–13:00, displayed total CNY 46.
- Trigger delay: 15 ms; date/table query: 1268 ms; selection: 1146 ms.
- Closing the browser while armed did not prevent execution. Stopping a separate timer prevented execution.
- No order creation, order review, cancellation or payment request was observed during that rehearsal.
- Chinese/English defaults, persistence, parameter preservation and mobile layout were checked in a browser without device actions.
- ADB selection rehearsal previously completed in 8.596 seconds. Its final order path is covered by simulated device tests.

These are warm-session observations, not midnight competition benchmarks. The finished Windows order-creation path has not been exercised against a live order.

## Migration checks

- 28 JavaScript checks and 13 Python checks passed from the relocated project.
- Dependencies installed in the new project without relying on the former workspace.
- Both HTTP services started from the new paths on their original loopback ports.
- The relocated debugger loaded against runtime 25799 with loopback-only listeners.
- Migration checks stopped before reconnecting to the mini-program or attempting a selection or order.
- Startup/stop script parsing, dependency imports and the debugger help command were verified.
