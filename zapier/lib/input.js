'use strict';

// Zapier passes field values through as typed in the editor, often as strings.
const toLimit = (value, fallback = 8) => {
  const n = Number.parseInt(value, 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(20, Math.max(1, n));
};

// A clean positive whole number (as a string or number), or undefined for a
// blank value. Anything else (`86abc`, `86.5`, `Episode 86`) throws so a typo
// never silently widens a search to every episode.
const toEpisodeNumber = (value) => {
  const s = String(value ?? '').trim();
  if (s === '') return undefined;
  if (!/^\d{1,4}$/.test(s) || Number(s) < 1) {
    throw new Error(`"${s}" is not an episode number. Use a whole number such as 86.`);
  }
  return Number(s);
};

// The slug from a chainofthought.show episode URL, or the value itself.
const toSlug = (value) => {
  const m = String(value).match(/\/podcast\/([^/?#]+)/);
  return m ? m[1] : String(value).trim();
};

module.exports = { toLimit, toEpisodeNumber, toSlug };
