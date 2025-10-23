import { geocodeLocation, overpassQuery } from '../../utils/osmClient.js';

// Egypt governorates (27) for convenience / validation
const EGYPT_CITIES = [
  'Cairo','Giza','Alexandria','Luxor','Aswan','Assiut','Sohag','Qena','Minya','Beni Suef',
  'Fayoum','Gharbia','Dakahlia','Kafr El Sheikh','Monufia','Sharqia','Ismailia','Port Said',
  'Suez','Damietta','Beheira','Red Sea','New Valley','Matruh','North Sinai','South Sinai','Qalyubia'
];

// Map our buckets → OSM tag filters (regex OR)
// Map buckets -> ARRAY of selector fragments (each will be unioned)
const FILTERS = {
  restaurants: [ `["amenity"~"^(restaurant|fast_food|cafe)$"]` ],
  hotels:      [ `["tourism"~"^(hotel|hostel|guest_house|motel)$"]` ],
  attractions: [ `["tourism"~"^(attraction|museum|gallery|theme_park|viewpoint|zoo|aquarium)$"]` ],
  clubs:       [ `["amenity"~"^(nightclub|bar|pub)$"]` ],

  // these previously used "||" — split into separate selectors
  mosques: [
    `["amenity"="place_of_worship"]["religion"="muslim"]`,
    `["building"="mosque"]`
  ],
  churches: [
    `["amenity"="place_of_worship"]["religion"="christian"]`,
    `["building"="church"]`
  ],
  parks: [
    `["leisure"~"^(park|garden|recreation_ground)$"]`,
    `["boundary"="national_park"]`
  ],
  monuments: [
    `["historic"~"^(monument|memorial|archaeological_site|ruins)$"]`
  ],
  temples: [
    `["amenity"="place_of_worship"]["religion"~"^(hindu|buddhist|taoist|shinto)$"]`,
    `["historic"="archaeological_site"]["name"~"Temple",i]`
  ],
};

function buildOverpassForBucket(lat, lon, radiusMeters, selectorArray) {
  // For each selector, add node/way/relation — the outer query will wrap these in a big (...)
  return selectorArray.map(sel => `
    node${sel}(around:${radiusMeters},${lat},${lon});
    way${sel}(around:${radiusMeters},${lat},${lon});
    relation${sel}(around:${radiusMeters},${lat},${lon});
  `).join('\n');
}

function normalizeName(tags) {
  return (tags?.name || tags?.['name:en'] || tags?.['name:ar'] || '').trim();
}

function bucketize(elements, bucket, city) {
  const out = [];
  for (const el of elements || []) {
    const name = normalizeName(el.tags);
    if (!name) continue;
    out.push({ name, city, note: guessNote(el.tags) });
  }
  return out;
}

function guessNote(tags = {}) {
  // Short human note based on tags
  if (tags.tourism === 'hotel') return 'hotel';
  if (tags.tourism === 'hostel') return 'hostel';
  if (tags.tourism === 'museum') return 'museum';
  if (tags.amenity === 'restaurant') return 'restaurant';
  if (tags.amenity === 'cafe') return 'cafe';
  if (tags.amenity === 'nightclub') return 'nightclub';
  if (tags.historic) return tags.historic.replace(/_/g,' ');
  if (tags.leisure) return tags.leisure.replace(/_/g,' ');
  if (tags.tourism) return tags.tourism.replace(/_/g,' ');
  return 'place';
}

/**
 * GET /api/places/osm?location=Cairo&radius_km=15&type=all
 * - location: city or country (default: Egypt)
 * - type: single bucket name or 'all'
 * - radius_km: search radius (default 15km around city center)
 * Returns: { results: { restaurants:[], hotels:[], attractions:[], clubs:[], mosques:[], churches:[], parks:[], monuments:[], temples:[] } }
 */
export async function getPlacesOSM(req, res) {
  try {
    const location = (req.query.location || req.query.city || req.query.country || 'Egypt').trim();
    const type = (req.query.type || 'all').toLowerCase();
    const radius_km = Math.max(2, Math.min(parseFloat(req.query.radius_km || '15'), 100));
    const radius_m = Math.round(radius_km * 1000);

    // Prefer Egypt geocoding if location looks like an Egypt city
    const maybeEG = EGYPT_CITIES.some(c => c.toLowerCase() === location.toLowerCase()) || /egypt/i.test(location);
    const geo = await geocodeLocation(location, maybeEG ? 'eg' : undefined);
    if (!geo) return res.status(404).json({ message: `Could not geocode "${location}".` });

    // Build a single Overpass query combining requested buckets
    const buckets = Object.keys(FILTERS);
    const wanted = type === 'all' ? buckets : buckets.filter(b => b === type);
    if (!wanted.length) return res.status(400).json({ message: `Invalid type. Allowed: ${['all', ...buckets].join(', ')}` });

// inside getPlacesOSM
const parts = wanted.map(
  b => buildOverpassForBucket(geo.lat, geo.lon, radius_m, FILTERS[b])
);

const query = `
  [out:json][timeout:90];
  (
    ${parts.join('\n')}
  );
  out tags center;
`;

    const data = await overpassQuery(query);

    // Split back into buckets by re-checking tags
    const results = {
      restaurants: [], hotels: [], attractions: [], clubs: [],
      mosques: [], churches: [], parks: [], monuments: [], temples: []
    };

    const byBucketTest = {
      restaurants: (t)=> /^(restaurant|fast_food|cafe)$/.test(t.amenity||''),
      hotels: (t)=> /^(hotel|hostel|guest_house|motel)$/.test(t.tourism||''),
      attractions: (t)=> /^(attraction|museum|gallery|theme_park|viewpoint|zoo|aquarium)$/.test(t.tourism||''),
      clubs: (t)=> /^(nightclub|bar|pub)$/.test(t.amenity||''),
      mosques: (t)=> (t.amenity==='place_of_worship' && t.religion==='muslim') || t.building==='mosque',
      churches: (t)=> (t.amenity==='place_of_worship' && t.religion==='christian') || t.building==='church',
      parks: (t)=> /^(park|garden|recreation_ground)$/.test(t.leisure||'') || t.boundary==='national_park',
      monuments: (t)=> /^(monument|memorial|archaeological_site|ruins)$/.test(t.historic||''),
      temples: (t)=> (t.amenity==='place_of_worship' && /^(hindu|buddhist|taoist|shinto)$/.test(t.religion||'')) ||
                     (t['historic']==='archaeological_site' && /temple/i.test(t.name||t['name:en']||''))
    };

    for (const el of (data.elements || [])) {
      const tags = el.tags || {};
      const name = normalizeName(tags);
      if (!name) continue;

      for (const b of wanted) {
        if (byBucketTest[b](tags)) {
          results[b].push({ name, city: geo.display_name?.split(',')[0] || location, note: guessNote(tags) });
          break;
        }
      }
    }

    // If a specific type was requested, keep others empty
    if (type !== 'all') {
      for (const key of Object.keys(results)) if (key !== type) results[key] = [];
    }

    res.json({ results });
  } catch (err) {
    console.error('OSM error:', err);
    res.status(500).json({ message: err.message || 'Failed to fetch places from OSM' });
  }
}
