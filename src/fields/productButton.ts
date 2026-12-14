import {
  isolateObjectProperty,
  type Condition,
  type GroupField,
  type SelectFieldSingleValidation,
  type TypedLocale,
} from 'payload'
import { select } from 'payload/shared'

import { httpUrl } from './validators'

type ValidateOptions = Parameters<SelectFieldSingleValidation>[1]

export type ProductButtonType = 'visit' | 'download' | 'buy' | 'demo' | 'contact'

export type ProductButtonInput = { type?: ProductButtonType | null; plan?: unknown }
export type ProductButtonContext = {
  hostingMode?: 'external' | 'hosted' | null
  externalUrl?: string | null
}

/**
 * Spec §8.5 rules that need only the product document. That the plan belongs to this product
 * is enforced by the plan field's `filterOptions`, which Payload re-checks on submit.
 */
export function validateProductButton(
  button: ProductButtonInput | null | undefined,
  product: ProductButtonContext,
): true | string {
  switch (button?.type) {
    case 'visit':
      return product.externalUrl ? true : 'Visit needs the English external URL (Basics tab).'
    case 'buy':
      if (product.hostingMode !== 'hosted') return 'Buy is only available for hosted products.'
      return button.plan != null ? true : 'Choose the plan this button sells.'
    default:
      return true
  }
}

const shownFor =
  (type: ProductButtonType): Condition =>
  (_, siblingData) =>
    siblingData?.type === type

/**
 * The English external URL a Visit button needs: /go/{slug} follows it, and every other language
 * falls back to it. An English save has it in its own data. A save in another language holds that
 * language's values, so the stored English address is read instead (the latest version: publishing
 * from Hindi publishes the English draft values too). The admin form's live checks (onChange) skip
 * that read and leave it to the save: undefined means "not checked here".
 */
async function englishExternalUrl({
  collectionSlug,
  data,
  event,
  id,
  req,
}: ValidateOptions): Promise<string | null | undefined> {
  const own: unknown = (data as { externalUrl?: unknown } | undefined)?.externalUrl
  const localization = req.payload.config.localization
  if (!localization || !req.locale || req.locale === localization.defaultLocale) {
    return typeof own === 'string' ? own : null
  }
  const defaultLocale = localization.defaultLocale as TypedLocale
  // A locale 'all' write carries every language's value.
  if (own && typeof own === 'object') return (own as Record<string, string | null>)[defaultLocale]
  if (event !== 'submit') return undefined
  if (id == null || collectionSlug !== 'products') return null
  const doc = await req.payload.findByID({
    collection: 'products',
    id,
    locale: defaultLocale,
    fallbackLocale: false,
    draft: true,
    depth: 0,
    select: { externalUrl: true },
    overrideAccess: true,
    disableErrors: true,
    // A nested Local API call sets req.locale; the save's own request keeps its locale.
    req: isolateObjectProperty(req, ['locale', 'fallbackLocale']),
  })
  return doc?.externalUrl ?? null
}

/** Primary / secondary product button (spec §8.5). Its rules run on publish (drafts skip validation). */
export const productButtonField = ({
  name,
  label,
  required = false,
}: {
  name: string
  label: string
  required?: boolean
}): GroupField => {
  const validateType: SelectFieldSingleValidation = async (value, options) => {
    const base = await select(value, options)
    if (base !== true) return base
    const product = { ...(options.data as ProductButtonContext) }
    if (value === 'visit') {
      const externalUrl = await englishExternalUrl(options)
      if (externalUrl === undefined) return true
      product.externalUrl = externalUrl
    }
    return validateProductButton(
      { ...(options.siblingData as ProductButtonInput), type: value as ProductButtonType },
      product,
    )
  }

  return {
    name,
    label,
    type: 'group',
    fields: [
      {
        type: 'row',
        fields: [
          {
            name: 'type',
            type: 'select',
            required,
            options: [
              { label: 'Visit website', value: 'visit' },
              { label: 'Download', value: 'download' },
              { label: 'Buy', value: 'buy' },
              { label: 'Book a demo', value: 'demo' },
              { label: 'Contact', value: 'contact' },
            ],
            validate: validateType,
            admin: { width: '50%' },
          },
          {
            name: 'labelOverride',
            type: 'text',
            localized: true,
            admin: { width: '50%', description: 'Leave empty for the default label.' },
          },
        ],
      },
      {
        name: 'plan',
        type: 'relationship',
        relationTo: 'plans',
        // Only this product's plans; nothing is selectable before the product's first save.
        filterOptions: ({ id }) => (id ? { product: { equals: id } } : false),
        admin: { condition: shownFor('buy') },
      },
      {
        name: 'channel',
        type: 'select',
        defaultValue: 'stable',
        options: [
          { label: 'Stable', value: 'stable' },
          { label: 'Beta', value: 'beta' },
        ],
        admin: { condition: shownFor('download') },
      },
      {
        name: 'url',
        type: 'text',
        localized: true,
        validate: httpUrl,
        admin: {
          condition: shownFor('demo'),
          description:
            'Optional. Overrides the scheduler link in Site settings. An empty Hindi address uses the English one.',
        },
      },
    ],
  }
}
