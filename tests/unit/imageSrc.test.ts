import { describe, expect, it } from 'vitest'

import { imageSrc } from '@/lib/imageSrc'
import { SITE_URL } from '@/lib/seo'

describe('imageSrc', () => {
  it("turns an upload's address on this site into its path", () => {
    expect(imageSrc(`${SITE_URL}/api/media/file/menumesh-logo.png`)).toBe(
      '/api/media/file/menumesh-logo.png',
    )
  })

  it.each([
    ['an address on the CDN', 'https://cdn.example.com/media/menumesh-logo.png'],
    ['a path', '/api/media/file/menumesh-logo.png'],
    ['an empty address', ''],
    // Another port, and another host: neither is this site.
    ['an address that only starts like the site’s', `${SITE_URL}0/api/media/file/logo.png`],
    ['a host that only starts like the site’s', `${SITE_URL}.example.com/logo.png`],
  ])('leaves %s as it is', (_, url) => {
    expect(imageSrc(url)).toBe(url)
  })
})
