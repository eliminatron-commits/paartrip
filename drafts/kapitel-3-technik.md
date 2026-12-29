# Technikplan: live gerechnete Filme in Kapitel 3

Stand 2026-12-22, Vorschlag. Die Gegenprobe durch einen zweiten Prüfer fehlt noch. Grundlage: Code auf `main` (8113292), zwei eigene Messungen, Webrecherche. „Gemessen“ = hier ausgeführt, „Quelle“ = verlinkt, „offen“ = nicht belegt.

## 0. Die Entscheidungen in Kürze
- Ein Film ist eine **Datendatei plus Shader-Datei** unter `content/chapter-3/films/`; die Engine liegt in `src/film/`.
- Filme liegen in einem **eigenen JS-Teil**, der erst beim Abspielen geladen wird, aber im Precache steht (offline da).
- Ob ein Film fällig ist, folgt aus Sicht + Inhalten + Merker auf dem Gerät. **Code von Worker, Stand, Sicht und Aktionen bleibt unverändert.** (Gilt für die Filme. Das wachsende Boot ändert die Platzregel in `shared/rules.ts`, siehe `kapitel-3-konzept.md`, Abschnitt 2a.)
- Jeder Film beginnt mit einer **Titelkarte und einem Tipp** („Watch“ / „Later“). Der Tipp entsperrt den Ton (iOS verlangt eine Geste) und überbrückt Laden und Übersetzen der Shader.
- Vor dem ersten Bild wird „Versuch begonnen“ gesichert. Stürzt die App im Film ab, startet er **nie von selbst ein zweites Mal** in voller Fassung.
- Kapitel 1 und 2 werden **vor dem ersten Umbau eingefroren** (Fixture + Vergleich). Ohne diesen Schritt kein Kapitel-3-Code.

## 1. Was belegt ist

