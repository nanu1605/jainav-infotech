import { SITE_URL } from '@/lib/seo'

/**
 * The address `next/image` gets for an image. Payload prefixes uploads kept on the local disk with
 * the site's own address; next/image only accepts them as paths (images.localPatterns), and Next 16
 * won't optimize a localhost remote image. Addresses on the CDN, and paths, stay as they are.
 */
export const imageSrc = (url: string) =>
  url.startsWith(`${SITE_URL}/`) ? url.slice(SITE_URL.length) : url
