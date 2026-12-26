/**
 * What the systems are called, without loading a single one of them.
 *
 * The gallery's page lists its routes at build time, in a scope where only
 * imports exist, and has no business pulling two generators through the server
 * to learn two words. The same reason ../clocksdev/names.ts is on its own.
 */
export const SYSTEM_IDS = ["readout", "mechanism"] as const;
