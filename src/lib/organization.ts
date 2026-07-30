export function parseOrganizationMetadata(value: unknown) {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>
  }
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value) as unknown
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>
      }
    } catch {
      return {}
    }
  }
  return {}
}

export function getOrganizationMetadataText(value: unknown, key: string) {
  const metadata = parseOrganizationMetadata(value)
  return typeof metadata[key] === "string" ? metadata[key] : ""
}
