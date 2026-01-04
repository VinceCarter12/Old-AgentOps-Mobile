/**
 * Version comparison utility for semantic versioning (MAJOR.MINOR.PATCH)
 */

/**
 * Compares two semantic version strings
 * @param version1 First version string (e.g., "1.2.3")
 * @param version2 Second version string (e.g., "1.2.4")
 * @returns -1 if version1 < version2, 0 if equal, 1 if version1 > version2
 */
export function compareVersions(version1: string, version2: string): number {
  const v1Parts = version1.split('.').map(Number);
  const v2Parts = version2.split('.').map(Number);

  const maxLength = Math.max(v1Parts.length, v2Parts.length);

  for (let i = 0; i < maxLength; i++) {
    const v1Part = v1Parts[i] || 0;
    const v2Part = v2Parts[i] || 0;

    if (v1Part > v2Part) return 1;
    if (v1Part < v2Part) return -1;
  }

  return 0;
}

/**
 * Checks if version1 is less than version2
 */
export function isVersionLessThan(version1: string, version2: string): boolean {
  return compareVersions(version1, version2) === -1;
}

/**
 * Checks if version1 is greater than version2
 */
export function isVersionGreaterThan(version1: string, version2: string): boolean {
  return compareVersions(version1, version2) === 1;
}

/**
 * Checks if version1 is equal to version2
 */
export function isVersionEqual(version1: string, version2: string): boolean {
  return compareVersions(version1, version2) === 0;
}

/**
 * Checks if version1 is greater than or equal to version2
 */
export function isVersionGreaterOrEqual(version1: string, version2: string): boolean {
  const result = compareVersions(version1, version2);
  return result === 0 || result === 1;
}

/**
 * Validates if a string is a valid semantic version
 */
export function isValidVersion(version: string): boolean {
  const versionRegex = /^\d+\.\d+\.\d+$/;
  return versionRegex.test(version);
}

/**
 * Determines update requirement based on current and config versions
 */
export interface UpdateStatus {
  updateRequired: boolean;
  forceUpdate: boolean;
  optionalUpdate: boolean;
  currentVersion: string;
  minimumVersion: string;
  latestVersion: string;
  message?: string;
}

export function determineUpdateStatus(
  currentVersion: string,
  minimumVersion: string,
  latestVersion: string,
  forceUpdateEnabled: boolean = false
): UpdateStatus {
  const isOutdated = isVersionLessThan(currentVersion, minimumVersion);
  const hasNewerVersion = isVersionLessThan(currentVersion, latestVersion);

  return {
    updateRequired: isOutdated || (forceUpdateEnabled && hasNewerVersion),
    forceUpdate: isOutdated || (forceUpdateEnabled && hasNewerVersion),
    optionalUpdate: hasNewerVersion && !isOutdated && !forceUpdateEnabled,
    currentVersion,
    minimumVersion,
    latestVersion,
  };
}
