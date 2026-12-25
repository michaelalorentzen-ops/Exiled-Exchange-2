# EE2 Craft

Independent experimental fork based on EE2 1.0.104. This project is not affiliated with or endorsed by Grinding Gear Games.

## Windows x64

Exit the original EE2 from the system tray, extract the whole archive and run **EE2 Craft.exe**. Select the correct league and keep PoE 2 in windowed or borderless mode. Local builds are unsigned. Upstream automatic updates are disabled. Do not run both overlays at once.

## Compare a crafting base

1. Hover over identified, modifiable normal or magic gear and press **Ctrl + Q**. Change or clear this binding in Settings → Hotkeys if it conflicts with an existing shortcut.
2. Check the base, rarity and minimum item level. Explicit and fractured stats are selected by default. Implicit rolls are optional. Remove the second mod if you want to compare a single valuable roll.
3. Click **Search**. Compare several listings. These are asking prices. A one-mod item can still match two-mod listings. Lower the item level manually if the results are sparse and doing so preserves the crafting tier you need.

Ctrl + D and Ctrl + Alt + D retain their existing behavior. Unsupported items use the standard filters. This build adds no market crawler, profit estimate or automatic game actions. It uses the existing EE2 trade integration. GGG has not approved this fork.

## Build from source

Use Node 24 and npm. In renderer run `npm ci`, `npm test -- --run` and `npm run build`. In main run `npm ci`, `npm run build` and `npm run package -- --win --x64 --dir --publish never`. The output is in main/dist/win-unpacked. Verify both hotkey modes and the selected league in game after updating from upstream.

## Craft 2

If a unique such as Chernobog's Pillar has zero listings, confirm the league in the result panel. **All variants** searches the unique name across instant and online listings. It includes other bases and corrupted items. Use **Restore filters** to compare the original version. **Open Trade here** opens a zero-result query inside the overlay. New profiles default to Instant or Online. Existing profiles retain their settings.

**Price history** shows the latest 12 samples for the same realm, league and query. Each currency has a separate low and median of up to five lowest offers from distinct sellers in the fetched listings. Own offers marked by EE2, removed items and missing prices are excluded. Configure your account name in Settings for own-offer detection. Numbers are asking prices. A fresh sample is saved at most once per five minutes, after a successful item search. Bulk exchange results are excluded.

SQLite stores query hashes, timestamps and aggregate prices in the EE2 Craft user data directory (craft-history.sqlite). It keeps at most 5,000 samples and drops samples older than 30 days on the next write. Close the app and remove this file to reset history. No history is uploaded.

Run `node build/history.test.cjs` in main to test the database and local API.
