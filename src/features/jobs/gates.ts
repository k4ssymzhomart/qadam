// When a scheduled task may run, by the clock in Almaty (docs/03 §12.7). Pure. How often it runs is `claim_job`'s part.
import type { AlmatyClock } from '@/lib/almaty'

export type Gate = (clock: AlmatyClock) => boolean

export const always: Gate = () => true
/** 08:00–21:59. The nudges of the staff keep to it too: their messages leave at once, and nobody is written to at night. */
export const outsideQuietHours: Gate = ({ quiet }) => !quiet
/** 18:00–21:59: a scheduler that comes late still has its evening. */
export const inTheEvening: Gate = ({ hour }) => hour >= 18 && hour < 22
export const onSundayEvening: Gate = (clock) => clock.weekday === 0 && inTheEvening(clock)
