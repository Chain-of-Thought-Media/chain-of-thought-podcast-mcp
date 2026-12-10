'use strict';

// Zapier passes field values through as typed in the editor, often as strings.
const toLimit = (value, fallback = 8) => {
  const n = Number.parseInt(value, 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(20, Math.max(1, n));
};

const toEpisodeNumber = (value) => {
  const n = Number.parseInt(String(value ?? '').trim(), 10);
  return Number.isFinite(n) && n > 0 ? n : undefined;
};

module.exports = { toLimit, toEpisodeNumber };
