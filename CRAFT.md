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

## Transmute odds (craft.3)

Press Ctrl + Q over a clean white item before Search. Pick Perfect (default), Greater or Normal. Select whole tiers to see the chance of hitting any selected tier. Filtering hides rows without removing selections. Hover for minimum level and weight. Bases defaults to six independent attempts on the same base and item level. Search still compares the actual item and closes the odds panel.

The offline model assumes one weighted draw across ordinary prefixes and suffixes, excluding tiers above item level. For a minimum mod level of 70 or 44 it keeps qualifying tiers in each family, falling back to the highest accessible tier if none qualify. T1 means the highest tier in the full family. Each probability is weight divided by total eligible weight. Batch probability is 1 − (1 − p)^n. This does not estimate rolls within a tier, sale prices or profit.

Snapshot assembled 2026-12-25 from [PoE2DB](https://poe2db.tw/us/Helmets_int) normal mod tables by class, with weights from [PoE Crafting Solver](https://poecraftingsolver.com/mods/two-hand-swords/) for incomplete tables and jewellery, and estimates for glove crit and body ES recharge from [POE2 HTC](https://github.com/Dboire9/POE2_HTC). The data file stores family side (1 prefix, 2 suffix) and ascending [level, weight, English description] tuples. Pools index these families. Inferred weights, especially on swords, can change the whole denominator. Estimates are unofficial and may become stale after a patch.

Only standard class pools are modeled. Special base restrictions, omens, catalysts and other weight changes are outside this model. Unknown pools, sceptres, detected socketed augments and restricted spell bases are skipped. Mod descriptions are in English.

## Profit and comparison (craft.4)

1. Press Ctrl + Q on a clean white base. Pick an orb, set the number of identical bases and tick target tiers under Odds. Use Profit before the standard Search button.
2. Set the base cost in Exalted Orbs. Use Check base for a listing estimate or enter what you could sell the unrolled base for. Zero measures only additional cash cost on a self-found base. Check the orb cost and replace it if needed. The default uses the EE2 poe.ninja feed when available. A manual divine exchange rate affects future checks only.
3. Press Check Trade beside a target or enter its expected selling price in ex. A check replaces the previous field. Set Discount to reduce all selling prices by a percentage. Entering 15 assumes 85% of each listing price is realized. This models no listing time, fees, crafting after the first orb or probability of finding a buyer.
4. Compare all orbs uses the same tiers, base price, discount and sale prices, with the eligible weights for each orb. Missing prices are excluded from the return. The highest net estimate can still lose money. Break-even is the average realized price required across priced hits. Max base price is expected proceeds less orb cost. A negative ceiling means even a free base is insufficient under those assumptions.
5. Save plan records a local snapshot for the current realm, league, base, item level and orb. Compare ranks saved estimates by expected net ex per attempt. Saving again replaces that combination. Up to 30 plans are stored in EE2 settings. Opening a matching white base restores targets and recent prices. After one hour only targets and settings are restored. Compare retains dated snapshots until removed or replaced.

Each price button runs a single user-initiated search through EE2's existing Trade cache and rate limiter. It requests available listings for the exact base, at least the current item level, normal or magic rarity and the chosen stat range. Ambiguous or multi-stat targets need manual prices. The first ten results are sampled, ignoring extra explicit lines and detected special modifications. This cannot fully control for implicit rolls, quality, sockets or hidden differences. Prices with missing exchange rates are skipped. The estimate uses the median of up to five cheapest distinct sellers after conversion. Fewer than three sellers requires manual entry. Changing tabs, ticking targets and calculating returns do not trigger additional Trade searches.

Expected net per attempt = sum of probability times price over priced tiers, reduced by the discount, minus base and orb costs. All other outcomes contribute zero. A missing price is unknown, so this is a partial scenario. The chance of no priced hit is a separate statistic from the chance of losing money.

## Suggested hits (craft.5)

Ctrl + Q on a supported white base shows three suggested targets before you select anything. New plans start with those targets checked. Your existing drafts and saved choices take precedence. Select top 3 resets your selection to the displayed suggestions. The Profit tab still supports individual price checks.

The initial shortlist uses item class, accessible tiers and simple priorities such as movement speed on boots, skills and damage on weapons, or minions and energy shield on a pure ES helmet. The rules are heuristic. They cannot establish which unpriced mod is most valuable. Where prices exist, gross expected contribution per orb (tier probability times asking price or input) takes precedence. This is before costs and discounts. The header shows how many suggested hits have prices.

Auto Trade is on by default and can be turned off in Odds. A craft check can make one grouped Trade search and fetch up to ten listings through EE2, for up to three uniquely identifiable single-stat tiers. Only clean single-line matches with the corresponding stat are grouped. The cheapest ten across the group can all match the same tier. Missing data and thin samples do not prove a mod has no value. Three distinct usable sellers are needed to fill an empty price. Saved and manual inputs take precedence. Combined samples are cached for five minutes in memory. No scheduled searches or game actions are added.
