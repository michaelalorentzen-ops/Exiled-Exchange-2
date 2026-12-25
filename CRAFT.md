# EE2 Craft

Independent experimental fork based on EE2 1.0.104. This project is not affiliated with or endorsed by Grinding Gear Games.

## Windows x64

Exit the original EE2 from the system tray, extract the whole archive and run **EE2 Craft.exe**. Select the correct league and keep PoE 2 in windowed or borderless mode. Local builds are unsigned. Upstream automatic updates are disabled. Do not run both overlays at once.

## Compare a crafting base

1. Hover over identified, modifiable normal or magic gear and press **Ctrl + Q**. Change or clear this binding in Settings → Hotkeys if it conflicts with an existing shortcut.
2. Check the base, rarity and minimum item level. Explicit and fractured stats are selected by default. Implicit rolls are optional. Remove the second mod if you want to compare a single valuable roll.
3. Click **Search**. Compare several listings. These are asking prices. A one-mod item can still match two-mod listings. Lower the item level manually if the results are sparse and doing so preserves the crafting tier you need.

Ctrl + D and Ctrl + Alt + D retain their existing behavior. Unsupported items use the standard filters. This build adds no market crawler, price history, profit estimate or automatic game actions. It uses the existing EE2 trade integration. GGG has not approved this fork.

## Build from source

Use Node 24 and npm. In renderer run `npm ci`, `npm test -- --run` and `npm run build`. In main run `npm ci`, `npm run build` and `npm run package -- --win --x64 --dir --publish never`. The output is in main/dist/win-unpacked. Verify both hotkey modes and the selected league in game after updating from upstream.
