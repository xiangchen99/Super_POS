# Golden Dragon POS

Golden Dragon POS is a local desktop register for walk-in and phone pickup orders. Tauri runs the React interface and the Rust register stores orders in SQLite. Card payments are approved on a separate terminal and recorded in the register.

## Run the register

Install [Node.js 22.12 or later](https://nodejs.org/) and the [Tauri desktop prerequisites](https://v2.tauri.app/start/prerequisites/) for your platform. Use the stable Rust toolchain.

```sh
cd my-pos-app
npm ci
npm run tauri -- dev -- -- --demo
```

The demo register has a sample menu and its own database. Omit `-- -- --demo` to open the live register. Close the running window before switching between demo and live. Start the installed app with `--demo` to use the demo register outside development.

## Build desktop packages

Run `npm ci` in `my-pos-app` on the build machine, then use the command for its operating system.

| Platform | Build command | Output |
| --- | --- | --- |
| Windows x64 | `npm run build:win` | Offline NSIS installer in `target/release/bundle/nsis` |
| macOS Apple Silicon | `npm run build:mac` | App bundle and disk image in `target/aarch64-apple-darwin/release/bundle` |
| Linux x64 | `npm run build:linux` | Debian package and AppImage in `target/release/bundle` |

The **Desktop packages** GitHub Actions workflow uploads an installer for each platform. It builds Linux packages on Ubuntu 22.04. The Apple Silicon build targets macOS 13 and later. For external macOS distribution, configure [Developer ID signing and notarization](https://v2.tauri.app/distribute/sign/macos/).

## Set up a register

1. Install the app and start it without the demo flag. Open **Menu**. Add categories, items, and modifiers. Set the store tax rate and mark items as taxable where applicable. Select **Save menu**.
2. Use **Walk-in** to enter items and take payment. Use **Phone pickup** to enter contact details and send an unpaid ticket to the kitchen. Open **Pickups** when the customer arrives.
3. Use the print dialog to select the printer and paper size. If a print job fails or you cancel it, open **Orders** or **Pickups** and print the saved ticket again.
4. Verify both flows offline on the target register before taking live sales. Test the receipt printer, kitchen printer, cash change, and recovery after closing the app with a pending card payment.

When a pending card payment reopens, check the separate terminal for its last transaction. Record approval only after you verify the matching amount. If the terminal did not approve the charge, select **No charge approved** to reopen payment.

## Back up and restore

1. In **Menu**, select **Save backup**. Save the `.sqlite3` file to a separate drive if available. The backup includes the menu, draft, pickup queue, and order history.
2. To restore, record the database path shown under **Register backup** for the register you want to restore. Close the app.
3. Move the current database and any sibling files with the same name and a `-journal`, `-wal`, or `-shm` suffix to a separate folder.
4. Copy the backup to the original database path. Use the exact filename shown in the app. The live file is `register.sqlite3` and the demo file is `demo.sqlite3`.
5. Start the app in the matching mode. Check **Pickups** and **Orders** before you resume sales.

## Remote updates (GitHub Releases)

Deployed registers can update themselves from public GitHub Releases via **Data Manager → Check for Updates** (**数据管理 → 检查更新**). The updater automatically detects Windows (NSIS), macOS (Apple Silicon), or Linux (AppImage), saves a pre-update SQLite backup into `<app_local_data_dir>/backups/`, and leaves `register.sqlite3` and `demo.sqlite3` untouched. Updates are blocked while a card payment is pending.

One-time setup:

1. Generate a signing key pair from `my-pos-app`:
   ```sh
   npm run tauri -- signer generate -w ~/.tauri/golden-dragon.key
   ```
2. Copy the contents of `~/.tauri/golden-dragon.key.pub` into `plugins.updater.pubkey` in `my-pos-app/src-tauri/tauri.conf.json`.
3. In your GitHub repository settings under **Secrets and variables → Actions**, add:
   - `TAURI_SIGNING_PRIVATE_KEY` (contents of `~/.tauri/golden-dragon.key`)
   - `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` (the password you chose, if any)

To publish a new release:

1. Bump the version in `my-pos-app/package.json`, `my-pos-app/src-tauri/Cargo.toml`, and `my-pos-app/src-tauri/tauri.conf.json`.
2. Commit the changes, then tag and push:
   ```sh
   git tag v0.2.0
   git push origin main v0.2.0
   ```
3. The **Release** GitHub Actions workflow builds and signs installers for all three platforms and publishes them along with `latest.json`.

## Verify locally

Run these commands from `my-pos-app`.

```sh
cargo fmt --all --check
cargo test -p golden-dragon-core --locked
npm run build
```
