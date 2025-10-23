// Minimal OSM helpers: Nominatim geocoding + Overpass fetch with retries

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

async function fetchJSON(url, opts = {}, retries = 3) {
  let last;
  for (let i = 0; i <= retries; i++) {
    try {
      const res = await fetch(url, {
        ...opts,
        headers: {
          'User-Agent': 'tourist-places-api/1.0 (educational use)',
          'Accept': 'application/json',
          ...(opts.headers || {}),
        }
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}: ${await res.text()}`);
      return await res.json();
    } catch (e) {
      last = e;
      if (i === retries) break;
      await sleep(500 * (i + 1));
    }
  }
  throw last;
}

// 1) Nominatim geocoding (city/country → lat/lon + display name)
export async function geocodeLocation(q, countryCode = 'eg') {
  const params = new URLSearchParams({
    q,
    format: 'json',
    addressdetails: '1',
    limit: '1',
    'accept-language': 'en',
    ...(countryCode ? { countrycodes: countryCode } : {})
  });
  const data = await fetchJSON(`https://nominatim.openstreetmap.org/search?${params.toString()}`);
  if (!data?.length) return null;
  const { lat, lon, display_name } = data[0];
  return { lat: Number(lat), lon: Number(lon), display_name };
}

// 2) Overpass query executor
export async function overpassQuery(query) {
  const body = new URLSearchParams({ data: query });
  // Using POST is friendlier to length limits
  const res = await fetch('https://overpass-api.de/api/interpreter', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'tourist-places-api/1.0' },
    body
  });
  if (!res.ok) throw new Error(`Overpass HTTP ${res.status}: ${await res.text()}`);
  return res.json();
}
