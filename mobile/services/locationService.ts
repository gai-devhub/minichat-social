import * as Location from 'expo-location';

export interface DetectedLocation {
  location: string;
  timezone?: string;
}

function getDeviceTimezone(): string | undefined {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || undefined;
  } catch {
    return undefined;
  }
}

function formatPlacemark(place: Location.LocationGeocodedAddress): string {
  const locality = place.city || place.subregion || place.region || place.district || '';
  const country = place.country || '';
  const parts = [locality.trim(), country.trim()].filter(Boolean);
  // Deduplicate if locality and country are identical (e.g. Singapore, Singapore)
  const unique = parts.filter(
    (part, idx) => parts.findIndex((p) => p.toLowerCase() === part.toLowerCase()) === idx,
  );
  return unique.join(', ');
}

export async function detectDeviceLocation(options?: {
  requestPermission?: boolean;
}): Promise<{ data: DetectedLocation | null; permissionDenied?: boolean; error?: string }> {
  const shouldRequest = options?.requestPermission ?? true;

  try {
    const existing = await Location.getForegroundPermissionsAsync();
    let status = existing.status;

    if (status !== 'granted') {
      if (!shouldRequest) {
        return { data: null, permissionDenied: true };
      }
      const requested = await Location.requestForegroundPermissionsAsync();
      status = requested.status;
    }

    if (status !== 'granted') {
      return {
        data: null,
        permissionDenied: true,
        error: 'Location permission was denied. Enable it in Settings to auto-detect your location.',
      };
    }

    let position = await Location.getLastKnownPositionAsync({
      maxAge: 1000 * 60 * 30, // 30 minutes
    }).catch(() => null);

    if (!position) {
      position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
    }

    if (!position?.coords) {
      return { data: null, error: 'Could not determine your current coordinates.' };
    }

    const placemarks = await Location.reverseGeocodeAsync({
      latitude: position.coords.latitude,
      longitude: position.coords.longitude,
    });

    const first = placemarks[0];
    const formatted = first ? formatPlacemark(first) : '';
    if (!formatted) {
      return { data: null, error: 'Could not resolve your city or country from GPS.' };
    }

    return {
      data: {
        location: formatted,
        timezone: getDeviceTimezone(),
      },
    };
  } catch (err) {
    return {
      data: null,
      error: err instanceof Error ? err.message : 'Could not detect your location.',
    };
  }
}
