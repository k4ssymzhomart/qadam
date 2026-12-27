/**
 * Does the tick run `run_retention()`? Phase 1 found pg_cron available, on the local stack and on the hosted project: its
 * job `qadam-retention` does it every night at 02:15 in Almaty (PROGRESS.md › P1, `20261215001400_retention.sql`). `true`
 * only for a database without pg_cron.
 */
export const RETENTION_IN_TICK: boolean = false
