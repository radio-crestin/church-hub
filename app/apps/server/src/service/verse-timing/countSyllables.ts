const VOWELS = 'aeiou'
const isVowel = (letter: string | undefined) =>
  letter !== undefined && letter !== '' && VOWELS.includes(letter)

/** Whether the vowel at `i` glides into its neighbour instead of being sung. */
function isRomanianGlide(word: string, i: number, sungBefore: number): boolean {
  const letter = word[i] as string
  const before = word[i - 1]
  const after = word[i + 1]
  const isLast = i === word.length - 1
  if (letter === 'i' || letter === 'u') {
    // "pomi", "cânți": a last i after a consonant is only whispered
    if (letter === 'i' && isLast && !isVowel(before)) {
      return sungBefore > 0 && !/[^aeiou][lr]i$/.test(word)
    }
    if (isVowel(before)) {
      if (isVowel(after)) return true
      // "iu-besc", "mân-tu-i-tor", "Dum-ne-ze-ul"
      if (letter === 'u' && before === 'i' && i === 1) return false
      if (letter === 'i' && before === 'u' && !isLast) return false
      const isEnding = i === word.length - 2 && /[lmt]/.test(after ?? '')
      return before !== letter && !isEnding
    }
    if (letter === 'i' && isVowel(after)) {
      return i === 0 || (/[cg]/.test(before ?? '') && after !== 'u')
    }
    return false
  }
  // "sea-ra", "soar-ta"; "cre-a-tor" keeps both
  const isDiphthong = (letter === 'e' || letter === 'o') && after === 'a'
  return isDiphthong && !word.startsWith('crea')
}

function romanianWord(word: string): number {
  let sung = 0
  for (let i = 0; i < word.length; i++) {
    if (isVowel(word[i]) && !isRomanianGlide(word, i, sung)) sung++
  }
  return /[aeiou]/.test(word) ? Math.max(1, sung) : 0
}

function englishWord(word: string): number {
  let sung = (word.match(/[aeiouy]+/g) ?? []).length
  if (sung > 1 && /[^aeiouyl]e$/.test(word)) sung--
  if (sung > 1 && /[^aeiouytd]ed$/.test(word)) sung--
  if (sung > 1 && /[^aeiouysxzcgh]es$/.test(word)) sung--
  if (/(ia|io|eo|iu|ua(?!l))/.test(word) && !/(tion|sion|ious|cial)/.test(word))
    sung++
  return Math.max(1, sung)
}

/** Whether a text is English, by its commonest words; else it reads as Romanian. */
export function isEnglish(text: string): boolean {
  const count = (pattern: RegExp) => (text.match(pattern) ?? []).length
  return (
    count(/\b(the|and|you|of|my|is|your|to)\b/gi) >
    count(/[ăâîșțşţ]|\b(si|sa|in|pe|cu|ca|te|mi|ma|lui|este|din)\b/gi)
  )
}

/** How many syllables a line is sung with: about as many notes as it takes. */
export function countSyllables(line: string, english = false): number {
  const letters = line
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    // "ne-ncetat" and "don't" are sung as one word
    .replace(/[-'’]/g, '')
  const count = letters
    .split(/[^a-z]+/)
    .filter(Boolean)
    .reduce(
      (sum, word) => sum + (english ? englishWord(word) : romanianWord(word)),
      0,
    )
  return Math.max(1, count)
}
