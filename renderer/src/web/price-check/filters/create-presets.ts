import {
  createFilters,
  CreateOptions as CreateFiltersOptions,
} from "./create-item-filters";
import {
  createExactStatFilters,
  initUiModFilters,
} from "./create-stat-filters";
import { sumStatsByModType } from "@/parser/modifiers";
import { ItemCategory, ItemRarity, ParsedItem, itemIsModifiable } from "@/parser";
import { FilterTag, type FilterPreset } from "./interfaces";
import { ARMOUR, WEAPON, ACCESSORY } from "@/parser/meta";
import { createUniquePresets, PRESET_UNIQUES } from "./create-unique-filters";
import { hasCraftingValue, likelyFinishedItem } from "./common";

const ROMAN_NUMERALS = ["I", "II", "III", "IV", "V"];

type CreatePresetsOptions = Omit<CreateFiltersOptions, "exact"> & {
  searchStatRange: number;
  defaultAllSelected: boolean;
  craftCheck?: boolean;
};

export function supportsCraftCheck(item: ParsedItem): boolean {
  return Boolean(
    item.category &&
    item.itemLevel &&
    !item.isUnidentified &&
    !item.isUnmodifiable &&
    itemIsModifiable(item) &&
    (item.rarity === ItemRarity.Normal || item.rarity === ItemRarity.Magic) &&
    (WEAPON.has(item.category) ||
      ARMOUR.has(item.category) ||
      ACCESSORY.has(item.category) ||
      item.category === ItemCategory.Quiver),
  );
}

export function createPresets(
  item: ParsedItem,
  opts: CreatePresetsOptions,
): { presets: FilterPreset[]; active: string } {
  if (opts.craftCheck && supportsCraftCheck(item)) {
    const filters = createFilters(item, { ...opts, exact: true });
    const stats = createExactStatFilters(item, item.statsByType, {
      ...opts,
      searchStatRange: 0,
    });
    filters.itemLevel = { value: item.itemLevel!, disabled: false };
    for (const stat of stats) {
      stat.disabled =
        stat.tag !== FilterTag.Explicit && stat.tag !== FilterTag.Fractured;
    }
    const id = "filters.preset_base_item";
    return { active: id, presets: [{ id, filters, stats }] };
  }

  // logbooks aren't real anymore
  if (item.info.refName === "logbook here") {
    return {
      active: ROMAN_NUMERALS[0],
      presets: item.logbookAreaMods!.map<FilterPreset>((area, idx) => ({
        id: ROMAN_NUMERALS[idx],
        filters: createFilters(item, { ...opts, exact: true }),
        stats: createExactStatFilters(item, sumStatsByModType(area), opts),
      })),
    };
  }

  if (
    item.isUnidentified ||
    item.rarity === ItemRarity.Normal ||
    (!item.info.craftable && item.rarity !== ItemRarity.Unique) ||
    ((item.category === ItemCategory.Flask ||
      item.category === ItemCategory.Relic ||
      item.category === ItemCategory.SanctumRelic ||
      item.category === ItemCategory.Tincture ||
      item.category === ItemCategory.Map ||
      item.category === ItemCategory.MemoryLine ||
      item.category === ItemCategory.Invitation ||
      item.category === ItemCategory.HeistContract ||
      item.category === ItemCategory.HeistBlueprint ||
      item.category === ItemCategory.Sentinel ||
      item.category === ItemCategory.Tablet ||
      item.category === ItemCategory.Wombgift ||
      item.category === ItemCategory.AssassinCoin) &&
      item.rarity !== ItemRarity.Unique) ||
    (item.category === ItemCategory.Currency && item.trials?.numberOfTrials)
  ) {
    return {
      active: "filters.preset_exact",
      presets: [
        {
          id: "filters.preset_exact",
          filters: createFilters(item, { ...opts, exact: true }),
          stats: createExactStatFilters(item, item.statsByType, opts),
        },
      ],
    };
  }

  if (PRESET_UNIQUES.has(item.info.refName)) {
    return createUniquePresets(item, opts);
  }

  // TODO: pseudo change here
  const pseudoPreset: FilterPreset = {
    id: "filters.preset_pseudo",
    filters: createFilters(item, { ...opts, exact: false }),
    stats: initUiModFilters(item, opts),
  };

  // Apply augments if we should
  // if (
  //   (item.rarity === ItemRarity.Magic || item.rarity === ItemRarity.Rare) &&
  //   pseudoPreset.filters.itemEditorSelection &&
  //   !pseudoPreset.filters.itemEditorSelection.disabled &&
  //   opts.autoFillEmptyAugmentSockets
  // ) {
  //   handleApplyItemEdits(
  //     pseudoPreset.stats,
  //     item,
  //     pseudoPreset.filters.tempAugmentStorage ?? [],
  //     opts.autoFillEmptyAugmentSockets ?? "None",
  //   );
  // }

  if (likelyFinishedItem(item) || !hasCraftingValue(item)) {
    return { active: pseudoPreset.id, presets: [pseudoPreset] };
  }

  const baseItemPreset: FilterPreset = {
    id: "filters.preset_base_item",
    filters: createFilters(item, { ...opts, exact: true }),
    stats: createExactStatFilters(item, item.statsByType, opts),
  };

  return {
    active: pseudoPreset.id,
    presets: [pseudoPreset, baseItemPreset],
  };
}
