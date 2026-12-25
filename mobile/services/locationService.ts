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

function isAppleSimulatorDefaultCoords(lat: number, lon: number): boolean {
  // Apple iOS Simulator defaults to San Francisco (37.785834, -122.406417) or Apple Park (37.3318, -122.0312)
  const nearSF = Math.abs(lat - 37.785834) < 0.02 && Math.abs(lon - -122.406417) < 0.02;
  const nearCupertino = Math.abs(lat - 37.3318) < 0.02 && Math.abs(lon - -122.0312) < 0.02;
  return nearSF || nearCupertino;
}

async function detectLocationFromIp(): Promise<DetectedLocation | null> {
  try {
    const res = await fetch('https://ipwho.is/', { headers: { Accept: 'application/json' } });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data?.success) return null;
    const parts = [data.city || data.region, data.country]
      .map((s: unknown) => (typeof s === 'string' ? s.trim() : ''))
      .filter(Boolean);
    const unique = parts.filter(
      (part: string, idx: number) => parts.findIndex((p: string) => p.toLowerCase() === part.toLowerCase()) === idx,
    );
    if (!unique.length) return null;
    return {
      location: unique.join(', '),
      timezone: (typeof data.timezone?.id === 'string' && data.timezone.id) || getDeviceTimezone(),
    };
  } catch {
    return null;
  }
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

    const position = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
    }).catch(() =>
      Location.getLastKnownPositionAsync({
        maxAge: 1000 * 60 * 10,
      }).catch(() => null),
    );

    if (!position?.coords) {
      const ipFallback = await detectLocationFromIp();
      if (ipFallback) return { data: ipFallback };
      return { data: null, error: 'Could not determine your current coordinates.' };
    }

    // If iOS Simulator is returning Apple's hardcoded San Francisco default while the
    // machine's timezone is outside the Americas, resolve the real location via IP.
    const tz = getDeviceTimezone();
    if (
      isAppleSimulatorDefaultCoords(position.coords.latitude, position.coords.longitude) &&
      tz &&
      !tz.startsWith('America/')
    ) {
      const ipFallback = await detectLocationFromIp();
      if (ipFallback) return { data: ipFallback };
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
        timezone: tz,
      },
    };
  } catch (err) {
    return {
      data: null,
      error: err instanceof Error ? err.message : 'Could not detect your location.',
    };
  }
}
