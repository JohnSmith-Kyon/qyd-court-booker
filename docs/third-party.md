# External components

## WMPFDebugger

- Source: https://github.com/evi0s/WMPFDebugger
- Pinned revision: `9be0b2d0bd9875bd21a104a2279ad4304b46388b`
- Upstream license: GPL-2.0-only. The downloaded source retains its LICENSE and notices.
- Setup changes the two WebSocket listeners in `src/index.ts` to bind to `127.0.0.1`.
- Setup downloads the source into the ignored `.tools/WMPFDebugger` directory. The repository does not include the upstream source or its installed dependencies.

## Frida

- Official release: https://github.com/frida/frida/releases/tag/17.18.0
- Native asset: `frida-v17.18.0-napi-v8-win32-x64.tar.gz`
- Published SHA-256: `db67a1d9cd2f6b24df699406fadd6022571ad7c00e6c4782f634039da7c0302c`
- Setup verifies the archive before extracting the binding into ignored `node_modules/frida`.

Other Node dependencies and their integrity values are recorded in `package-lock.json`. Python dependency versions are listed in `adb/requirements.txt`. Each third-party component retains its own license; see its installed package/source notices.
