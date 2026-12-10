'use strict';

// Zapier passes field values through as typed in the editor, often as strings.
// Anything but a clean whole number falls back to the default.
const toLimit = (value, fallback = 8) => {
  const s = String(value ?? '').trim();
  if (!/^\d+$/.test(s)) return fallback;
  return Math.min(20, Math.max(1, Number(s)));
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

// get_episode's lookup: a URL or bare slug (`86-some-title`) goes by slug, a
// number by number; anything else throws the number error.
const EPISODE_SLUG = /^\d+-[a-z0-9-]+$/i;

const toEpisodeLookup = (value) => {
  const s = String(value ?? '').trim();
  if (/^https?:\/\//i.test(s) || s.includes('/podcast/')) {
    const slug = toSlug(s);
    if (!/^https?:\/\/(www\.)?chainofthought\.show\/podcast\//i.test(s) || !EPISODE_SLUG.test(slug)) {
      throw new Error(`"${s}" is not a chainofthought.show episode URL.`);
    }
    return { slug };
  }
  if (EPISODE_SLUG.test(s)) return { slug: s };
  return { episode: toEpisodeNumber(s) };
};

// A required search term, trimmed; blank throws.
const toQuery = (value) => {
  const s = String(value ?? '').trim();
  if (s === '') throw new Error('Enter search terms.');
  return s.slice(0, 200);
};

module.exports = { toLimit, toEpisodeNumber, toSlug, toEpisodeLookup, toQuery };
