import { computed } from 'vue'
import { locationOptions, regionOptions } from '../constants/operationOptions'
import type { RegionValue } from '../constants/operationOptions'

export function useLocationFiltering(selectedRegions: () => readonly string[]) {
  const availableLocations = computed(() => {
    const regions = selectedRegions()
    if (regions.length === 0) return locationOptions
    const regionSet = new Set(regions)
    return locationOptions.filter((location) => regionSet.has(location.region))
  })

  function pruneLocations(regions: readonly string[], selectedLocationIds: readonly string[]) {
    const validRegions = regions.filter((value): value is RegionValue =>
      regionOptions.some((option) => option.value === value),
    )
    const regionSet = new Set(validRegions)
    const validLocationIds = new Set(
      locationOptions
        .filter((location) => validRegions.length === 0 || regionSet.has(location.region))
        .map((location) => location.value),
    )

    return {
      regions: validRegions,
      locationIds: selectedLocationIds.filter((id) => validLocationIds.has(id)),
    }
  }

  return { availableLocations, pruneLocations }
}