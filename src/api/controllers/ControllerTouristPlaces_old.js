// src/api/controllers/ControllerTouristPlaces.js
import { config } from '../../config/env.js';

const MODEL = 'gpt-4o-mini'; // fast & cheap; can use 'gpt-4o' if you like

function buildPrompt(location, type, limit) {
  return `
You are a travel and hospitality assistant. Given a country or city name, return
useful suggestions for:
- restaurants (local favorites + iconic picks),
- hotels (well-known or well-rated),
- attractions (tourist places and landmarks).

Rules:
- If the location is in Egypt (e.g., Cairo, Luxor, Aswan, Assiut, Alexandria, etc.), prefer **Egypt-relevant** results.
- Output **ONLY** valid JSON following the schema below.
- Do **NOT** include latitude/longitude or external links.
- Keep names short and recognizable, add a 1-line note for each item.
- Maximum ${limit} items in each requested category. If a category isn't requested, return an empty array for it.

Schema:
{
  "results": {
    "restaurants": [ { "name": "string", "note": "string" } ],
    "hotels": [ { "name": "string", "note": "string" } ],
    "attractions": [ { "name": "string", "note": "string" } ]
  }
}

Now generate results for: "${location}"
Requested type: "${type}" (allowed: restaurants | hotels | attractions | all)
  `.trim();
}

async function callOpenAI(prompt) {
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.openaiApiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: MODEL,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: 'Return structured JSON ONLY. No prose.' },
        { role: 'user', content: prompt },
      ],
      temperature: 0.4,
    }),
  });

  if (!res.ok) {
    const text = await res.text();
    const err = new Error(`OpenAI HTTP ${res.status}: ${text}`);
    err.status = res.status;
    throw err;
  }
  const data = await res.json();
  return JSON.parse(data.choices[0].message.content);
}

/**
 * GET /api/Get-TouristPlaces?location=Cairo&type=all&limit=8
 * - location: country or city (e.g., Egypt, Cairo, Assiut)
 * - type: restaurants | hotels | attractions | all (default: all)
 * - limit: number per category (default: 8)
 *
 * Returns:
 * { results: { restaurants:[], hotels:[], attractions:[] } }
 */
export async function getPlacesAI(req, res) {
  try {
    if (!config.openaiApiKey) {
      return res.status(500).json({
        message: 'Missing OPENAI_API_KEY in environment.',
      });
    }

    const location =
      req.query.location ||
      req.query.city ||
      req.query.country ||
      'Egypt';

    const type = (req.query.type || 'all').toLowerCase();
    const limit = Math.max(1, Math.min(parseInt(req.query.limit || '8', 10), 20));

    const prompt = buildPrompt(location, type, limit);
    const json = await callOpenAI(prompt);

    // Ensure the required shape exists even if the model returns fewer keys
    const safe = {
      results: {
        restaurants: Array.isArray(json?.results?.restaurants) ? json.results.restaurants : [],
        hotels: Array.isArray(json?.results?.hotels) ? json.results.hotels : [],
        attractions: Array.isArray(json?.results?.attractions) ? json.results.attractions : [],
      },
    };

    // If a specific type was requested, blank out others
    if (type !== 'all') {
      for (const key of ['restaurants', 'hotels', 'attractions']) {
        if (key !== type) safe.results[key] = [];
      }
    }

    res.json(safe);
  } catch (err) {
    console.error('AI places error:', err);
    const status = err.status || 500;
    res.status(status).json({
      message: err.message || 'Failed to generate places',
    });
  }
}
