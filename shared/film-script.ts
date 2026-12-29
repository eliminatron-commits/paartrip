// Das Drehbuch eines Films (content/chapter-N/films/<id>.json): was wann zu lesen und zu hören ist, wo die Geste liegt und an
// welcher Stelle der Reise er kommt. Das Bild dazu ist Code (src/film/<picture>/) – wie bei den Rätseln: Die Art steht im
// Code, die Variante in content/. Zeiten sind Sekunden ab dem ersten Bild.
import { z } from 'zod';
import { id, text } from './schema-basics.ts';

const time = z.number().min(0);
/** Lautstärke 0…1 an einzelnen Zeitpunkten, dazwischen geradlinig. */
const level = z.array(z.tuple([time, z.number().min(0).max(1)])).min(1);

/** Der Anlass: Er entscheidet, wann der Film von selbst kommt und auf welcher Seite des Reisetagebuchs er danach liegt. */
const occasion = z.discriminatedUnion('at', [
  /** Gleich nach dem Auftakt des Kapitels, am ersten Halt. */
  z.strictObject({ at: z.literal('opening') }),
  /** Sobald die erste Aufgabe dieses Halts erscheint. */
  z.strictObject({ at: z.literal('arrive'), stop: id }),
  /** Vor der Szene und dem Geschenk dieses Meilensteins. */
  z.strictObject({ at: z.literal('milestone'), milestone: z.int().positive() }),
]);

const film = z.strictObject({
  id,
  /** Steht auf der Titelkarte, auf Home und im Tagebuch. Verrät nichts: Jeder sieht den Film für sich. */
  title: text.max(40),
  when: occasion,
  /** Wer ihn malt: der Ordner unter src/film/ (src/film/pictures.ts). */
  picture: id,
  seconds: z.number().min(15).max(65),
  /** `lines` bricht nur an diesen Stellen um, solange der Bildschirm breit genug ist. Ohne `to` bleibt der Text bis zum Schluss. */
  captions: z.array(z.strictObject({ kind: z.enum(['say', 'title', 'sub']), lines: z.array(text).min(1).max(3), from: time, to: time.optional() })).min(1),
  /**
   * Die ruhige Fassung: je Seite ein Standbild (Zeit im Film) und die Texte dazu (Index in `captions`). `until`: Bis zu dieser
   * Filmzeit gehört das Geschehen zu der Seite – falls der Film mittendrin auf sie wechselt; die letzte hat keines.
   */
  pages: z.array(z.strictObject({ still: time, captions: z.array(z.int().min(0)), until: time.optional() })).min(1),
  /**
   * Die eine Stelle, an der die Handlung auf eine Geste wartet: Zwischen `from` und `to` läuft sie nur, solange gehalten wird.
   * Von selbst geht es nie weiter (Wunsch des Nutzers, 2026-12-23); wer nicht mag, hat "Skip".
   */
  gate: z.strictObject({ from: time, to: time, label: text.max(30) }).optional(),
  /** Das Lied unter dem Film und seine Lautstärke im Verhältnis zur gewohnten. */
  music: z.strictObject({ track: z.enum(['day', 'night', 'pulse']), level: z.number().min(0).max(1) }),
  loops: z.strictObject({ waves: level.optional(), wind: level.optional() }),
  cues: z.array(z.strictObject({ at: time, cue: z.enum(['rope', 'splash', 'wood', 'sail', 'wings', 'bell']) })),
});
export type FilmScript = z.infer<typeof film>;

export const filmFileSchema = film.superRefine((script, ctx) => {
  for (const message of checkFilm(script)) ctx.addIssue({ code: 'custom', message });
});

/** Ein Satz bleibt mindestens so lange stehen, dazu so viele Zeichen je Sekunde – sonst ist er weg, bevor man ihn gelesen hat. */
const MIN_READ_S = 2.5;
const SIGNS_PER_S = 15;
const MAX_SIGNS = 90;

/** Prüft ein Drehbuch für sich; Teil des Schemas. Bezüge zum Kapitel und die vietnamesischen Wörter prüft `checkContent`. */
function checkFilm({ seconds, captions, pages, gate, loops, cues }: FilmScript): string[] {
  const problems: string[] = [];
  const quote = (index: number) => `Text "${captions[index]?.lines.join(' ')}"`;
  const end = (index: number) => captions[index]?.to ?? seconds;

  captions.forEach(({ kind, lines, from }, i) => {
    if (from >= end(i) || end(i) > seconds) problems.push(`${quote(i)} liegt nicht im Film`);
    if (i > 0 && from < captions[i - 1]!.from) problems.push(`${quote(i)} beginnt vor dem Text davor`);
    // Wer mitten in der Geste loslässt, sähe einen Text sonst beliebig lange halb eingeblendet.
    if (gate && from < gate.to && end(i) > gate.from) problems.push(`${quote(i)} steht während der Geste im Bild`);
    if (kind !== 'say') return;
    const signs = lines.join(' ').length;
    if (signs > MAX_SIGNS) problems.push(`${quote(i)} ist länger als ${MAX_SIGNS} Zeichen`);
    if (end(i) - from < Math.max(MIN_READ_S, signs / SIGNS_PER_S)) problems.push(`${quote(i)} steht zu kurz zum Lesen`);
    const other = captions.findIndex((next, j) => j > i && next.kind === 'say' && next.from < end(i));
    if (other >= 0) problems.push(`${quote(i)} und ${quote(other)} stehen gleichzeitig im Bild`);
  });

  if (gate && (gate.to <= gate.from || gate.to >= seconds)) problems.push('die Geste liegt nicht im Film');

  if (pages.flatMap((page) => page.captions).join() !== captions.map((_, i) => i).join()) problems.push('die ruhige Fassung zeigt nicht jeden Text genau einmal und in derselben Reihenfolge');
  pages.forEach(({ still, until }, i) => {
    const last = i === pages.length - 1;
    if (still > seconds) problems.push(`Seite ${i + 1}: das Standbild liegt hinter dem Film`);
    if (last !== (until === undefined)) problems.push(last ? 'die letzte Seite hat kein `until`' : `Seite ${i + 1} braucht \`until\``);
    if (until !== undefined && until <= (pages[i - 1]?.until ?? 0)) problems.push(`Seite ${i + 1}: \`until\` ist nicht aufsteigend`);
  });
  // Wechselt der Film mittendrin auf die ruhige Fassung, steht dort der Text, der gerade zu lesen war.
  captions.forEach(({ from }, i) => {
    const middle = (from + end(i)) / 2;
    const page = pages.find(({ until }) => until === undefined || middle < until);
    if (page && !page.captions.includes(i)) problems.push(`${quote(i)} steht nicht auf der Seite, die zu seiner Zeit gehört`);
  });

  for (const [name, points] of Object.entries(loops)) {
    if (points?.some(([at], i) => i > 0 && at <= points[i - 1]![0])) problems.push(`Geräusch "${name}": Zeiten nicht aufsteigend`);
  }
  for (const { at, cue } of cues) if (at > seconds) problems.push(`Klang "${cue}" liegt hinter dem Film`);
  return problems;
}
