// src/config/tokens.ts — hex mirror of §2 for code that cannot read CSS (share-card canvas, qrcode, pdf-lib).
export const color = {
  ink: '#0B0B0F', white: '#FFFFFF', violet: '#5B52FF', violetTint: '#6961FF', violetPress: '#4B42E6',
  mist: '#F5F5F7', line: '#E8E8ED', lilac: '#EEEDFF', lilac2: '#DCDAFF', gray: '#76767E', muted: '#66666E',
  success: '#0A7A6E', danger: '#CC1F45', warning: '#A35200',
} as const
/** `color` option of the `qrcode` package: ink modules on white, never violet modules (stack research §8.1). */
export const qrColors = { dark: '#0B0B0FFF', light: '#FFFFFFFF' } as const
