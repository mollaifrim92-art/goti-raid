/**
 * Fast bilingual (Bengali + English phonetic/transliterated) search normalization and scoring
 * for Pickup / Destination autocomplete and Admin location filtering.
 */

export function normalizeSearchText(raw: string): string {
  return (raw || '')
    .toLowerCase()
    .replace(/[,._\-/|()]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Normalizes common Bengali-to-English transliteration spelling variations so queries like:
 * - "Lohagora" <-> "Lohagara"
 * - "Baroipara" <-> "Baraipara"
 * - "Noldi" <-> "Naldi"
 * - "Manikgonj" <-> "Manikganj"
 * - "Shalnagar" <-> "Salnagar"
 * - "Jaipur" <-> "Joypur"
 * - "Etna" <-> "Itna"
 * - "Digholia" <-> "Dighalia"
 * - "Govindapur" <-> "Gobindapur"
 * resolve cleanly to the same phonetic skeleton.
 */
export function normalizePhoneticEn(raw: string): string {
  let s = normalizeSearchText(raw);
  if (!s) return '';

  // Only transform Latin tokens; Bengali Unicode chars pass through untouched
  s = s
    .replace(/chh/g, 'ch')
    .replace(/ksh/g, 'x')
    .replace(/sh/g, 's')
    .replace(/ph/g, 'f')
    .replace(/bh/g, 'b')
    .replace(/v/g, 'b')
    .replace(/gh/g, 'g')
    .replace(/kh/g, 'k')
    .replace(/th/g, 't')
    .replace(/dh/g, 'd')
    .replace(/zh/g, 'j')
    .replace(/z/g, 'j')
    .replace(/w/g, 'o')
    .replace(/y/g, 'i')
    .replace(/ee/g, 'i')
    .replace(/oo/g, 'u')
    .replace(/aa/g, 'a')
    .replace(/ou/g, 'o')
    .replace(/au/g, 'o')
    .replace(/oi/g, 'ai')
    .replace(/e/g, 'i')
    .replace(/o/g, 'a')
    .replace(/u/g, 'u')
    // Collapse repeated consonants (e.g. molladanga -> moladanga, loha -> loha)
    .replace(/([a-z])\1+/g, '$1');

  return s;
}

function hasEditDistanceAtMostOne(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;

  let i = 0;
  let j = 0;
  let diffs = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++;
      j++;
    } else {
      diffs++;
      if (diffs > 1) return false;
      if (a.length > b.length) {
        i++;
      } else if (b.length > a.length) {
        j++;
      } else {
        i++;
        j++;
      }
    }
  }
  if (i < a.length || j < b.length) diffs++;
  return diffs <= 1;
}

export interface SearchableLocationFields {
  nameBn: string;
  nameEn?: string;
  searchKeywords?: string;
  subtitle?: string;
  zoneBn?: string;
  zoneEn?: string;
  upazila?: string;
}

export function scoreBilingualLocationMatch(
  rawQuery: string,
  fields: SearchableLocationFields
): number {
  const qNorm = normalizeSearchText(rawQuery);
  if (!qNorm) return 0;

  const qPhonetic = normalizePhoneticEn(qNorm);
  const qTokens = qNorm.split(' ').filter(Boolean);
  const qPhoneticTokens = qPhonetic.split(' ').filter(Boolean);

  const bn = normalizeSearchText(fields.nameBn);
  const en = normalizeSearchText(fields.nameEn || '');
  const kw = normalizeSearchText(fields.searchKeywords || '');
  const sub = normalizeSearchText(fields.subtitle || '');
  const zBn = normalizeSearchText(fields.zoneBn || '');
  const zEn = normalizeSearchText(fields.zoneEn || '');
  const upz = normalizeSearchText(fields.upazila || '');

  const combinedRaw = [bn, en, kw, sub, zBn, zEn, upz].filter(Boolean).join(' ');
  const combinedPhonetic = normalizePhoneticEn(combinedRaw);
  const combinedPhoneticWords = combinedPhonetic.split(' ').filter(Boolean);

  let score = 0;

  // 1. Direct Bengali / English exact or prefix match (highest priority)
  if (bn === qNorm || en === qNorm) {
    score += 140;
  } else if (bn.startsWith(qNorm) || en.startsWith(qNorm)) {
    score += 110;
  } else if (kw && kw.split(/\s+/).some((w) => w === qNorm)) {
    score += 95;
  } else if (bn.includes(qNorm) || en.includes(qNorm)) {
    score += 80;
  } else if (kw.includes(qNorm)) {
    score += 70;
  } else if (sub.includes(qNorm) || zBn.includes(qNorm) || zEn.includes(qNorm) || upz.includes(qNorm)) {
    score += 42;
  }

  // 2. Forgiving phonetic / transliterated full-phrase or token matching
  if (score === 0) {
    const enPhonetic = normalizePhoneticEn(en);
    const kwPhonetic = normalizePhoneticEn(kw);

    if (enPhonetic.startsWith(qPhonetic) || kwPhonetic.includes(` ${qPhonetic}`) || kwPhonetic.startsWith(qPhonetic)) {
      score += 68;
    } else if (combinedPhonetic.includes(qPhonetic)) {
      score += 56;
    } else if (qTokens.length > 0) {
      let matchedTokens = 0;
      for (let idx = 0; idx < qTokens.length; idx++) {
        const tok = qTokens[idx];
        const pTok = qPhoneticTokens[idx] || tok;

        if (combinedRaw.includes(tok) || combinedPhonetic.includes(pTok)) {
          matchedTokens++;
        } else if (
          pTok.length >= 4 &&
          combinedPhoneticWords.some(
            (w) =>
              w.startsWith(pTok) ||
              (w.length >= 4 && hasEditDistanceAtMostOne(w.slice(0, pTok.length + 1), pTok)) ||
              hasEditDistanceAtMostOne(w, pTok)
          )
        ) {
          matchedTokens += 0.85;
        }
      }

      if (matchedTokens >= qTokens.length * 0.99) {
        score += 48 + Math.min(20, qTokens.length * 6);
      } else if (qTokens.length > 1 && matchedTokens >= qTokens.length - 0.2) {
        score += 30;
      }
    }
  }

  return score;
}
