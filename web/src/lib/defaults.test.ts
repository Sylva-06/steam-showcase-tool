import { describe, expect, it } from 'vitest'
import { OUTPUT_GIF_MAX_KIB } from './outputLimits'
import {
  applyPreset,
  computeTargetHeight,
  countAdvancedConfigOverrides,
  getDefaultConfig,
  resolvePresetSettings,
} from './defaults'

describe('preset defaults', () => {
  it('builds workshop defaults', () => {
    const config = getDefaultConfig('workshop')
    expect(config.preset).toBe('workshop')
    expect(config.parts).toBe(5)
    expect(config.workshopRows).toBe(1)
    expect(config.partWidth).toBe(150)
    expect(config.optimizationMode).toBe('hybrid')
  })

  it('switches to featured limits and worker count', () => {
    const workshop = getDefaultConfig('workshop')
    const featured = applyPreset(workshop, 'featured')
    const resolved = resolvePresetSettings(featured)

    expect(resolved.parts).toBe(1)
    expect(resolved.partWidth).toBe(featured.featuredWidth)
    expect(featured.maxGifKb).toBe(OUTPUT_GIF_MAX_KIB)
  })

  it('switches to showcase fixed split defaults', () => {
    const workshop = getDefaultConfig('workshop')
    const showcase = applyPreset(workshop, 'showcase')
    const resolved = resolvePresetSettings(showcase)

    expect(showcase.preset).toBe('showcase')
    expect(resolved.parts).toBe(2)
    expect(resolved.partWidth).toBe(506)
    expect(showcase.maxGifKb).toBe(OUTPUT_GIF_MAX_KIB)
    expect(showcase.targetGifKb).toBe(OUTPUT_GIF_MAX_KIB)
  })

  it('restores workshop parts and width after visiting showcase', () => {
    const showcase = applyPreset(getDefaultConfig('workshop'), 'showcase')

    for (const detour of [showcase, applyPreset(showcase, 'featured')]) {
      const workshop = applyPreset(detour, 'workshop')

      expect(workshop.preset).toBe('workshop')
      expect(workshop.parts).toBe(5)
      expect(workshop.partWidth).toBe(150)
      expect(workshop.workerCount).toBe(getDefaultConfig('workshop').workerCount)
    }
  })

  it('uses the fixed decimal 5 MB ceiling for the guide preset', () => {
    const workshop = getDefaultConfig('workshop')
    const guideFromPresetSwitch = applyPreset(workshop, 'guide')
    const guideFromDefault = getDefaultConfig('guide')

    expect(guideFromPresetSwitch.maxGifKb).toBe(OUTPUT_GIF_MAX_KIB)
    expect(guideFromPresetSwitch.targetGifKb).toBe(OUTPUT_GIF_MAX_KIB)
    expect(guideFromDefault.maxGifKb).toBe(OUTPUT_GIF_MAX_KIB)
    expect(guideFromDefault.targetGifKb).toBe(OUTPUT_GIF_MAX_KIB)
  })

  it('computes target height with preserved ratio', () => {
    expect(computeTargetHeight(1920, 1080, 750)).toBe(422)
  })

  it('counts advanced settings that differ from the current preset defaults', () => {
    const defaults = getDefaultConfig('workshop')

    expect(countAdvancedConfigOverrides(defaults)).toBe(0)
    expect(
      countAdvancedConfigOverrides({
        ...defaults,
        lossyLevel: 3,
        minGifFps: 8,
        optimizationMode: 'fast-fit',
      }),
    ).toBe(2)
  })
})
