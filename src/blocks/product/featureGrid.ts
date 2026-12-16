import type { Block } from 'payload'

import { lucideIconName } from '@/fields/validators'

export const FeatureGrid: Block = {
  slug: 'featureGrid',
  interfaceName: 'ProductFeatureGridBlock',
  labels: { singular: 'Feature grid', plural: 'Feature grids' },
  fields: [
    { name: 'heading', type: 'text', localized: true },
    { name: 'intro', type: 'textarea', localized: true },
    {
      name: 'items',
      type: 'array',
      fields: [
        {
          name: 'icon',
          type: 'text',
          validate: lucideIconName,
          admin: { description: 'Lucide icon name, e.g. shield-check.' },
        },
        { name: 'title', type: 'text', localized: true, required: true },
        { name: 'text', type: 'textarea', localized: true },
      ],
    },
  ],
}
