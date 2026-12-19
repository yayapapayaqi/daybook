const seg = new Intl.Segmenter(undefined, { granularity: 'word' })
export function countWords(text: string) {
  let n = 0
  for (const s of seg.segment(text)) if (s.isWordLike) n++
  return n
}
