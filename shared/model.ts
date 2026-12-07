// Datenmodell. Der Server hält je Haus einen HouseState (Quelle der Wahrheit) und gibt an jedes Gerät
// nur die für diesen Spieler gefilterte HouseView heraus. Das Gerät speichert die letzte HouseView
// als lokale Kopie und verändert sie nie selbst – Änderungen laufen immer als Aktion über den Server.

/** Kalendertag für "höchstens eine neue Aufgabe pro Tag". */
export const DAY_TIMEZONE = 'Europe/Berlin';

/** a legt das Haus an, b tritt bei. Danach ist das Haus geschlossen. */
export type Slot = 'a' | 'b';

export function otherSlot(slot: Slot): Slot {
  return slot === 'a' ? 'b' : 'a';
}

/** Zeitpunkt als ISO-8601 in UTC, vom Server gesetzt. */
export type IsoTime = string;
/** Kalendertag "2026-11-11" in DAY_TIMEZONE. */
export type DayKey = string;

export interface Player {
  name: string;
  joinedAt: IsoTime;
}

// ---------------------------------------------------------------- Aufgaben

/**
 * Eine Antwort auf eine Frage; ihre Art folgt der Antwortart der Frage (shared/knowme.ts). Frei getippte Arten
 * (text, sentence) antworten mit `text`. who/scale/rank gibt es seit Phase 8 – nur in Aufgaben späterer Kapitel.
 */
export type KnowMeAnswer =
  | { kind: 'choice'; option: number }
  | { kind: 'text'; text: string }
  | { kind: 'who'; who: Slot | 'both' }
  | { kind: 'scale'; value: number }
  | { kind: 'rank'; order: number[] };

/** Eigene Antwort und Tipp auf die Antwort des anderen. */
export interface KnowMeSubmission {
  own: KnowMeAnswer;
  guess: KnowMeAnswer;
}

/** Verweis auf ein Foto (seit Phase 9). Das Bild selbst liegt in D1 (Tabelle photos) bzw. auf dem Gerät in IndexedDB. */
export interface PhotoRef {
  id: string;
  width: number;
  height: number;
}

/** Ein Beitrag zu einer Notiz- oder Foto-Aufgabe: Foto mit optionaler Bildunterschrift oder eine Notiz. */
export interface ShareEntry {
  /** Bildunterschrift (Foto, darf fehlen) bzw. die Notiz selbst. */
  text: string | null;
  photo: PhotoRef | null;
  /** Serverzeit der Abgabe – Reihenfolge im Reisetagebuch. */
  at: IsoTime;
}

/** Fortschritt je Aufgabentyp; daraus ergibt sich, wann die Aufgabe für beide erledigt ist. */
export type TaskProgress =
  | { type: 'puzzle'; solvedBy: Slot | null }
  | {
      type: 'knowme';
      submissions: Partial<Record<Slot, KnowMeSubmission>>;
      /** Wer richtig getippt hat (Herz-Abzeichen); steht erst nach dem Aufdecken fest. */
      hearts: Slot[];
      /**
       * Nur bei frei getippten Antworten: wer schon entschieden hat, ob der Tipp des anderen auf die eigene
       * Antwort zählt. Bei Auswahlfragen vergleicht der Server selbst, die Liste bleibt leer.
       */
      judged: Slot[];
    }
  | {
      type: 'reallife';
      /** Empfänger, die den Erhalt bestätigt haben. */
      confirmedBy: Slot[];
    }
  | {
      type: 'share';
      /** Wer beiträgt – beim Erscheinen aus den Inhalten übernommen, damit Regeln und Sicht nicht nachschlagen müssen. */
      contributors: Slot[];
      entries: Partial<Record<Slot, ShareEntry>>;
    };

/** Die eine aktuelle Aufgabe. Bleibt nach dem Erledigen stehen, bis die nächste erscheint. */
export interface ActiveTask {
  taskId: string;
  /** Tag, an dem die Aufgabe erschienen ist. Die nächste erscheint frühestens am Tag danach. */
  availableOn: DayKey;
  progress: TaskProgress;
  completedAt: IsoTime | null;
}

/** Erledigte Aufgabe. Kennst-du-mich-Antworten bleiben hier als Erinnerungsstücke lesbar. */
export interface DoneTask {
  taskId: string;
  completedAt: IsoTime;
  progress: TaskProgress;
}

// ---------------------------------------------------------------- Bauen

/** Bauzug n gehört zur n-ten erledigten Aufgabe. `chooser` wählt, der andere platziert. */
export interface BuildTurn {
  n: number;
  chooser: Slot;
  /** Angebotene Stück-ids. */
  offer: string[];
  chosen: string | null;
  /** Platz-id; gesetzt = Zug abgeschlossen. */
  placedAt: string | null;
}

export interface Placement {
  pieceId: string;
  spotId: string;
}

// ---------------------------------------------------------------- Meilensteine und Gutscheine

export interface ReachedMilestone {
  /** Anzahl erledigter Aufgaben, bei der der Meilenstein erreicht wurde. */
  at: number;
  reachedAt: IsoTime;
  /** Dekostück im Geschenk, wenn kein Gutschein hinterlegt war. */
  decoPiece: string | null;
  /** Wer Story-Szene und Geschenk schon gesehen hat. */
  seenBy: Slot[];
}

