// utils/fetchWithRetry.js
const sleep = (ms) => new Promise(r => setTimeout(r, ms));


export async function fetchWithRetry(url, options = {}, { retries = 3, backoffMs = 500 } = {}) {
let lastErr;
for (let i = 0; i <= retries; i++) {
try {
const res = await fetch(url, options);
if (!res.ok) {
const text = await res.text();
throw Object.assign(new Error(`HTTP ${res.status}: ${text}`), { status: res.status });
}
return res.json();
} catch (err) {
lastErr = err;
if (i === retries) break;
await sleep(backoffMs * (i + 1));
}
}
throw lastErr;
}