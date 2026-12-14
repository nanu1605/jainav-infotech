import { describe, expect, it } from 'vitest'

import { withHindi } from '../../scripts/seed/withHindi'

describe('withHindi', () => {
  it('sends only patched top-level fields and keeps row ids and non-localized row fields', () => {
    const en = {
      id: 1,
      name: 'VYRO',
      tagline: 'Know your machine.',
      layout: [{ id: 'r1', blockType: 'hero', heading: 'Hi', link: { label: 'Go', href: '/go' } }],
    }
    expect(
      withHindi(en, { tagline: 'जानिए', layout: [{ heading: 'नमस्ते', link: { label: 'चलें' } }] }),
    ).toEqual({
      tagline: 'जानिए',
      layout: [
        { id: 'r1', blockType: 'hero', heading: 'नमस्ते', link: { label: 'चलें', href: '/go' } },
      ],
    })
  })

  it('leaves the listed localized fields out of copied rows and groups unless the patch sets them', () => {
    const en = {
      id: 2,
      externalUrl: 'https://x.example/',
      primaryButton: { type: 'demo', labelOverride: 'Book', url: 'https://cal.example/x' },
      secondaryLinks: [
        { id: 'a', kind: 'docs', label: 'Docs', url: 'https://x.example/docs' },
        { id: 'b', kind: 'other', label: 'Buy', url: 'https://x.example/buy' },
      ],
      // Same field name, not listed: a shared field is copied as before.
      layout: [{ id: 'e', blockType: 'embed', title: 'Demo', url: 'https://video.example/1' }],
    }
    expect(
      withHindi(
        en,
        {
          primaryButton: { labelOverride: 'बुक करें' },
          secondaryLinks: [{ label: 'डॉक्स' }, { label: 'ख़रीदें', url: 'https://x.example/hi/buy' }],
          layout: [{ title: 'डेमो' }],
        },
        { unset: ['primaryButton.url', 'secondaryButton.url', 'secondaryLinks.url'] },
      ),
    ).toEqual({
      primaryButton: { type: 'demo', labelOverride: 'बुक करें' },
      secondaryLinks: [
        { id: 'a', kind: 'docs', label: 'डॉक्स' },
        { id: 'b', kind: 'other', label: 'ख़रीदें', url: 'https://x.example/hi/buy' },
      ],
      layout: [{ id: 'e', blockType: 'embed', title: 'डेमो', url: 'https://video.example/1' }],
    })
  })

  it('copies every field of a row without the option, as before', () => {
    const en = { secondaryLinks: [{ id: 'a', kind: 'docs', label: 'Docs', url: 'https://x/' }] }
    expect(withHindi(en, { secondaryLinks: [{ label: 'डॉक्स' }] })).toEqual({
      secondaryLinks: [{ id: 'a', kind: 'docs', label: 'डॉक्स', url: 'https://x/' }],
    })
  })
})
