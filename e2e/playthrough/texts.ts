// Texte, wie ein Paar sie tippt: lang, mit Umlauten und vietnamesischen Zeichen, ab und zu bis zur erlaubten Länge.
// Alles in NFC (vorkomponierte Zeichen), damit Eingabe und Anzeige Zeichen für Zeichen übereinstimmen.
import { below, rng } from './pick.ts';

const SENTENCES = [
  'Wir haben heute Morgen Käse, Brötchen und viel zu viel Kaffee gekauft.',
  'Phở bò ở góc phố thơm lừng, và bà chủ quán cười với chúng mình.',
  'Der Regen trommelte aufs Dach, wir lagen da und hörten zu – schön war das.',
  'Em ơi, anh nhớ nhà ghê, nhưng ở đây với em là nhà rồi.',
  'Süße Grüße von der Küste, wo der Wind nach Salz und Zimt riecht!',
  'Cảm ơn em đã luôn kiên nhẫn, kể cả khi anh lạc đường lần thứ ba.',
  'We shared one umbrella, two pastries and a very long silence on the harbour wall.',
  'Größer, schöner, verrückter: Das war der beste Umweg überhaupt.',
  'The mountains looked as if they were wearing pink scarves at sunrise.',
  'Ngày mai mình ăn bánh mì trứng nhé? Hay vẫn là bánh xèo như hôm qua?',
  'Übrigens: Ich habe heimlich die letzte Waffel gegessen – verzeih mir.',
  'Có một con mèo cam ngủ trên mui xe, và nó không định nhường chỗ.',
  'Zwischen Fähre und Fischbude haben wir uns kaum satt sehen können.',
  'A tiny café, a wobbly table, the best coffee of the whole trip.',
];

/**
 * Ein Text dieser Saat: `max` Zeichen lang, wenn `full`, sonst zwischen etwa der Hälfte und neun Zehnteln.
 * Mit `lines` stehen Zeilenumbrüche zwischen den Sätzen (für Notizen). Endet nie auf Leerraum, beginnt nie damit.
 */
export function sampleText(seed: number, max: number, options: { full?: boolean; lines?: boolean } = {}): string {
  const next = rng(seed * 7919 + 13);
  const target = options.full ? max : Math.floor(max * (0.5 + next() * 0.4));
  let text = '';
  let at = below(next, SENTENCES.length);
  while (text.length < target) {
    text += (text ? (options.lines && next() < 0.3 ? '\n' : ' ') : '') + SENTENCES[at % SENTENCES.length];
    at += 1 + below(next, 3);
  }
  text = text.slice(0, target);
  // Nie auf Leerraum enden (der Server schneidet ihn ab, die Länge stimmte dann nicht mehr).
  return /\s$/.test(text) ? `${text.slice(0, -1)}.` : text;
}
