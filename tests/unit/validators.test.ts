import type { TextFieldSingleValidation } from 'payload'
import { describe, expect, it } from 'vitest'

import { lucideIconName, whatsappNumber } from '@/fields/validators'

// Just enough of Payload's validate options for the chained built-in text validator.
const options = {
  req: { payload: { config: {} }, t: (key: string) => key },
  required: false,
} as unknown as Parameters<TextFieldSingleValidation>[1]

describe('whatsappNumber', () => {
  it.each(['919244117127', '14155550123'])('accepts %s', (value) => {
    expect(whatsappNumber(value, options)).toBe(true)
  })

  it.each(['9244117127x', '+919244117127', '91 92441 17127', '0919244117127', '12345'])(
    'rejects %s',
    (value) => {
      expect(whatsappNumber(value, options)).not.toBe(true)
    },
  )
})

describe('lucideIconName', () => {
  it.each(['shield-check', 'gamepad-2', 'link-2', '', undefined])('accepts %j', (value) => {
    expect(lucideIconName(value, options)).toBe(true)
  })

  it.each([
    ['not-an-icon', /No Lucide icon/],
    ['icon', /No Lucide icon/],
    ['shield-check-icon', /No Lucide icon/],
    ['Shield Check', /kebab-case/],
    ['shield_check', /kebab-case/],
  ])('rejects %j', (value, message) => {
    expect(lucideIconName(value, options)).toMatch(message)
  })

  it('keeps the built-in required check', () => {
    expect(lucideIconName('', { ...options, required: true })).not.toBe(true)
  })
})
