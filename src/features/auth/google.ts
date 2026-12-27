/**
 * For `signInWithOAuth`: Google shows its list of accounts each time. Without it a phone on which somebody has signed in here
 * before comes straight back with their account, and the next student gets the coupon of the last one (docs/04 FM-24, FM-42).
 */
export const chooseAccount = { prompt: 'select_account' }
