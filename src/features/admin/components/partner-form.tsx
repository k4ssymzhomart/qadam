'use client'
import { useTranslations } from 'next-intl'
import { useId, useRef, useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { ErrorSummary } from '@/components/ui/error-summary'
import { FormSheet } from '@/components/ui/form-sheet'
import { Glyph } from '@/components/ui/glyph'
import { ListRow } from '@/components/ui/list-row'
import { SelectField } from '@/components/ui/select-field'
import { TextField } from '@/components/ui/text-field'
import { useToast } from '@/components/ui/toast'
import { VisuallyHidden } from '@/components/ui/visually-hidden'
import type { ActionResult } from '@/lib/errors'
import { useAct } from '@/lib/use-act'
import { useSheet, type SheetState } from '@/lib/use-sheet'
import { createPartner, setPartnerAsset, updatePartner } from '../partner-actions'
import { readPicture, uploadPicture, type Picture } from '../partner-picture'
import {
  PARTNER_FILE,
  PARTNER_KINDS,
  PARTNER_NAME,
  type PartnerAsset,
  type PartnerField,
  type PartnerKind,
  type PartnerRow,
} from '../partner-rules'
import { useFieldErrors } from '../use-field-errors'
import { PartnerPicture } from './partner-picture'

/** «Добавить партнёра» (P7-S3) [F4.2, P2.3] */
export function AddPartner({ nextOrder }: { nextOrder: number }) {
  const t = useTranslations('admin.partners')
  const { value, show, sheet } = useSheet<true>()
  return (
    <>
      <Button size="md" onClick={() => show(true)} data-testid="partners-add">
        {t('add')}
      </Button>
      {value && <PartnerForm nextOrder={nextOrder} sheet={sheet} />}
    </>
  )
}

type EditPartnerProps = {
  partner: PartnerRow
  /** On a card: the partner itself opens its form. Without it «Изменить» */
  row?: { leading: ReactNode; sublabel: string }
}

export function EditPartner({ partner, row }: EditPartnerProps) {
  const t = useTranslations('admin.partners')
  const { value, show, sheet } = useSheet<true>()
  const opener = { onClick: () => show(true), 'data-testid': 'partner-edit' }
  return (
    <>
      {row ? (
        <ListRow
          {...row}
          // 16rem: only text at 200 % on a phone is that narrow. The name then needs the room of the picture
          className="@max-[16rem]:[&>button>:first-child]:hidden"
          label={
            <>
              <VisuallyHidden>{t('change')} </VisuallyHidden>
              <span className="text-body-strong">{partner.name}</span>
            </>
          }
          {...opener}
        />
      ) : (
        <Button variant="soft" size="sm" {...opener}>
          {t('change')}
          <VisuallyHidden> {partner.name}</VisuallyHidden>
        </Button>
      )}
      {value && <PartnerForm partner={partner} sheet={sheet} />}
    </>
  )
}

type Field = PartnerField | PartnerAsset
const ASSETS: PartnerAsset[] = ['seal', 'logo']
/** In the order of the form */
const LABEL = {
  slug: 'slug',
  nameRu: 'nameRu',
  nameKk: 'nameKk',
  nameEn: 'nameEn',
  kind: 'kindLabel',
  website: 'website',
  order: 'order',
  isActive: 'active',
  seal: 'seal',
  logo: 'logo',
} as const satisfies Record<Field, string>
const FIELDS = Object.keys(LABEL) as Field[]

type PartnerFormProps = {
  partner?: PartnerRow
  /** Of a new partner: behind all others */
  nextOrder?: number
  sheet: SheetState
}

function PartnerForm({ partner, nextOrder, sheet }: PartnerFormProps) {
  const t = useTranslations('admin.partners')
  const tAdmin = useTranslations('admin')
  const tSettings = useTranslations('settings')
  const tUi = useTranslations('ui')
  const toast = useToast()
  const [values, setValues] = useState({
    slug: partner?.slug ?? '',
    nameRu: partner?.nameRu ?? '',
    nameKk: partner?.nameKk ?? '',
    nameEn: partner?.nameEn ?? '',
    kind: partner?.kind ?? ('company' as PartnerKind),
    website: partner?.website ?? '',
    order: String(partner?.order ?? nextOrder ?? ''),
    isActive: partner?.isActive ?? true,
  })
  /** The partner in the database. A new one is there before its pictures, also when one of them does not arrive. */
  const [stored, setStored] = useState(partner?.id)
  const [pictures, setPictures] = useState<Partial<Record<PartnerAsset, Picture & { sent?: true }>>>({})
  /** What was picked and is none */
  const [bad, setBad] = useState<Partial<Record<PartnerAsset, string>>>({})
  const [reading, setReading] = useState<PartnerAsset | null>(null)
  const [pending, act] = useAct()
  const rules: Partial<Record<Field, string>> = {
    slug: tAdmin('schools.slugHint'),
    nameRu: tAdmin('nameHint'),
    order: t('orderHint'),
  }
  const { errors, refused, edited, retry, onError } = useFieldErrors<Field>(rules)
  const set = (field: PartnerField, value: string | boolean) => {
    setValues((all) => ({ ...all, [field]: value }))
    edited(field)
  }
  const wrong = FIELDS.filter((field) => refused[field]).map((field) => ({
    fieldId: `partner-${field}`,
    message: t(LABEL[field]),
  }))

  const pick = async (asset: PartnerAsset, file: File) => {
    setReading(asset)
    const picture = await readPicture(file).catch(() => undefined) // it is no longer where it was, or in a cloud
    if (picture) {
      setPictures((all) => ({ ...all, [asset]: picture }))
      edited(asset)
    }
    setBad((all) => ({ ...all, [asset]: picture ? undefined : t(picture === null ? 'badFile' : 'uploadFailed') }))
    setReading(null)
  }

  /** What was picked and is not there yet; the first refusal ends it. */
  const send = async (partnerId: string): Promise<ActionResult> => {
    for (const asset of ASSETS) {
      const picture = pictures[asset]
      if (!picture || picture.sent) continue
      const path = await uploadPicture(values.slug.trim(), asset, picture)
      const kept = path && (await setPartnerAsset({ partnerId, asset, path }))
      if (!kept) return { ok: false, error: { key: 'admin.partners.uploadFailed', field: asset } }
      if (!kept.ok) return { ok: false, error: { ...kept.error, field: asset } }
      setPictures((all) => ({ ...all, [asset]: { ...picture, sent: true } }))
    }
    return { ok: true, data: undefined }
  }
  /** The partner first, then its pictures: their address begins with the short name. */
  const save = async (): Promise<ActionResult> => {
    if (stored) {
      const changed = await updatePartner({ partnerId: stored, ...values })
      return changed.ok ? send(stored) : changed
    }
    const made = await createPartner(values)
    if (!made.ok) return made
    setStored(made.data.id)
    const sent = await send(made.data.id)
    if (!sent.ok) toast.show({ message: t('added') }) // it is there all the same; from now on the form changes it
    return sent
  }

  const text = (field: 'slug' | 'nameRu' | 'nameKk' | 'nameEn' | 'website' | 'order') => ({
    id: `partner-${field}`,
    label: t(LABEL[field]),
    hint: rules[field],
    error: errors[field],
    value: values[field],
    onChange: (e: { target: { value: string } }) => set(field, e.target.value),
    'data-testid': `partner-${field}`,
  })
  return (
    <FormSheet
      {...sheet}
      size="tall"
      width={640}
      title={t(stored ? 'edit' : 'add')}
      submitLabel={tSettings('save')}
      submitTestId="partner-save"
      pending={pending || reading !== null}
      onSubmit={() => {
        retry()
        setBad({})
        return act(save, { done: stored ? tUi('saved') : t('added'), onOk: sheet.onClose, onError })
      }}
      data-testid="partner-form"
    >
      <ErrorSummary title={tAdmin('schools.fieldsToCheck', { n: wrong.length })} errors={wrong} />
      <TextField {...text('slug')} autoCapitalize="none" autoCorrect="off" spellCheck={false} />
      <TextField {...text('nameRu')} />
      <TextField {...text('nameKk')} optional maxLength={PARTNER_NAME.max} />
      <TextField {...text('nameEn')} optional maxLength={PARTNER_NAME.max} />
      <SelectField
        id="partner-kind"
        label={t('kindLabel')}
        options={PARTNER_KINDS.map((kind) => ({ value: kind, label: t(`kind.${kind}`) }))}
        value={values.kind}
        onChange={(kind) => set('kind', kind)}
        error={errors.kind}
        data-testid="partner-kind"
      />
      <TextField {...text('website')} optional type="url" autoCapitalize="none" />
      <TextField {...text('order')} inputMode="numeric" maxLength={3} />
      <Checkbox
        id="partner-isActive"
        label={t('active')}
        checked={values.isActive}
        onChange={(e) => set('isActive', e.target.checked)}
        data-testid="partner-isActive"
      />
      {ASSETS.map((asset) => (
        <PictureField
          key={asset}
          asset={asset}
          alt={asset === 'seal' ? tUi('partnerSeal', { name: values.nameRu }) : ''}
          src={pictures[asset]?.preview ?? partner?.[`${asset}Url`] ?? null}
          hint={asset === 'seal' ? t('snapshotNote') : undefined}
          error={bad[asset] ?? errors[asset]}
          reading={reading === asset}
          onPick={(file) => void pick(asset, file)}
        />
      ))}
    </FormSheet>
  )
}

type PictureFieldProps = {
  asset: PartnerAsset
  src: string | null
  alt: string
  hint?: string
  error?: string
  reading: boolean
  onPick: (file: File) => void
}

/** What was picked shows at once, made small; «Сохранить» uploads it. */
function PictureField({ asset, src, alt, hint, error, reading, onPick }: PictureFieldProps) {
  const t = useTranslations('admin.partners')
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const seal = asset === 'seal'
  return (
    <div role="group" aria-labelledby={`${id}-label`} className="@container">
      <p id={`${id}-label`} className="mb-2 text-small text-muted">
        {t(asset)}
      </p>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <PartnerPicture size="md" src={src} alt={alt} none={t(seal ? 'noSeal' : 'noLogo')} />
        <Button
          id={`partner-${asset}`}
          variant="soft"
          size="md"
          className="@max-[14rem]:px-3"
          loading={reading}
          onClick={() => input.current?.click()}
          data-invalid={error ? true : undefined}
          aria-describedby={hint ? `${id}-error ${id}-hint` : `${id}-error`}
        >
          {t(seal ? 'uploadSeal' : 'uploadLogo')}
        </Button>
      </div>
      <input
        ref={input}
        type="file"
        hidden
        accept={PARTNER_FILE.accept}
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = '' // the same file can be picked again
          if (file) onPick(file)
        }}
        data-testid={`partner-${asset}-upload`}
      />
      {/* Not `role="alert"`: the form scrolls to one when a refusal belongs to no field */}
      <div id={`${id}-error`} aria-live="polite">
        {error && (
          <p
            className="mt-1.5 flex items-start gap-1.5 text-small text-danger-ink"
            data-testid={`partner-${asset}-error`}
          >
            <Glyph name="alert" size={16} className="mt-px shrink-0 text-danger" />
            <span>{error}</span>
          </p>
        )}
      </div>
      {hint && (
        <p id={`${id}-hint`} className="mt-1.5 text-small text-muted">
          {hint}
        </p>
      )}
    </div>
  )
}
