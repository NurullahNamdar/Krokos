import type { Clock } from '../domain/types.js';

export const systemClock: Clock = { now: () => new Date() };
