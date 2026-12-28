/** Emotki najczęściej potrzebne na planie zakładu. */
export const PLANT_EMOJI = [
  '🚜', '🚚', '🛒', '📦', '🏭', '⚙️', '🔧', '🔨',
  '🔩', '🤖', '🔥', '❄️', '💧', '⚡', '🧪', '⚖️',
  '🗑️', '♻️', '🚪', '🅿️', '🚻', '☕', '🩹', '⚠️'
];

/** Ostatnia emotka z tekstu; litery i cyfry są pomijane. */
export function lastEmoji(text: string): string {
  const symbols = [...new Intl.Segmenter().segment(text)].map(({ segment }) => segment);
  return symbols.findLast((s) => /\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20e3/u.test(s) && s.length <= 32) ?? '';
}