/** verhüllt → freigeschaltet (Meilenstein erreicht) → eingelöst (Schenkender hat bestätigt). */
export type CouponState = 'veiled' | 'unlocked' | 'redeemed';

interface CouponBase {
  id: string;
  /** Kapitel, zu dessen Meilensteinen `milestone` gehört. Gutscheine gelten für das ganze Haus, über Kapitel hinweg. */
  chapter: number;
  from: Slot;
  to: Slot;
  /** Meilenstein, an dem der Gutschein enthüllt wird. */
  milestone: number;
  state: CouponState;
  /** Empfänger hat "Redeem" getippt und wartet auf die Bestätigung. */
  redeemRequestedAt: IsoTime | null;
  redeemedAt: IsoTime | null;
}

/** Feste Gutscheine tragen die id aus content/ (Text von dort), geheime ihren Text im Stand. */
export type Coupon = CouponBase & ({ kind: 'fixed' } | { kind: 'secret'; text: string });

// ---------------------------------------------------------------- Stand auf dem Server

/**
 * Was ein Haus in einem Kapitel erspielt. Das laufende Kapitel steht flach im HouseState, abgeschlossene
 * stehen unverändert in `past`. Alle Regeln, die damit rechnen, zählen so von selbst je Kapitel.
 */
export interface ChapterProgress {
  /** Erledigte Aufgaben in Reihenfolge; die Länge zählt für Bauzüge und Meilensteine. */
  done: DoneTask[];
  buildTurns: BuildTurn[];
  placements: Placement[];
  milestones: ReachedMilestone[];
}

/** Abgeschlossenes Kapitel. Unveränderlich bis auf `knowme.judge` (darauf wartet nichts, es geht auch später). */
export interface PastChapter extends ChapterProgress {
  number: number;
  startedAt: IsoTime;
  /** Serverzeit des Wechsels ins nächste Kapitel. */
  endedAt: IsoTime;
}

export interface HouseState extends ChapterProgress {
  id: string;
  /** Laufendes Kapitel; `task`, `done`, `buildTurns`, `placements` und `milestones` gehören zu ihm. */
  chapter: number;
  /** Beginn des laufenden Kapitels (Serverzeit). */
  chapterStartedAt: IsoTime;
  createdAt: IsoTime;
  players: { a: Player; b: Player | null };
  /** null, solange der zweite Spieler fehlt. */
  task: ActiveTask | null;
  /** Abgeschlossene Kapitel in Spielreihenfolge; die Liste wächst nur. */
  past: PastChapter[];
  /** Gutscheine aller Kapitel: Die früherer Kapitel bleiben sichtbar und einlösbar. */
  coupons: Coupon[];
}

// ---------------------------------------------------------------- Sicht eines Spielers

/** Kennst-du-mich aus Sicht eines Spielers: die Antwort des anderen fehlt, bis beide abgegeben haben. */
export type TaskProgressView =
  | Exclude<TaskProgress, { type: 'knowme' | 'share' }>
  | {
      type: 'knowme';
      mine: KnowMeSubmission | null;
      theirsSubmitted: boolean;
      theirs: KnowMeSubmission | null;
      hearts: Slot[];
      judged: Slot[];
    }
  | {
      /** Notiz oder Foto: der Beitrag des anderen erst, wenn alle Beitragenden abgegeben haben. */
      type: 'share';
      contributors: Slot[];
      mine: ShareEntry | null;
      theirsSubmitted: boolean;
      theirs: ShareEntry | null;
    };

export interface ActiveTaskView extends Omit<ActiveTask, 'progress'> {
  progress: TaskProgressView;
}

/** Text ist null, solange der Gutschein für diesen Spieler verhüllt ist. */
export type CouponView = CouponBase & { kind: Coupon['kind']; text: string | null };

/** Ein abgeschlossenes Kapitel aus Sicht eines Spielers – ohne Bauzüge, für die Erinnerung zählt, was steht. */
export interface PastChapterView {
  number: number;
  startedAt: IsoTime;
  endedAt: IsoTime;
  done: DoneTask[];
  placements: Placement[];
  milestones: ReachedMilestone[];
}

/** Einzige Form, in der Stand an ein Gerät geht. Enthält nichts, was für `you` noch verborgen ist. */
export interface HouseView {
  houseId: string;
  you: Slot;
  players: { a: Player; b: Player | null };
  /** Nur für a und nur, solange b fehlt. */
  pairingCode: string | null;
  /** Heutiger Tag aus Sicht des Servers. */
  today: DayKey;
  chapter: number;
  task: ActiveTaskView | null;
  /** Aktuelle Aufgabe erledigt: Tag, an dem die nächste frühestens erscheint. Sonst null. */
  nextTaskOn: DayKey | null;
  done: DoneTask[];
  buildTurns: BuildTurn[];
  placements: Placement[];
  milestones: ReachedMilestone[];
  coupons: CouponView[];
  /** Abgeschlossene Kapitel, älteste zuerst; leer, solange es nur eines gibt. */
  past: PastChapterView[];
}
