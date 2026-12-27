// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { COMMON_NAMESPACE, commonResources, commonTranslations } from './common-resources'
import { PLATFORM_LANGUAGE_INFO, PLATFORM_LANGUAGES } from './platform-languages'

describe('common resources', () => {
  it('ships identical non-empty fleet-common keys (including na) in every language', () => {
    const keys = Object.keys(commonTranslations.en)
    expect(keys).toHaveLength(33)
    expect(keys).toContain('na')
    for (const language of PLATFORM_LANGUAGES) {
      expect(Object.keys(commonTranslations[language]).sort()).toEqual([...keys].sort())
      for (const value of Object.values(commonTranslations[language])) {
        expect(value.trim().length).toBeGreaterThan(0)
      }
    }
  })

  it('labels a false value with the negative word, not "none"', () => {
    const labels = PLATFORM_LANGUAGES.map((language) => [language, commonTranslations[language].no])
    expect(Object.fromEntries(labels)).toEqual({
      en: 'No',
      ar: 'لا',
      fr: 'Non',
      es: 'No',
      nl: 'Nee',
      de: 'Nein',
      ru: 'Нет',
    })
  })

  it('exposes a mergeable resource bundle and direction metadata for every platform language', () => {
    expect(COMMON_NAMESPACE).toBe('common')
    expect(Object.keys(commonResources).sort()).toEqual([...PLATFORM_LANGUAGES].sort())
    for (const language of PLATFORM_LANGUAGES) {
      expect(commonResources[language][COMMON_NAMESPACE]).toBe(commonTranslations[language])
      expect(PLATFORM_LANGUAGE_INFO[language].nativeName.trim().length).toBeGreaterThan(0)
    }
    expect(
      PLATFORM_LANGUAGES.filter((language) => PLATFORM_LANGUAGE_INFO[language].direction === 'rtl'),
    ).toEqual(['ar'])
  })
})
