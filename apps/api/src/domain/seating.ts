import {
  RESERVATION_RULES,
  SEATING_AREAS,
  SEATING_AREA_PRIORITY,
  SeatingArea,
  type SeatingAreaConfig,
} from '@krokos/shared';

import type { OccupiedSeating } from './types.js';

/**
 * Capacity model: each seating area holds `capacity` covers at once and seats a
 * single party of at most `maxPartySize`. A booking occupies its area for
 * `seatingDurationMinutes`, so two bookings compete for seats when their start
 * times are closer than that.
 */

export interface CapacityOptions {
  readonly areas: Readonly<Record<SeatingArea, SeatingAreaConfig>>;
  readonly priority: readonly SeatingArea[];
  readonly seatingDurationMinutes: number;
}

export const DEFAULT_CAPACITY: CapacityOptions = Object.freeze({
  areas: SEATING_AREAS,
  priority: SEATING_AREA_PRIORITY,
  seatingDurationMinutes: RESERVATION_RULES.seatingDurationMinutes,
});

/**
 * Bookings whose area was cleared by staff still need a seat somewhere; they are
 * counted against the main dining room, which is the conservative choice.
 */
const UNASSIGNED_AREA_FALLBACK: SeatingArea = SeatingArea.INDOOR;

export function coversInUse(
  occupied: readonly OccupiedSeating[],
  area: SeatingArea,
  startMinute: number,
  seatingDurationMinutes: number,
): number {
  let covers = 0;
  for (const seating of occupied) {
    const seatingArea = seating.seatingArea ?? UNASSIGNED_AREA_FALLBACK;
    if (
      seatingArea === area &&
      Math.abs(seating.startMinute - startMinute) < seatingDurationMinutes
    ) {
      covers += seating.partySize;
    }
  }
  return covers;
}

/** Areas that can still seat the party at `startMinute`, in priority order. */
export function availableAreas(
  partySize: number,
  startMinute: number,
  occupied: readonly OccupiedSeating[],
  options: CapacityOptions = DEFAULT_CAPACITY,
): SeatingArea[] {
  return options.priority.filter((area) => {
    const config = options.areas[area];
    if (partySize > config.maxPartySize) {
      return false;
    }
    const inUse = coversInUse(occupied, area, startMinute, options.seatingDurationMinutes);
    return inUse + partySize <= config.capacity;
  });
}

/** The guest's preferred area when it has room, otherwise the first area that does. */
export function chooseSeatingArea(
  partySize: number,
  startMinute: number,
  preference: SeatingArea | null,
  occupied: readonly OccupiedSeating[],
  options: CapacityOptions = DEFAULT_CAPACITY,
): SeatingArea | null {
  const candidates = availableAreas(partySize, startMinute, occupied, options);
  if (preference !== null && candidates.includes(preference)) {
    return preference;
  }
  return candidates[0] ?? null;
}
