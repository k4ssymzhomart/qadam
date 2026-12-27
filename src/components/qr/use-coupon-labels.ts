'use client'
import { useTranslations } from 'next-intl'
import type { CouponScannerLabels } from './scanner-view'

/** The texts of `ScannerView mode="coupon"` (docs/04 §4.7). */
export function useCouponLabels(): CouponScannerLabels {
  const t = useTranslations('launch.scan')
  const camera = useTranslations('scan.camera')
  return {
    explainerTitle: t('camTitle'),
    explainerBody: t('camBody'),
    allow: t('camAllow'),
    hint: t('hint'),
    view: camera('view'),
    starting: camera('starting'),
    checking: t('checking'),
    slow: t('slow'),
    torch: t('torch'),
    manual: t('manual'),
    denied: t('deniedTitle'),
    deniedIphone: t('deniedIos'),
    deniedAndroid: t('deniedAndroid'),
    retry: t('retry'),
    busy: t('camBusy'),
    noCamera: t('noCamera'),
    unsupported: camera('unsupported'),
    failed: camera('failed'),
    offline: t('offlineTitle'),
    offlineBody: t('offlineBody'),
    safariTip: t('camIosTip'),
  }
}
