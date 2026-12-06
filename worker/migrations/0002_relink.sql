-- Neu verbinden: Wer die App noch hat, stellt einen Code für den Platz des Partners aus. Wer ihn einlöst,
-- bekommt diesen Platz mit einem neuen Token; das alte Gerät des Platzes ist danach abgemeldet.
-- Je Haus höchstens ein Code (ein neuer ersetzt den alten). Ein Code gilt einmal und bis `expires_at`.
CREATE TABLE relink_codes (
  house_id TEXT PRIMARY KEY REFERENCES houses (id),
  slot TEXT NOT NULL CHECK (slot IN ('a', 'b')),
  code TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);
