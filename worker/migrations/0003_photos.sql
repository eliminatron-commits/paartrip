-- Fotos der Foto-Aufgaben (Phase 9). Der Stand eines Hauses trägt nur den Verweis auf ein Foto, das Bild selbst
-- liegt hier: je Foto mehrere Zeilen (`part` = laufende Nummer des Stücks), weil eine Zeile in D1 höchstens
-- rund 2 MB groß sein darf und eine SQL-Anweisung höchstens 100 KB. Ein Foto wird einmal geschrieben und nie geändert.
CREATE TABLE photos (
  house_id TEXT NOT NULL REFERENCES houses (id),
  id TEXT NOT NULL,
  part INTEGER NOT NULL,
  data TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (house_id, id, part)
);
