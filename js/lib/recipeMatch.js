// js/lib/recipeMatch.js — 12 Dec 2026 v1
// v1: typed words find the recipe (Graeme, 12 Dec 2026): "I type in lentil
// and butternut squash curry, and it draws up the options that are in the
// library … rather than it just becomes a list of words."
//
// Names with every word typed (in any order; "and" and "&" do not count)
// come first, then names with most of them. Exact names first, then names
// that start with the words, then the shortest. Your own recipes come before the library's on a tie. Pure.

const SKIP = new Set(['and', '&', 'with', 'a', 'the', 'of', 'in']);

/** Lower case, accents and punctuation gone, single spaces. Pure. */
export function plain(text) {
  return String(text || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9& ]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function wordsOf(text) {
  return plain(text).split(' ').filter((w) => w && !SKIP.has(w));
}

/**
 * @param {string} term what was typed
 * @param {{id?:string, slug?:string, name:string, from?:string}[]} recipes
 * @returns {{hit: object, exact: boolean, full: boolean}[]} best first, at most `limit`
 */
export function matchRecipes(term, recipes = [], limit = 5) {
  const want = wordsOf(term);
  if (!want.length || want.join('').length < 3) return [];
  const target = want.join(' ');
  // Every word, or failing that most of them: "lentil and butternut squash
  // curry" still finds "Coconut, squash and lentil stew".
  const need = want.length <= 2 ? want.length : Math.max(2, Math.ceil(want.length / 2));
  const scored = [];
  recipes.forEach((r, i) => {
    const words = wordsOf(r && r.name);
    const joined = ` ${words.join(' ')} `;
    // a typed word matches a whole word or the start of one ("lentil" → "lentils")
    const matched = want.filter((w) => joined.includes(` ${w}`)).length;
    if (matched < need) return;
    const exact = matched === want.length && words.join(' ') === target;
    const starts = words.join(' ').startsWith(target);
    scored.push({ hit: r, exact, full: matched === want.length,
      rank: [exact ? 0 : 1, want.length - matched, starts ? 0 : 1, words.length, r.from === 'Yours' ? 0 : 1, i] });
  });
  scored.sort((a, b) => {
    for (let k = 0; k < a.rank.length; k += 1) if (a.rank[k] !== b.rank[k]) return a.rank[k] - b.rank[k];
    return 0;
  });
  // the same name from Yours and the Library: keep the first
  const seen = new Set();
  const out = [];
  for (const s of scored) {
    const key = plain(s.hit.name);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ hit: s.hit, exact: s.exact, full: s.full });
    if (out.length >= limit) break;
  }
  return out;
}