| Thema | Befund | Folge |
| --- | --- | --- |
| WebGL2 im Test-WebKit | Gemessen (Playwright-Revision 2388): vorhanden auf Windows **und** im Nachbau des GitHub-Rechners (WSL, 4 Kerne) | Filme sind in beiden Umgebungen prüfbar |
| Determinismus | Gemessen: gleiche Zeit = gleiche Prüfsumme je Rechner; **zwischen Windows und Linux verschieden** | keine pixelgenauen Referenzbilder über Systeme hinweg |
| Tempo im Test | Gemessen, schwerer Meer-Shader samt Rücklesen: 440×956 rund 40–50 ms, 660×1434 rund 90 ms je Bild | Standbilder ja, Echtzeit im CI nie prüfen; GitHub ist 2–5× langsamer |
| `mediump` | Gemessen: Linux 16 Bit (10 Bit Genauigkeit), Windows 32 Bit. Quelle: auf iPhones ebenfalls 16 Bit ([three.js-Forum](https://discourse.threejs.org/t/precision-highp-float-mediump-on-ios14-iphone14/23847/3)) | überall `highp`; Fehler sähe man auf Windows nicht. In WebGL2 ist `highp` Pflicht ([Liste](https://groups.google.com/g/webgl-dev-list/c/XmkM-sf9TVA), Norm selbst nicht gelesen) |
| Kontextverlust | Gemessen: `loseContext`/`restoreContext` lösen beide Ereignisse aus. Quelle: nach App-Wechsel auf iOS 16.7/17 gehäuft, als Fehler behoben ([261331](https://bugs.webkit.org/show_bug.cgi?id=261331)); iOS 18 verlor ihn durch `flat`-Variablen im Shader ([289601](https://bugs.webkit.org/show_bug.cgi?id=289601), behoben) | jederzeit damit rechnen; `flat` meiden. **Offen:** Verhalten in Home-Bildschirm-Apps unter iOS 26/27 |
| 60 oder 120 Hz | Quelle: Vorgabe 60, höher nur mit umgestellter Entwickler-Option, seit iOS 26 auch in Home-Bildschirm-Apps ([272226](https://bugs.webkit.org/show_bug.cgi?id=272226)) | auf 60 begrenzen, Zeit nie in Bildern zählen |
| Stromsparmodus | Quelle: 30 Bilder/s, laut WebKit Absicht ([215745](https://bugs.webkit.org/show_bug.cgi?id=215745), 2020) | 30 ist gültig und kein Grund, unscharf zu werden. **Offen:** heutiger Stand |
| Speicher | Quelle: weiche Grenze des Web-Prozesses rund 1,5 GB, harte Abbrüche bei 2 GB gemeldet ([Forum](https://discourse.threejs.org/t/memory-limit-crash-on-ios-26/86978)). Apple nennt keine Zahl | wir bleiben unter 150 MB zusätzlich; das entpackte Lied braucht schon rund 60 MB |
| Canvas-Größe | Quelle: 16,7 Mio. Pixel je Canvas; Safari hält alte Canvas im Speicher, bis sie auf 0×0 gesetzt sind ([pqina](https://www.pqina.nl/blog/total-canvas-memory-use-exceeds-the-maximum-limit/)) | wir brauchen höchstens 1,7 Mio.; ein Canvas zur Zeit, am Ende `loseContext()` und 0×0 (Nutzen von `loseContext` offen) |
| Zeichnungen als Textur | Gemessen (Windows): eine echte Zeichnung aus `content/` (Bus, 800×1080) geht als SVG-Bild in eine WebGL-Textur, 176 ms | **das echte Haus und der echte Bus des Paars können im Film stehen.** Auf dem iPhone zu bestätigen |

## 2. Aufbau

### Ordner
```
content/chapter-3/films/<id>.json   Drehbuch: Titel, Auslöser, Dauer, Einstellungen, Kamera, Regler, Texte, Klänge, Geste, Standbilder
content/chapter-3/films/<id>.glsl   nur, was allein dieser Film braucht (Hintergrund, Licht, Übergang)
src/film/timeline.ts                rein: Kamera, Regler, Text, Klang zur Zeit t; kein Browser nötig
src/film/due.ts                     rein: welcher Film ist fällig, welche sind im Tagebuch abspielbar
src/film/material.ts                rein: Namen, Kurs, eigene Worte und Fotos aus der Sicht, mit Ersatztext
src/film/clock.ts, quality.ts       rein: Uhr (Pause, Sprünge), Auflösungsstufen
src/film/engine.ts                  WebGL2: Programme, Texturen, renderAt(t), dispose()
src/film/glsl/                      Bausteine: Rauschen, Himmel, Sterne, Meer, Nebel, Regen, Leuchten, Stoff
src/film/props/                     gezeichnete Körper: Boot, Ente, Laterne, Frachter, Leuchtturm …
src/film/load.ts                    import('../../generated/films.json'), ein Versuch, sonst ruhige Fassung
src/screens/film/FilmScene.svelte   der Spieler; CalmFilm.svelte: Standbilder mit Text
```

### Wie das zur Regel „keine Inhalte im Code“ passt
Die Trennung gibt es schon: Bei den Rätseln liegt die Art im Code und die Variante in `content/`. Ebenso hier: **wie** Meer, Stoff oder Boot gerechnet werden, ist Engine; **was wann zu sehen, zu lesen und zu hören ist**, ist Inhalt. Texte, Zeiten, Farben, Kamerafahrten und Aufgaben-ids stehen nie in `src/film/`. Ein weiterer Film aus vorhandenen Bausteinen braucht keinen Code, ein neuer Baustein schon.

### Schema und Bündel
- `filmFileSchema` in `shared/content-schema.ts`; am Kapitel nur ein kleiner Index: `films?: { id, title, trigger, seconds }[]`.
- `scripts/build-content.ts` liest `films/` und schreibt eine dritte Datei `generated/films.json` (Drehbücher + Shader).
- `toRulesContent` und `RulesChapter` lassen `films` weg, wie `opening` und `route`. Der Worker erfährt nichts.
- Neue Prüfung `checkFilms`: ids eindeutig über alle Kapitel; Auslöser zeigt auf vorhandenen Halt, Meilenstein oder Aufgabe; Dauer 15–65 s; Einstellungen lückenlos; Texte überlappen nicht, höchstens 90 Zeichen, mindestens 2,5 s und 15 Zeichen/s; höchstens eine Geste; Ersatztext für jedes persönliche Material; Shader ohne `mediump`, ohne `flat` und ohne `for` mit offener Grenze; je Film höchstens 60 KB. Alle Texte laufen durch die bestehende Begriffsprüfung (`needWords`).
- **Beide Bündel-Plugins in `vite.config.ts` (`testContent`, `oldContent`) müssen `films.json` mitbehandeln.** Sonst steckt der Titel von Kapitel 3 im Build `old`, und die Gegenprobe in `e2e/build-versions.ts` bricht ab.

### Drehbuch (Form, gekürzt)
```json
{ "id": "film-casting-off", "title": "Casting off", "trigger": { "on": "opening" }, "seconds": 50, "music": "night",
  "material": { "boat": { "task": "note-boat-name", "part": "first-line", "max": 20, "else": "the boat" } },
  "shots": [{ "id": "harbour", "from": 0, "to": 11, "camera": [{ "at": 0, "pos": [0,2,9], "look": [0,1,0] }], "props": ["boat","freighter"], "still": 7 }],
  "captions": [{ "from": 1.5, "to": 5, "text": "The bus goes home by freighter." }],
  "sounds": [{ "at": 0, "loop": "waves", "gain": 0.08 }],
  "gesture": { "at": 20, "kind": "hold", "label": "Hold to raise the sail", "seconds": 2, "auto": 4 } }
```

### Spieler
- **Ein Bild hängt nur von `(t, gesture, wait, material, size)` ab.** Kein Aufsummieren, Zufall nur mit festem Startwert. `renderAt(t)` ist damit Test, Standbild und Wiedergabe zugleich. (Schnittstelle `window.film` wie im Probefilm, `drafts/kapitel-3-film/`.)
- **Zeit:** eigene Uhr aus `requestAnimationFrame`-Abständen, ein Abstand zählt höchstens 100 ms. Nicht die Uhr des AudioContext: Den verwirft die App bei jedem Wechsel. Bilder unter 12 ms Abstand werden übersprungen (60-Hz-Grenze). Zeit im Shader je Einstellung ab 0, damit Sinus und Rauschen genau bleiben.
- **Kamera:** Stützpunkte im Drehbuch, weiche Kurve dazwischen, immer mit An- und Auslaufen.
- **Text:** HTML über dem Canvas, Tokens und Schriften der App, Safe Area über `--safe-*`, `aria-live="polite"`; weiche Abdunklung dahinter für AA-Kontrast. Der Bootsname am Heck ist die eine Ausnahme: 2D-Canvas als Textur; passt er nicht (leer, zu lang), bleibt das Heck unbeschriftet.
- **Ton:** neuer Baustein im bestehenden Ton-Player (gefiltertes Rauschen für Wellen, Wind, Regen; kurze Töne für Tau, Holz, Glocke). Ein gemeinsamer AudioContext, kein dritter. `setMusicScreen('film', wunsch)` wählt das Lied und senkt es ab; der Minutentakt in `audio.ts` darf es nicht zurückstellen. Schalter „Sound“ und „Music“ gelten.
- **Geste:** eine Zahl 0…1. An der Stelle hält die Filmzeit an, das Meer läuft weiter (`wait`). Halten füllt sie, Loslassen lässt sie stehen; von selbst geht es nie weiter (Wunsch des Nutzers, 2026-12-23), „Skip“ bleibt da. Es ist ein echter Knopf (44 px, VoiceOver, Tastatur).
- **Immer sichtbar:** „Skip“ oben rechts in der Safe Area, ab dem ersten Bild, als gewöhnliches HTML außerhalb des Canvas.
- **Darunter liegende App:** `inert` und `visibility: hidden`, damit Haus und Boot (SVG mit Bewegung) nicht mitgezeichnet werden.
- Der laufende Film steht als fester Wert in `ui.film`, **nicht** als `$derived`: Merker und Abgleich ändern die Herleitung mitten im Film, er darf dann nicht verschwinden.

## 3. Wann ein Film kommt

`filmDue(view, chapter, seen, queued)` in `src/film/due.ts`, nach dem Vorbild von `openingFor` und `arrival`:

| Auslöser | Fällig, wenn | Doppelt oder verpasst? |
| --- | --- | --- |
| `opening` | wie `openingFor`: laufendes Kapitel, vor dem ersten Meilenstein | Merker je Gerät |
| `milestone: n` | `unseenMilestone(...)` ist n und das Gerät hat ihn nicht gezeigt; läuft **vor** der Szene mit dem Geschenk | der Server kennt `seenBy`: auch nach neuem Telefon nie doppelt, für den Partner nie verloren |
| `arrive: Halt` | `currentLeg` ist dieser Halt | nur der aktuelle Halt; nach neuem Telefon höchstens einer noch einmal |
| `after: Aufgabe` | diese Aufgabe ist die zuletzt erledigte (`done.at(-1)`) | ist die nächste erledigt, kommt er nicht mehr von selbst |

- **Von selbst startet höchstens ein Film je Öffnen der App.** Wer nach Tagen zurückkommt, bekommt keine Kette. Der zweite wartet auf Home als stiller Knopf neben der Postkarte (keine Mahnung, kein Zähler).
- Reihenfolge der Ebenen in `App.svelte`: Film → Meilenstein-Szene → Auftakt. Der Film schickt keine Aktion; „gesehen“ meldet weiter allein die Meilenstein-Szene. Fällt der Film aus, ist dort alles wie heute.
- Der Film des Auftakts endet auf dem Bild von `opening.svg` mit „Let's go“. So bleibt die vorhandene Szene der Ersatz ohne WebGL.
- **Merker:** `Settings.filmsSeen: string[]` (Haus:Kapitel:Film) und `Settings.filmTries: string[]`; Vorgabe leer, alte Geräte bekommen sie über `DEFAULT_SETTINGS`. Zusätzlich sofort in `ui`, falls das Gerät nicht speichern kann. „Later“ und „Skip“ zählen als gesehen.
- **Persönliches** liest `material.ts` nur aus `done` und `past[].done`, nie aus der laufenden Aufgabe: Was dort steht, hat `deriveView` für beide aufgedeckt. Fotos nur über `photos.url(id)`; fehlt eines, zeigt der Film die Einstellung ohne Foto.
- **Kurs:** aus der erledigten Kurswahl. Beide Geräte rechnen dasselbe. Filme der nicht gewählten Insel sind weder fällig noch im Tagebuch.

### Noch einmal ansehen
Im Tagebuch bekommt die Seite eines Halts eine Zeile „Watch again“ je Film dieses Halts (Auftakt auf der ersten, Schluss auf der letzten Seite). Was dort steht, entscheidet **der erreichte Stand (`TripRecord`), nicht der Merker**: Auch Übersprungenes und auf dem anderen Telefon Gesehenes ist da. Das gilt gleich für die laufende und die abgeschlossene Reise (`ended`). Kapitel ohne `films` zeigen nichts Neues; Kapitel 2 bleibt also, wie es ist.

## 4. Wenn etwas schiefgeht: Niemand bleibt hängen

| Fall | Verhalten |
| --- | --- |
| Kein WebGL2, Shader-Fehler, Laden scheitert, kein erstes Bild nach 6 s | ruhige Fassung: Zeichnung des Halts bzw. des Auftakts aus `content/` mit denselben Texten, „Next“ und „Skip“ |
| Kontext verloren | `preventDefault`, anhalten, bis 2 s auf Rückgabe warten, alles neu anlegen, bei `t` weiter; einmal neues Canvas; sonst ruhige Fassung ab dieser Einstellung |
| App-Wechsel oder Sperre mitten im Film | Uhr steht. Bei Rückkehr das stehende Bild mit „Continue“ und „Skip“; der Tipp bringt zugleich den Ton zurück |
| **iOS beendet die App im Film** | Merker „Versuch begonnen“ ist schon gesichert (Warten höchstens 300 ms). Nächster Start: App normal, Film liegt im Tagebuch, dort zuerst in der ruhigen Fassung. **Verhindert eine Absturzschleife.** |
| „Bewegung reduzieren“ | ruhige Fassung: je Einstellung ein Bild aus `renderAt(still)`, Überblendung ohne Bewegung, weiter auf Tippen, keine Zeitgrenze |
| Langsames Gerät | Stufen 2 / 1,5 / 1 / 0,75 × CSS-Pixel, Start 1,5. Median von 30 Bildern über 22 ms: eine Stufe tiefer. Wird es dadurch nicht um 15 % schneller, ist es der Stromsparmodus: zurück auf die alte Stufe. Höchstens zwei Wechsel, bevorzugt am Schnitt |
| Wenig Speicher | ein Canvas, ein Film, Texturen höchstens 1024², Fotos vor dem Hochladen verkleinert, danach alles frei; kein Vorladen des nächsten Films |
| Ohne Netz | Teil und Drehbücher stehen im Precache. Fehlt er doch (Erstinstallation), ruhige Fassung |
| Update wartet | Banner erst nach dem Film; `updates.available` bleibt gesetzt |
| Sicht ändert sich, Kapitel wechselt, Rolle wechselt | Film läuft mit eingefrorenem Material zu Ende; bei Rollenwechsel sofort zu |
| Irgendein Fehler | `try/catch` um jedes Bild: Film zu, Merker gesetzt, App da |

## 5. Bündelgröße

- Heute: `index-*.js` 1,99 MB, davon Inhalte 1,95 MB (komprimiert 0,42 MB). Kapitel 2 allein 1,68 MB; eine Landschaft im Schnitt 77 KB, ein Stück 9 KB.
- Kapitel 3 geschätzt 1,5–1,7 MB (12 Insel- und 1–2 See-Landschaften, 36 Stücke, 3 Räume, Seekarte). `index-*.js` läge bei **rund 3,5–3,7 MB**.
- Die Grenze gilt **je Datei** (`maximumFileSizeToCacheInBytes`, 4 MiB = 4,19 MB) und bricht bei Überschreitung den Build ab. Sie ist unsere eigene Setzung, keine Grenze von iOS.
- **Entscheidung:** Filme und Engine als eigener Teil per `import()`, Ziel unter 0,6 MB. `globPatterns` erfasst ihn von selbst. Also: spät geladen, trotzdem vorab gespeichert. Der Start der App wird durch Filme nicht langsamer.
- Übersteigt `index-*.js` 3,5 MB, die Inhalte je Kapitel in eigene Dateien teilen, statt die Grenze anzuheben. Alle bleiben im Precache, denn frühere Kapitel müssen offline da sein.
- Neuer Wächter-Test: Größe je Datei, `films` nicht in `index-*.js`, Filmteil im Precache-Verzeichnis.

## 6. PFLICHT: Kapitel 1 und 2 bleiben genau, wie sie sind

Wunsch des Nutzers, hat Vorrang vor allem anderen in diesem Plan. Gilt, während Kapitel 3 läuft und danach. Weil kein viertes Kapitel folgt, bleibt Kapitel 3 nach seinem Ende das laufende; Haus und Bus liegen weiter unter `past`.

### 6.1 Was unberührt bleiben muss
- `content/chapter-1/`, `content/chapter-2/`: keine id, keine Reihenfolge von Aufgaben **und Antworten**, kein Platz, keine Zeichnung.
- `shared/rules.ts` (Kapitel wandert unverändert nach `past`; `knowme.judge` wirkt auf frühere Kapitel), `shared/view.ts` (`pastView`, Gutscheintexte über alle Kapitel), `shared/share.ts` (`visiblePhotoIds` samt `past`), `shared/stored-state.ts`, `src/lib/photo-cache.ts`, `src/lib/store.ts` (`past`, nur neue Felder mit Vorgabe), Tabelle `photos`.
- Diese Stellen arbeiten schon heute mit beliebig vielen früheren Kapiteln (gelesen, nicht nur vermutet).

### 6.2 Was angepasst werden muss, und wie Kapitel 2 dabei gleich bleibt

| Stelle | Heute | Anpassung |
| --- | --- | --- |
| `App.svelte`, Zweig ohne bekanntes Kapitel | **Behoben in Phase A, seit `0afd455` auf beiden iPhones (vom Nutzer bestätigt am 2026-12-23).** Vorher: Hat Kapitel 3 begonnen und die App ist noch nicht aktualisiert, zeigt jeder Reiter nur „further along“. Haus, Bus, Tagebuch und Gutscheine sind dann unerreichbar | Hinweis behalten, darunter die früheren Kapitel und Gifts öffnen. **Muss vor Kapitel 3 auf den iPhones sein**, sonst wirkt es nicht |
| `HomeScreen`, Liste `past` | jede Reise heißt „Our trip together“ | Text je Fahrzeug; Layout mit zwei und drei Einträgen prüfen |
| `placeNoun` (`MoveCard`, `MilestoneScene`, `TodayScreen`, dort Vergleich mit `'bus'`) | jede Reise ist „bus“ | neues Feld `vehicle` im Kapitel, **Vorgabe `bus`**; Kapitel 2 wird nicht angefasst |
| `House.svelte` | Vorlesetexte „Scroll the bus“, Farbe neben dem Fahrzeug | aus `vehicle` |
| `Postcard.svelte` | Briefmarke mit Bus fest gezeichnet | Marke je Fahrzeug; die zwölf alten Karten behalten den Bus |
| `TripMap.svelte` | gerade Linien, Fähre | Wegpunkte, Gabelung, Boot nur, wenn die Route sie hat; ohne sie derselbe Pfad Zeichen für Zeichen |
| `trip.ts` (`legsOf` und alle, die Halte lesen) | feste Route | `routeFor(record, chapter)`; ohne Kurswahl kommt **dasselbe Objekt** zurück. Muss den Eintrag aus `past` lesen, nicht nur die Sicht |
| `JournalScreen.svelte` | Seite je Halt | Zeile „Watch again“ nur bei `films` |
| `PastChapterScreen`, `MemoryWall`, `Lanterns`, `GiftsScreen`, `TodayScreen` (`reveals`, `lastShared`) | über alle Kapitel | keine Änderung nötig; nur belegen |
| `motion.ts` `depart` | Bus fährt nach links | Kapitel 2 unverändert, Boot bekommt eine eigene Bewegung |
| `state-size.ts` | Höchststand für zwei Kapitel | drittes Kapitel ergänzen. Gemessen für zwei: 184 KB im ungünstigsten Fall; mit dem dritten geschätzt unter 320 KB, Grenze im Test 1 MB, in D1 2 MB je Wert |
| Schlussszene „Go inside“ | gibt es nicht | setzt nur `ui.pastChapter = 1` |

### 6.3 Belege: was es gibt
- `shared/chapters.test.ts`, `worker/test/old-house.test.ts`, `worker/test/chapter-2.test.ts`: Wechsel ohne Verlust, Gutschein über den Wechsel hinweg einlösbar.
- `e2e/chapters.spec.ts`: Haus und Bus **jedes echten Kapitels** ansehen, Zahl der Stücke gleich, kein „Move“ (läuft über `real`, nimmt Kapitel 3 von selbst mit; Zeitgrenze anheben).
- `e2e/trip.spec.ts`: abgeschlossene **Test**-Reise mit Karte und allen zwölf Tagebuchseiten.
- `e2e/playthrough.spec.ts`: Haus 1 nach Kapitel 2, auch ohne Netz. Läuft nicht im Workflow.
- `e2e/old-app.spec.ts`: prüft mit Kapitel 3 von selbst den Wechsel 2 → 3; die Erwartung „nur Hinweis auf jedem Reiter“ ändert sich durch 6.2.

### 6.4 Belege: was fehlte (Phase A, vor jedem Umbau)
**Punkte 1–7 sind seit 2026-12-22 gebaut** (PROGRESS.md, „Kapitel 3, Phase A“; CLAUDE.md, „Kapitel 1 und 2 sind eingefroren“). Offen bleiben 8 und 9, sie brauchen Kapitel 3.
1. **Altstand** `shared/fixtures/house-before-chapter3.json`, mit dem **heutigen** Code geschrieben, ausgedachtes Paar: Kapitel 1 in `past`, Kapitel 2 kurz vor dem Ende, mit Fotos, Notizen, allen Antwortarten, offener Entscheidung, eingelösten, offenen und geheimen Gutscheinen.
2. **Inhalte eingefroren:** Prüfsumme über Kapitel 1 und 2 in `generated/content.json`. Eine gewollte Korrektur ändert sie bewusst.
3. **Oberfläche eingefroren:** aus dem Altstand das DOM von Haus 1, Bus 2, Karte 2, allen zwölf Seiten und Postkarten sowie Gifts speichern; nach jedem Umbau Zeichen für Zeichen gleich. Dazu Bildvergleich auf Windows.
4. **Echte Reise als früheres Kapitel im Browser:** alle zwölf Seiten von Kapitel 2 mit Fotos beider, Notizen, Fragen, Szenen, auch ohne Netz. Heute nur mit der Test-Reise belegt.
5. **Erinnerungsstücke im alten Haus:** Rahmen in Kapitel 1 antippen und lesen, wenn es unter `past` liegt. Heute nur im laufenden Haus geprüft.
6. **Zwei Kapitel zurück:** Gutschein aus Kapitel 1 während Kapitel 3 einlösen, geheimer aus Kapitel 2 lesbar, `knowme.judge` auf eine Frage aus Kapitel 2, Foto aus Kapitel 2 über `GET /photos/<id>` und nach „Neu verbinden“.
7. **Nicht aktualisierte App** im neuen Kapitel: Haus, Bus, Tagebuch, Gifts erreichbar.
8. **Nach dem Ende von Kapitel 3** und an den Tagen danach: 4–6 noch einmal.
9. `e2e/chapter-end.spec.ts` („am Ende von Kapitel 2 bleibt es still“) gilt dann für das letzte echte Kapitel; umschreiben, nicht abschwächen.

## 7. Wie die Filme geprüft werden

- **Vitest (ohne Browser):** Kamera, Text und Klang zu jeder Zeit; Uhr mit Pausen und Sprüngen; Auflösungsstufen einschließlich 30-Hz-Fall; `filmDue` für alle Auslöser, beide Spieler, neues Telefon, lange Pause; Material mit und ohne eigene Worte; „nichts aus der laufenden Aufgabe“.
- **Playwright WebKit, Windows und Linux:** je Film je Einstellung drei Zeiten über `renderAt`. Geprüft wird: kein GL-Fehler, Shader übersetzt, Bild weder leer noch einfarbig, vor- und rückwärts gesprungen gleich, verschiedene Zeiten verschieden, Text in der Safe Area. Kontaktbogen nach `screenshots/film-*` für die Sichtprüfung. **Keine Referenzbilder über Systeme hinweg** (gemessen verschieden).
- **Ausfälle nachgestellt:** `getContext` liefert null; `WEBGL_lose_context`; `visibilitychange`; reduzierte Bewegung; offline; Neuladen mitten im Film; Speichern scheitert. Jeder Test endet mit: Die App ist bedienbar.
- **Test-Haken** `window.film` nur bei gesetztem Build-Schalter, mit Localhost-Sperre wie `PAARTRIP_CONTENT`; ein Test belegt, dass er im Produktions-Build fehlt.
- **Test-Film** an der Test-Reise (`scripts/test-chapter.ts`), damit die Engine vor Kapitel 3 prüfbar ist. Für Boot und Kurswahl eine weitere kurze Testreise.
- `refresh` in `e2e/phones.ts` geht ausdrücklich an Filmen vorbei (wie am Auftakt), kein `addLocatorHandler`.
- CI-Zeit: im Workflow auf 440×956 rechnen, Ziel höchstens 3 Minuten zusätzlich zu den heutigen rund 25.
- **Nur auf dem echten iPhone:** Tempo und Wärme, Farbbänder auf OLED, Klang und Stummschalter, Rückkehr nach App-Wechsel und Sperre, Stromsparmodus, Speicher samt Musik, Zeichnung als Textur. Als Hilfe zeigt Settings unter der Versionszeile den letzten Film: Bilder/s und Stufe (bleibt auf dem Gerät).

## 8. Reihenfolge

| Phase | Inhalt | Fertig, wenn |
| --- | --- | --- |
| **A Bestand sichern** | 6.4 Punkte 1–6; Lücke „nicht aktualisierte App“ schließen; veröffentlichen | Tests grün gegen unveränderte Oberfläche; Nutzer sieht auf beiden iPhones Haus und Bus wie bisher |
| **B Machbarkeit am Gerät** (abgeschlossen am 2026-12-29, vom Nutzer bestätigt; Abweichungen siehe unten) | ein Film („Casting off“) in der Engine, Spieler, ruhige Fassung, Ton, Geste. Zum Ausprobieren über einen Knopf in Settings, ohne Hinweis auf Kapitel 3; danach entfernt | auf beiden iPhones flüssig (Median ≤ 17 ms, im Stromsparmodus ≤ 34), dreimal App-Wechsel überstanden, Nutzer sagt „wow“ |
| **C Einbau** (gebaut am 2026-12-29; Abweichungen siehe unten) | Schema, `checkFilms`, eigener Teil, `due.ts`, Merker, Tagebuch, Ausfälle | Abschnitte 4 und 7 grün auf Windows und im Linux-Nachbau |
| **D Reise zur See** (gebaut am 2026-12-29; Abweichungen siehe unten) | `vehicle`, Seekarte, Kurswahl, Postkartenmarke | 6.4 Punkt 3 weiter Zeichen für Zeichen gleich |
| **E Filme und Inhalte** | je Film: Drehbuch → Kontaktbogen → strenge Gutachter → Freigabe. Liegt bis zum Schluss außerhalb von `content/` | jedes Motiv auf den ersten Blick erkannt, Größen eingehalten |
| **F Abnahme** | Durchlauf 1 → 2 → 3 mit zwei Geräten, 6.4 Punkte 7–9, Update auf den iPhones **vor** dem letzten Tag von Kapitel 2 | alles grün, beide iPhones aktuell |

**Phase B weicht an diesen Stellen vom Plan ab:** Drehbuch in `src/film/casting-off/script.ts` statt in `content/` (dorthin gehört es erst mit dem fertigen Kapitel). Das Bild ist weiter der Probefilm in JavaScript, nicht in allgemeine Bausteine zerlegt; das lohnt erst, wenn er auf dem iPhone läuft. Die ruhige Fassung ohne WebGL zeigt die Texte im Abendhimmel statt einer Zeichnung, weil es zu Kapitel 3 noch keine gibt. Drei Texturen sind größer als 1024² (die größte 1820×2028); zusammen sind es 75 MB, unter der Grenze von 150. Neu gegenüber dem Plan: Wake Lock gegen die Bildschirmsperre, und nach einem Absturz läuft zuerst die Fassung ganz ohne Grafik.

**Phase C weicht an diesen Stellen vom Plan ab:** Die Drehbücher stehen ganz in `content.json` (`chapter.films`), nicht in einer eigenen `films.json`: Eines ist rund 3 KB groß, schwer sind nur die Bilder, und die sind eigene Teile des Bündels. Damit entfällt auch die Sonderbehandlung in den Bündel-Plugins. Shader liegen beim Bild unter `src/film/<picture>/`, das Drehbuch nennt es mit `picture`; Einstellungen und Kamera gehören zum Bild. Die Prüfungen für Shader und persönliches Material kommen erst mit Phase E, wenn es beides gibt, ebenso der Anlass `ending` (Film 10, per Knopf im Schlussbild). Die Filme hängen nicht an der Test-Reise, sondern an einer eigenen kurzen Test-Seereise (`t5-`); `refresh` geht deshalb nicht an ihnen vorbei. Neu gegenüber dem Plan: Aufbruch und Ankunft kommen nur bis zum Meilenstein ihres Halts von selbst, danach stehen sie auf Home und im Tagebuch.

**Phase D weicht an diesen Stellen vom Plan ab:** Kein eigenes Feld `vehicle`: Ein Kapitel mit `boat` ist eine Seereise, alles andere bleibt beim Bus – zwei Angaben hätten sich widersprechen können. Das Boot auf der Karte rückt nur an Tagen auf See vor, nicht nach jeder Aufgabe; im Hafen liegt es ja. Dazugekommen, weil das Boot wächst (Konzept, 2a): `from` an Raum und Platz (die einzige Änderung, von der der Worker erfährt), `boat.json`, Riggs, Werften mit Begegnung, zwei Ansichten. Eine zweite Insel hat eigene Texte unter `instead`, nicht eigene Aufgaben: Reihenfolge und Zahl der Aufgaben hängen nie am Kurs. Der Knopf „Go inside“ am Schluss gehört zur Schlussszene und kommt mit den Inhalten (Phase E).

**Was die Inhalte in Phase E brauchen:** je Halt eine Landschaft so breit wie das Boot *nach* diesem Halt + 800 und wahlweise einen Vordergrund (Wasser vor dem Rumpf) mit denselben Maßen; `crossing.svg` und `boat/below.svg` für die größte Größe (2000 breit); je Größe ein Rigg, für die Werft eines mit geborgenen Segeln; Rumpfteile, deren Kanten an den Fugen genau zusammenpassen; jede `id` beginnt mit der id der Datei. Maße zum Abschauen: `scripts/test-voyage.ts`.

Jeder Push auf `main` erreicht echte Geräte und braucht die Zustimmung des Nutzers. Reicht die Zeit nicht, zuerst Filme streichen: Auftakt, Meeresleuchten und Heimkehr tragen das Kapitel; die übrigen Szenen funktionieren ohne Film.

## 9. Die drei größten Risiken

1. **Auf dem iPhone ruckelt es oder iOS beendet die App.** Hier nicht messbar; der Rechner sagt darüber fast nichts. Gegenmittel: Phase B vor allem anderen, Stufen, Schutz vor der Absturzschleife, ruhige Fassung.
2. **Der Umbau für das Boot verändert unbemerkt Bus, Karte oder Tagebuch von Kapitel 2.** Beides nutzt dieselben Bausteine. Gegenmittel: Phase A zuerst, neue Felder nur mit der heutigen Vorgabe, Vergleich Zeichen für Zeichen.
3. **Umfang.** Elf Filme in dieser Qualität plus 14 Landschaften, 37 Stücke, ein Boot in drei Größen mit zwei Baustellen und Kurswahl neben dem laufenden Kapitel 2. Gegenmittel: wenige gemeinsame Bausteine (Meer, Himmel, Boot, Ente, Licht), Drehbücher als Daten, klare Streichliste.
