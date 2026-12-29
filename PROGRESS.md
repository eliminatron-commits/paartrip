# PROGRESS – Nhà Mình – PaarTrip

Wiedereinstieg: diese Datei, `tests.json`, `git log`. Regeln und Architektur: `CLAUDE.md`.

## Stand

- **Phase 1/6 – Fundament:** abgeschlossen am 2026-11-11, alle Akzeptanzpunkte P1-01 bis P1-08 erfüllt. Live unter `https://eliminatron-commits.github.io/paartrip/` (Repo `eliminatron-commits/paartrip`, öffentlich, Pages über GitHub Actions). Der Update-Ablauf ist auch live über einen echten zweiten Deploy belegt.
- **Phase 2/6 – Abgleich und Push:** abgeschlossen am 2026-11-12, P2-01 bis P2-10 erfüllt, live seit Commit `a45b30d`. P2-11 (Push-Mitteilung auf dem iPhone) prüft der Nutzer.
- **Phase 3/6 – Haus und Gutscheine:** abgeschlossen am 2026-11-12, P3-01 bis P3-09 erfüllt. Mit Zustimmung des Nutzers am 2026-11-12 hochgeladen, mit eingeschaltetem Test-Knopf.
- **Phase 4/6 – Aufgaben und Rätsel:** abgeschlossen am 2026-11-12, P4-01 bis P4-07 erfüllt. Mit Zustimmung des Nutzers am 2026-11-12 hochgeladen, live seit Commit `7947867` – mit zehn Test-Aufgaben, zum Ausprobieren (siehe unten).
- **Phase 5/6 – Inhalte Kapitel 1:** abgeschlossen am 2026-11-12, P5-01 bis P5-06 erfüllt. Zusammen mit "Refresh" und der Optik-Phase hochgeladen (siehe nächste Zeile).
- **Optik-Phase (vom Nutzer gewünscht, eingeschoben vor der Abnahme) | Opus 5.5 (hoch):** abgeschlossen am 2026-11-13, PO-01 bis PO-06 erfüllt (Stil vom Nutzer freigegeben). Phase 5, "Refresh" und die Optik mit Zustimmung des Nutzers am 2026-11-13 hochgeladen, live seit Commit `396507d` (Workflow grün: Build samt aller Tests 11 Minuten, Worker, Pages; die Live-Adresse liefert den neuen Stand). Laut Nutzer am 2026-11-13 auf beiden iPhones angekommen. Einzelheiten: Abschnitt "Optik-Phase" unten. Der Projekt-Prompt liegt nicht im Repo; er steht im Sitzungsverlauf oder der Nutzer fügt ihn wieder ein.
- **Phase 6/6 – Abnahme:** abgeschlossen am 2026-11-13, P6-01 bis P6-06, P6-09 bis P6-11 und P6-13 bis P6-15 erfüllt; P6-07 (Ton) und P6-08 (Push) prüft der Nutzer auf den iPhones, bei P6-12 den Tarif im Cloudflare-Dashboard. Anleitung für beide Spieler: `ANLEITUNG.md`. Einzelheiten: Abschnitt "Phase 6/6" unten.
- **Auf beiden iPhones installiert** (vom Nutzer gemeldet am 2026-11-11, Stand Phase 1). Seitdem erreicht jeder Push auf `main` zwei echte Geräte. Der Update-Ablauf nach einem echten Deploy (`7027c8e` → `50fb2a7`) hat laut Nutzer auf beiden iPhones funktioniert. Noch nicht auf dem Gerät bestätigt: Darstellung unter Uhr und Dynamic Island.
- Phase 1 lief auf Fable 5.2 statt Opus 5.5. Ein Review durch `pruefer` fand nicht statt, weil die Subagenten erst nach dem Neustart geladen sind.
- Commits tragen die anonyme GitHub-Adresse (lokale Git-Einstellung dieses Repos), damit die private E-Mail-Adresse nicht im öffentlichen Repo steht.
- **Phase 7 – Kapitelwechsel | Opus 5.5 (hoch):** abgeschlossen am 2026-12-06, P7-01 bis P7-11 erfüllt. Live seit Commit `ea4be92`.
- **Phase 8 – Frageformate | Opus 5.5 (hoch):** abgeschlossen am 2026-12-06, P8-01 bis P8-09 erfüllt. Live seit Commit `6943024`.
- **Phase 9 – Notizen und Fotos | Opus 5.5 (hoch):** abgeschlossen am 2026-12-07, P9-01 bis P9-10 erfüllt. Live seit Commit `ca9d0d2`.
- **Phase 10 – Reise-Oberfläche | Opus 5.5 (hoch):** abgeschlossen am 2026-12-10, P10-01 bis P10-13 erfüllt (Karte und Tagebuchseite am 2026-12-10 vom Nutzer freigegeben, Bus und Landschaften schon vorher). Live seit Commit `159ae93` (mit Zustimmung des Nutzers am 2026-12-10 hochgeladen). Kapitel 1 ändert sich dadurch nicht, die Reise bleibt in `drafts/`.
- **Phase 11 – Inhalte Kapitel 2:** abgeschlossen am 2026-12-12, P11-01 bis P11-13 erfüllt (Gutscheintexte und Bus im Endstand am 2026-12-12 vom Nutzer freigegeben), Commit `3fc5882`, live seit 2026-12-13 (siehe Phase 12).
- **Phase 12 – Abnahme Kapitel 2 | Opus 5.5 (mittel):** geprüft am 2026-12-12, P12-01 bis P12-08 erfüllt. **Live seit Commit `67b522f`** (mit Zustimmung des Nutzers am 2026-12-13 hochgeladen). Der erste Versuch am 2026-12-12 (`7751123`) brach an drei Browser-Tests ab und veröffentlichte nichts; korrigiert wurde nur der Testaufbau. Was nur der Nutzer sehen konnte, hat er am 2026-12-15 bestätigt: Beide iPhones haben aktualisiert (Rest von P12-08); Start, Wischen im Bus, Karte, Tagebuch und Start ohne Netz laufen flüssig (P12-05). Einzelheiten im Abschnitt „Phase 12“.
- **Auftakt von Kapitel 2 | Opus 5.5 (hoch):** vom Nutzer am 2026-12-14 beauftragt („ja bauen“), gebaut am selben Tag, PA-01 bis PA-07 erfüllt. **Live seit Commit `8364653`** (2026-12-14, 23:09 Uhr, mit Zustimmung des Nutzers). Laut Nutzer am 2026-12-15 auf beiden iPhones angekommen: Die Szene erschien, der Bus fuhr flüssig los. Einzelheiten im Abschnitt „Auftakt von Kapitel 2“.
- **Kapitel 3, Phase A – Bestand sichern | Opus 5.6:** vom Nutzer am 2026-12-22 beauftragt („ja, fang mit dem ersten bauschritt an“), gebaut am selben Tag, K3A-01 bis K3A-09 erfüllt. **Live seit Commit `0afd455`** (2026-12-23, 00:24 Uhr, mit Zustimmung des Nutzers). Laut Nutzer am 2026-12-23 auf beiden iPhones angekommen, Haus und Camper wie vorher. Einzelheiten im nächsten Abschnitt.
- **Kapitel 3, Phase B – Film auf dem iPhone | Opus 5.6:** vom Nutzer am 2026-12-23 beauftragt („Ja, anfangen“), gebaut am selben Tag, K3B-01 bis K3B-07 erfüllt. **Live seit Commit `805f310`** (2026-12-23, 16:44 Uhr, mit Zustimmung des Nutzers). Laut Nutzer läuft er flüssig, aber der Text flackerte; Ursache behoben (Abschnitt unten), live seit Commit `d49c26d` (2026-12-23, 20:50 Uhr, mit Zustimmung des Nutzers). Seit `ec6dcd3` (23:05 Uhr) wartet er außerdem, bis jemand hält. Vom Nutzer am 2026-12-29 bestätigt („Ja, passt“). Der Testknopf ist wieder ausgebaut, live seit Commit `374f8c6` (2026-12-29, 07:30 Uhr, mit Zustimmung des Nutzers). Phase B ist abgeschlossen. Einzelheiten im übernächsten Abschnitt.
- **Kapitel 3, Phase C – Filme einbauen | Opus 5.6:** vom Nutzer am 2026-12-29 beauftragt („Ja, anfangen“), gebaut am selben Tag. K3C-01 bis K3C-09 erfüllt. Live seit Commit `8a8de25` (2026-12-29, 17:02 Uhr, mit Zustimmung des Nutzers; Workflow 52552153900 grün mit 739 Vitest- und 135 Browser-Tests, 36 Minuten; Haus des Paars unverändert). Phase C ist abgeschlossen. Einzelheiten im nächsten Abschnitt.
- **Kapitel 3, Phase D – Reise zur See | Opus 5.6:** vom Nutzer am 2026-12-29 beauftragt („Ja, anfangen“), gebaut am selben Tag, K3D-01 bis K3D-13 erfüllt. Noch nicht hochgeladen (das entscheidet der Nutzer). Einzelheiten im nächsten Abschnitt.

## Kapitel 3, Phase D – Reise zur See: gebaut am 2026-12-29

**Was entstanden ist** (Bauplan in CLAUDE.md, „Seereise mit Boot“)
- **Boot statt Bus:** zwei Ansichten, „On deck“ und „Below deck“, jede einen Bildschirm hoch. Gewechselt wird mit dem Schalter oder einem Tipp auf die Luke. Wer ein Stück aufstellt, landet von selbst in der richtigen Ansicht.
- **Das Boot wächst** an zwei Häfen, von einem auf drei Bildschirme Breite. Neue Plätze gibt es erst, wenn das Boot so weit ist; alle Möbel bleiben stehen. Durchgerechnet mit den Zahlen aus dem Konzept: Es geht genau auf, kein Bauzug entfällt.
- **Baustelle am Steg:** je Aufgabe ein Schritt weiter, in beiden Ansichten, mit einem Satz auf einer Tafel. Das Boot bleibt dabei im Hafen am Steg. Wer dort Schiffe baut, trifft das Paar einmal als Hinweis auf Home, danach steht die Begegnung im Reisetagebuch.
- **Seekarte:** Der Weg führt in Bögen um das Land herum, das Boot steht dort, wo das Paar ist, und am Ziel brennt von Anfang an ein Licht. Am ersten Tag eines Halts ist man noch auf See.
- **Kurswahl:** Vor der Wahl stehen beide Inseln auf der Karte. Sind sich beide einig, gilt das; sonst steuert, wer den anderen richtig getippt hat, sonst der Kapitän. Landschaft, Postkarte, Szene, Aufgaben und Film gehören danach zur gewählten Insel, die andere bleibt als blasser Punkt („One for next time“).
- **Postkarte:** Die Briefmarke trägt das Boot, auf den zwölf alten Karten weiter den Bus.
- **Auftakt:** Das Boot legt ab und gleitet aus dem Bild.

**Beim Paar ändert sich nichts.** Kein echtes Kapitel hat ein Boot; das veröffentlichte Inhaltsbündel ist Byte für Byte das von vorher. Ausprobiert wird alles an der Test-Seereise (`scripts/test-voyage.ts`), die nur im Test-Bündel steht; ihre Zeichnungen sind absichtlich einfach, die echten kommen in Phase E.

**Geprüft:** Linux-Nachbau des Workflows: Typprüfung, 837 von 837 Vitest- und 147 von 147 Browser-Tests grün. Windows: Typprüfung und 837 von 837 grün, Browser-Tests 146 von 147. Der eine („ein gedrückter Platz bleibt unter dem Finger“, `e2e/house.spec.ts`) blieb beim Tippen auf „Home“ hängen, bevor das Haus offen war: Der Test-Browser lieferte ab da kein Bild mehr, während andere Projekte den Rechner zu über 90 % auslasteten. Danach allein achtmal von acht grün. Boot, Werft, Yacht, Kajüte, Karte, Begegnung und Postkarte bei 440×956, das Boot auch bei 375×667 und im Querformat am Bild angesehen. Im Bau für die Veröffentlichung steht kein Wort der Seereise; `content/`, `worker/`, die Altstände und die eingefrorenen Bildschirme sind unberührt. Der Bus ist nicht zäher geworden: Weil die Bus-Tests im Linux-Lauf bis zu viermal so lange brauchten wie zuletzt, liefen drei von ihnen abwechselnd auf dem vorigen und dem neuen Stand – gleich schnell bis auf die Schwankungen durch die Last (voll eingerichteter Bus: 1,6 / 1,7 / 1,5 gegen 1,4 / 1,1 / 1,8 Minuten). Größtmöglicher Stand mit drei Kapiteln: 299 KB (Grenze 2 MB). Auf dem iPhone ist davon nichts zu sehen und deshalb nichts geprüft.

**Zum Testen auf einem ausgelasteten Rechner:** `CI=1 npx playwright test --workers=7` nimmt die längeren Zeitgrenzen des Workflows; geprüft wird dasselbe. Nicht gleichzeitig Vitest, Typprüfung und Builds laufen lassen, sonst reißen die Starts der Worker-Tests ihre 10 Sekunden.

**Danach:** Phase E (Filme und Inhalte: Zeichnungen, Aufgaben, Szenen, Stücke, vier Gutscheine mit Texten vom Nutzer), dann Phase F (Abnahme). Was die Zeichnungen brauchen, steht in `drafts/kapitel-3-technik.md`, Abschnitt 8.

## Kapitel 3, Phase C – Filme einbauen: gebaut am 2026-12-29

**Was entstanden ist** (Bauplan in CLAUDE.md, „Wann ein Film kommt“)
- **Ein Film ist jetzt Inhalt.** Texte, Zeiten, Klänge, Geste und Anlass stehen in einer Datei `films/<id>.json`, der Bau prüft sie: Lesezeit, Überlappung, Geste, ruhige Fassung, Bezüge, vietnamesische Begriffe. Im Code steht nur noch das Bild.
- **Er kommt von selbst an seiner Stelle:** nach dem Auftakt, bei der Ankunft an einem Halt, vor der Szene eines Meilensteins. Je Gerät einmal, höchstens einer je Öffnen der App; nur der vor einer Szene kommt immer.
- **Verschoben oder verpasst:** auf Home ein stiller Knopf mit dem Titel, solange das Paar an diesem Halt ist. Im Reisetagebuch liegt jeder erreichte Film unter der Postkarte, auch nach dem Ende der Reise.
- **Übergänge:** Der Film blendet über das Ende der Abfahrt auf und gibt am Schluss weich den Blick auf App oder Szene frei; dazwischen blitzt nichts auf.
- **Ohne Grafik** steht unter den Texten die Zeichnung des Auftakts oder des Halts. Dabei gefunden und behoben: Der Schlusstitel stand dort mitten auf der Zeichnung und war zu blass (Kontrast 3,15); ohne Bild steht er jetzt oben im Himmel.

**Beim Paar ändert sich nichts.** Kein echtes Kapitel hat einen Film, Kapitel 1 und 2 sind weiter eingefroren, der Worker erfährt nichts von Filmen. Ausprobiert wird alles an der kurzen Test-Seereise, die nur im Test-Bündel steht.

**Geprüft:** Typprüfung und 739 Vitest-Tests grün, unter Windows und im Linux-Nachbau. Browser-Tests im Linux-Nachbau 134 von 134. Unter Windows 133 von 134: Ein neuer Test (Texte ohne Grafik, Kontrast auf 18 Seiten) riss unter Last seine Zeitgrenze. Er ist jetzt in zwei geteilt, ohne dass eine Prüfung wegfiel (zusammen 135 Tests), und hat 120 statt 90 Sekunden; danach alle 8 Tests aus `film-trip.spec.ts` auf beiden Systemen grün. Im Bau für die Veröffentlichung kommt kein Text eines Films vor; `content/`, `worker/` und die eingefrorenen Bildschirme sind unberührt. Übergänge, Home und Tagebuch am Bild angesehen. Auf dem iPhone ist davon nichts zu sehen und deshalb nichts geprüft.

**Danach:** Phase D (Boot statt Bus, Seekarte, Kurswahl, Postkartenmarke).

## Kapitel 3, Phase B – Film auf dem iPhone: gebaut am 2026-12-23

**Anlass:** Kapitel 3 lebt von Filmen, die das iPhone live rechnet. Ob das dort flüssig läuft, lässt sich am PC nicht messen. Deshalb kommt zuerst ein einziger Film zum Ausprobieren in die App, bevor weitere entstehen. Plan: `drafts/kapitel-3-technik.md`, Abschnitt 8.

**Was entstanden ist**
- **Der freigegebene Probefilm „Casting off“** liegt jetzt in `src/film/casting-off/` und startet über „Play the test film“ ganz unten in den Einstellungen. Der Nutzer weiß, dass der Knopf auf beiden iPhones zu sehen ist, und ist einverstanden. Der Abschnitt sagt selbst, dass er nur ein Test ist.
- **Neu gegenüber dem Probefilm:** Titelkarte, „Skip“, die Geste „Hold to raise the sail“, Wellen, Wind und kurze Klänge unter dem leiseren Abendlied, ein dunklerer Himmel hinter den Texten, „Done“ neben dem Boot. Zwei Texte stehen etwas länger, weil sie sonst zu kurz zum Lesen waren.
- **Abspieler** mit Schutz für jeden Ausfall (CLAUDE.md, „Filme“).
- **Messwerte** unter dem Knopf: Bilder je Sekunde im Ganzen und je Einstellung, verspätete Bilder, Schärfe, Unterbrechungen. Sie bleiben auf dem Gerät.

**Geprüft**
- Windows: Typprüfung grün, 701 von 701 Vitest-Tests. Browser-Tests 119 von 120 im ganzen Lauf; „offline: Ein Schritt wartet auf dem Gerät …“ (`e2e/tasks.spec.ts`) riss unter Last seine Zeitgrenze und war danach allein sechsmal von sechs grün. Danach kamen die Korrektur des leeren Bilds und ihr Test dazu: alle 14 Film-Tests grün.
- Linux-Nachbau des Workflows mit dem endgültigen Stand: Typprüfung, 701 Vitest- und 121 Browser-Tests grün, auch „offline“. Die Film-Tests brauchen dort zusammen knapp drei Minuten, auf zwei Arbeiter verteilt; auf GitHub dauert es länger.
- Ganzer Durchlauf in echter Geschwindigkeit in Edge am PC: 1,7 s Laden, 71 s Film, 0 % verspätete Bilder. Über das iPhone sagt das nichts.
- Nach dem Hochladen: Workflow 51364116654 grün (Tests und Build knapp 38 Minuten), die Live-Adresse nennt `805f310`, der Film liegt dort und im Precache, der Test-Griff fehlt; das Haus des Paars ist in allen Zahlen unverändert (lesende Abfrage vorher und nachher).
- Ton nur gerechnet, nicht gehört: Wellen und Wind liegen im Mittel etwa so laut wie das abgesenkte Lied, nichts übersteuert.

**Was der Nutzer auf den iPhones prüft:** Ruckeln, Wärme, Ton (Stummschalter aus – die App achtet ihn), Rückkehr nach einem App-Wechsel, ob das Bild bis an alle Ränder reicht. Dazu die Messwerte.

**Rückmeldung des Nutzers vom iPhone (2026-12-23):** „flüssig aber ein paar fehler. der text flackert manchmal.“ Daraufhin behoben, live seit `d49c26d` (Workflow 51413810918 grün, knapp 47 Minuten; Haus des Paars in Ordnung):
- **Text:** Jeder der zwölf Texte stand ein Bild lang voll da, bevor er aufblendete; er kam ohne Deckkraft ins Dokument. Mit einem Test nachgestellt, der bei jedem Bild mitschreibt, was zu sehen ist: vorher zwölf von zwölf, nachher keiner. Die Abdunklung hinter dem Text ist nur noch so breit wie der Bildschirm (vorher dreimal so breit; iOS zeichnet so große Flächen womöglich in Kacheln nach – vermutet, nicht belegt).
- **Bild:** Den ganzen Film nach Sprüngen abgesucht (15.552 Bilder je Bildschirmgröße). Behoben: der Schein der Laterne am rechten Rand (18,4 s), die Bugwelle (34,2 s), die Unschärfe des Hintergrunds (11,5 und 22,0 s), das Tauende, der Anfang des Segels, der Sonnenschein dahinter, der zweite Wasserring, Flügel und Aufsetzen der Ente, im Querformat der Frachter (30,8 s). Übrig sind nur gewollte Wechsel: die Leine beim Loslassen, Flügelschlag und Kopfdrehen der Ente.
- **Dabei gefunden:** Fiel die Grafik mitten im Aufblenden aus, blieb der Text in der ruhigen Fassung halb durchsichtig.
- **Geprüft:** Typprüfung, 701 Vitest- und 127 Browser-Tests grün, unter Windows und im Linux-Nachbau. Auf Nachfrage, ob ihm noch etwas aufgefallen sei: „passt“.

**Wunsch des Nutzers (2026-12-23): Der Film wartet an der Geste** („wartet es in der finalen version dann auch? aktuell passiert es ja automatisch“, auf Nachfrage „ja warten“). Bisher ging es nach vier Sekunden von selbst weiter; jetzt nur noch durch Halten (oder einen Klick der Vorlesehilfe), „Skip“ bleibt da. Hält 60 s niemand, wird der Wake Lock freigegeben. „Two holes, two patches“ beginnt 0,6 s später, damit beim Loslassen kein halb eingeblendeter Text stehen bleibt. Live seit Commit `ec6dcd3` (2026-12-23, 23:05 Uhr, mit Zustimmung des Nutzers; Workflow 51442896981 grün, Haus des Paars unverändert). Vorher geprüft: Linux-Nachbau 701 Vitest- und 127 Browser-Tests grün; Windows 701 und 126 von 127 – „Seite 1 bis 6 des Reisetagebuchs“ (`e2e/past-chapters.spec.ts`) riss beim Aufnehmen eines Bilds seine Zeitgrenze und war danach allein dreimal von drei grün, samt Bildvergleich.

**Bestätigung des Nutzers (2026-12-29):** „Ja, passt“, auf die Bitte, mit `ec6dcd3` auf Text, Halten, Ton und Wärme zu achten. Die Messwerte unter dem Knopf hat er nicht genannt, den Stromsparmodus und das zweite iPhone nicht eigens erwähnt.

**Testknopf ausgebaut (2026-12-29, wie versprochen):** `src/screens/settings/FilmTest.svelte` und sein Aufruf sind weg, die Einstellungen enden wieder mit „About“. Der Film bleibt im Bündel und im Precache (98 KB) und ist bis Kapitel 3 nirgends zu öffnen; die Browser-Tests öffnen ihn über `window.playFilm`, das nur der Test-Build hat. Geprüft: Typprüfung und 701 Vitest-Tests grün, unter Windows und im Linux-Nachbau. Im ganzen Browser-Lauf scheiterten auf beiden Systemen zwei Film-Tests, die die Messwerte aus dem ausgebauten Abschnitt ablasen; sie lesen sie jetzt aus dem Speicher des Geräts, danach alle 20 Film-Tests auf beiden Systemen grün. Unter Windows rissen im ganzen Lauf außerdem vier Tests unter Last ihre Zeitgrenze (`house`, `tasks`, zweimal `trip`); im Linux-Nachbau und in der Wiederholung waren sie grün. Live seit Commit `374f8c6` (Workflow 52458413907 grün, knapp 49 Minuten; Haus des Paars unverändert).

**Danach:** Phase C (Drehbuch nach `content/`, Schema, wann ein Film kommt, Tagebuch).

## Kapitel 3, Phase A – Bestand sichern: gebaut am 2026-12-22

**Anlass:** Haus, Campingbus, Reisetagebuch und Errungenschaften müssen in Kapitel 3 anschaubar bleiben wie bisher (feste Bedingung des Nutzers). Bevor am Boot gebaut wird, muss jede ungewollte Änderung daran auffallen. Plan: `drafts/kapitel-3-technik.md`, Abschnitte 6 und 8.

**Was entstanden ist**
- **Altstand** `shared/fixtures/house-before-chapter3.json`: das ausgedachte Paar Mira und Tom, mit den heutigen Regeln Tag für Tag durch beide Kapitel gespielt. Alle Antwortarten, Fotos und Notizen von beiden, je Kapitel eine offene Entscheidung, Gutscheine in jedem Stand, drei geheime anstelle eines Dekostücks.
- **Vier Wächter** über Inhalte, Regeln, Worker und Oberfläche (CLAUDE.md, „Kapitel 1 und 2 sind eingefroren“). Die Vergleichsdateien in `e2e/frozen/` stammen aus einem Build der veröffentlichten Version `8364653`, nicht aus der geänderten App.
- **Lücke geschlossen:** Beginnt ein neues Kapitel, bevor die App aktualisiert ist, stehen auf Home die Türen zu den früheren Kapiteln, auf Gifts alle Gutscheine (einlösen geht); der Hinweis auf das Update hat einen Knopf „Open settings“. Vorher zeigte jeder Reiter nur den Hinweis.
- Sonst ändert sich in der App nichts. Die Liste der früheren Kapitel auf Home ist dafür ein eigener Baustein (`PastChapters.svelte`).

**Geprüft**
- Typprüfung und 662 Vitest-Tests grün, unter Windows und im Linux-Nachbau des Workflows.
- Browser-Tests: im Linux-Nachbau 107 von 107 grün. Unter Windows 106 von 107; „ohne Sicherung: Mit einem Code von A …“ (`e2e/sync.spec.ts`) riss seine Zeitgrenze, während Linux gleichzeitig lief, und war danach allein sechsmal von sechs grün.
- Die geänderte App ist auf allen eingefrorenen Bildschirmen Zeichen für Zeichen gleich mit `8364653`, unter Windows auch im Bild.
- Gegenprobe: Ein um 4 Einheiten verschobenes Stück, eine etwas andere Wandfarbe, 3 px Versatz, eine kleinere Überschrift und ein fehlendes Herz fielen auf; ohne Änderung schlug nichts an.
- Nach dem Hochladen: Workflow 51191931491 grün (Tests und Build 27 Minuten), die Live-Adresse nennt `0afd455`, das Haus des Paars ist in allen Zahlen unverändert (lesende Abfrage vorher und nachher).
- Auf beiden iPhones vom Nutzer am 2026-12-23 bestätigt: „Ja, alles wie vorher“.

**Beobachtet, nicht geändert:** Auf der Karte von Kapitel 2 stehen die Schilder von Chiang Mai, Hạ Long und Đà Nẵng je nach Moment in einer von zwei Lagen, beide lesbar. Das war schon in der veröffentlichten Version so.

**Abgeschlossen.** Die geschlossene Lücke wirkt, denn diese Version ist vor Kapitel 3 auf beiden Geräten. Als Nächstes: Phase B, ein Film auf dem iPhone (`drafts/kapitel-3-technik.md`, Abschnitt 8).

## Auftakt von Kapitel 2: gebaut am 2026-12-14

**Anlass:** Der Nutzer fragte am Ende von Kapitel 1, ob es ein Intro zu Kapitel 2 gibt. Es gab keines.

**Was entstanden ist:** Beim ersten Öffnen von Kapitel 2 steht der Bus am Abend vor dem Haus aus Kapitel 1, dazu 62 Wörter und „Let's go“. Beim Tippen springt der Motor an, der Bus fährt nach links aus dem Bild, dahinter kommt der Garten zum Vorschein, dann steht die App auf Home in Hamburg. Jeder sieht es einmal auf seinem Gerät, auch wenn das Kapitel schon läuft, aber nur bis zum ersten Meilenstein. Aufbau und Regeln: CLAUDE.md, „Auftakt eines Kapitels“.

**Entscheidungen:**
- Merker nur auf dem Gerät; Worker, Stand, Sicht und Aktionen sind unverändert. Die neue App läuft also mit dem Worker, der schon live ist, und umgekehrt.
- Der Bus ist aus den Teilen der echten Bus-Zeichnungen zusammengesetzt (Dach, Fahrerhaus, Tür, Räder, Klappen), neu ist nur die geschlossene Seitenwand. Das Haus zeigt von außen, was man aus Kapitel 1 von innen kennt.
- Keine Koffer im Bild: Sie blieben nach der Abfahrt auf dem Gehweg stehen.
- Die Abfahrt war nicht ausdrücklich bestellt. Der Nutzer hatte nach einer „cutscene“ gefragt; ohne sie wäre es ein Standbild.

**Zeichnung:** drei unabhängige Entwürfe, zwei Gutachter, der beste dreimal nachgebessert, zuletzt 8,6 von 10 ohne schweren Mangel. Danach noch Kissen und Wolkenbänder korrigiert.

**Review durch `pruefer`** (drei Blickwinkel, Gegenprobe jedes Befunds): neun Befunde, acht bestätigt, alle behoben:
- Ließ sich der Merker nicht speichern, saß der Spieler hinter der Szene fest. Jetzt geht es immer los.
- Die Szene blendete aus, während noch ein Drittel des Busses im Bild stand.
- Auf sehr kurzen iPhones (375×667, 812×375 quer) rollte die Szene. Geprüft sind jetzt sechs Größen.
- Der Update-Hinweis konnte „Let's go“ verdecken, wenn die Einstellungen offen waren.
- Vier Tests belegten weniger, als ihr Name sagte (Abfahrt, Tipper während der Abfahrt, Ende von Kapitel 2, Inhalt der Zeichnungen).
- **Nachprüfung der Korrekturen:** ein fehlender Test ergänzt (Update-Hinweis über dem Knopf). Bewusst offen: Auf iPhones mit höchstens 375 px Höhe im Querformat verdeckt ein gerade wartender Update-Hinweis die letzte Textzeile.

**Checks am endgültigen Stand (2026-12-14):** Typecheck 0 Fehler, Vitest 653/653, Produktions-Build ohne Fehler, Playwright 97/97 im Nachbau des Workflows (WSL, vier Kerne, zwei Testbrowser, 23 Minuten). Auf Windows 97/97 vor der letzten Korrektur am Testserver, danach dort noch einmal `trip.spec.ts`. Der Durchlauf von Kapitel 2 lief mit dem Auftakt grün, vor den Korrekturen aus dem Review.

**Zwei Lehren aus den Testläufen:**
- Ein Wegtippen nebenbei (`addLocatorHandler`) geht von der Frist der Prüfung ab, der die Szene im Weg liegt. Unter Last rissen dadurch zehn fremde Tests. Deshalb geht `refresh` ausdrücklich am Auftakt vorbei.
- Der Testserver schloss ungenutzte Verbindungen nach sechs Sekunden. Ein Aufruf nach 5999 ms traf genau diesen Moment und riss ab. Nachgestellt (8 von 800, mit längerer Frist 0 von 800) und behoben; das hätte auch jeden früheren Lauf auf GitHub treffen können.

**Freigabe:** Bild und Text dem Nutzer am 2026-12-14 gezeigt, „Ja, hochladen“.

**Veröffentlicht am 2026-12-14 (Lauf 49399836341):** Workflow grün (Vitest 653/653, Playwright 97/97 in 25 Minuten, Worker, Pages). Die Live-Adresse liefert `8364653` mit dem Auftakt, der Worker antwortet und weist fremde Herkunft ab. Das Haus des Paars ist laut lesender Abfrage in allen Zahlen unverändert.

**Einmalig geprüft, mit der Version, die bis dahin live war (`67b522f`):** Beginnt Kapitel 2 dort und kommt das Update erst danach, erscheint der Auftakt auf beiden Geräten einmal, und der Spielstand bleibt.

**Auf den iPhones (vom Nutzer gemeldet am 2026-12-15):** Beide zeigen `8364653`. Die Szene kam auf beiden einmal, und der Bus fuhr flüssig los. Auch der Rest der Reise läuft flüssig: Start, Wischen im Bus, Karte, Tagebuch und Start ohne Netz.

## Phase 12 – Abnahme Kapitel 2: geprüft am 2026-12-12, live seit 2026-12-13

**Stand des echten Hauses:** nur lesend abgefragt, ohne Namen und Texte, und nur lokal nachgestellt. Zahlen daraus stehen bewusst nicht hier, denn das Repo ist öffentlich. Die Reise beginnt am Tag nach der 30. Aufgabe; wird später hochgeladen, beim ersten Abgleich danach.

**Durchlauf (P12-01):** `npm run test:playthrough` spielt Kapitel 2 ganz über die Oberfläche auf zwei nachgestellten iPhones, Tag für Tag, rund 20 Minuten.
- Alle 60 Aufgaben, 20 Bauzüge, 7 Dekostücke, 12 Szenen, 27 Stücke im Bus: grün am endgültigen Stand. Keine Meldung in der Konsole, keine hängende Aktion, kein verborgener Gutscheintext in einer Antwort des Servers.
- Zweite Variante mit `PLAYTHROUGH_SECRETS=1`, ebenfalls grün am endgültigen Stand: Beide hinterlegen unterwegs einen geheimen Gutschein. Dann stehen 25 Stücke, denn ein geheimer Gutschein nimmt dem Dekostück seines Meilensteins den Platz.

**Übergang vom Altstand (P12-02):**
- `worker/test/old-house.test.ts`: ein Haus aus der Zeit vor Phase 7 liegt unverändert in D1 und spielt über die echte Schnittstelle bis in die Reise. Nichts geht verloren, ein Gutschein aus Kapitel 1 lässt sich unterwegs einlösen.
- Einmalig, nur lokal: der nachgestellte Stand des echten Hauses (Struktur ohne Namen und Texte). Die Reise beginnt am Tag nach der 30. Aufgabe, alles bleibt erhalten. Jede mögliche Wahl in den letzten beiden Bauzügen wurde durchprobiert, keiner geht leer aus.

**Ältere App (P12-03):**
- `e2e/old-app.spec.ts` mit einem Build ohne das letzte Kapitel.
- Einmalig mit dem Build aus `159ae93`, der Version auf den iPhones: Kapitel 1 läuft gegen den neuen Worker weiter, nach dem Wechsel steht ein Hinweis, „Update“ führt ohne neues Koppeln nach Hamburg. Eine liegengebliebene Aktion wird abgelehnt und hält nichts auf.

**Gratis-Tarif (P12-04), lokal gemessen:**
- Stand am Ende von Kapitel 2: gespielt 91 KB, größtmöglich 184 KB (theoretisch 315 KB); Grenze 2 MB.
- Antwort auf einen Abgleich: 88 KB, gzip 5 KB.
- Rechenzeit je Abgleich in Node: Median 0,5 bis 0,8 ms, 95 % unter 1,3 ms; Grenze 10 ms. Nicht gemessen ist die Zeit in der echten Umgebung.
- Zugriffe: höchstens 10 je Abgleich mit einer Aktion, 7 je Cron-Lauf; Grenze 50. Über 50 käme nur ein Abgleich mit rund 24 wartenden Mitteilungen auf einmal. Offline sammelt sich so viel nicht an, und verloren gingen nur Mitteilungen, denn gespeichert ist dann schon.

**Review durch `pruefer`** (fünf Blickwinkel, Gegenprobe jedes Befunds): 27 Befunde, 25 bestätigt (mehrere doppelt), zwei Geschmackssache. Alle bestätigten sind behoben:
- **Neue Aufgabe nicht im Bild:** Wer die App weit unten auf Today verließ, sah am nächsten Tag nur alte Antworten. Today beginnt jetzt bei einer neuen Aufgabe oben, ebenso beim Tippen auf den offenen Reiter.
- **Gemeinsame Aufgaben im echten Leben:** „We did it“ statt „It arrived“, denn dort kommt nichts an. Das gilt auch für Kapitel 1.
- **Wortlaut der Reise:** „from the Alps“ (`nameInText`), „Journey's end: Đà Nẵng“ statt „Farewell“, „for your bus“, „Something waits in the bus“.
- **Bild:** Der Lichtkegel unter der Trittstufe hatte harte Kanten und ist weg. Ein Stern im Kopf des Tagebuchs sah aus wie ein Trennpunkt. Ortsname und Auslassungspunkte brechen nicht mehr ungünstig um.
- **Anleitung:** Bei „This phone isn't linked …“ riet sie, ein neues Haus anzulegen, auch wenn der Platz nur auf ein anderes iPhone umgezogen war. Dazu fehlten Tipp und Herz bei „Kennst du mich?“.
- **Tests:** schärfer bei verhüllten Gutscheinen, Landschaft je Halt und angenommenen Aktionen der älteren App.
- **Nachprüfung der Korrekturen** (zwei `pruefer`): fünf kleine Nachträge, alle behoben. Die Anleitung verrät das Reiseziel nicht mehr. Ein Stern stand mitten in der Überschrift „Today“. Das Licht unter der Markise läuft seitlich weich aus. `nameInText` geht durch die Prüfung der vietnamesischen Begriffe. Die Einstellungen springen nicht nach oben, wenn im Hintergrund eine neue Aufgabe kommt.

**Anleitung (P12-06):** Die Reise steht in `ANLEITUNG.md` als Abschnitt 8 am Ende hinter einer Warnung. Der Hinweis zum Teilen-Knopf in Safari stützt sich auf Wissen über iOS 26 und ist nicht am Gerät geprüft.

**Checks am endgültigen Stand:** Typecheck 0 Fehler, Vitest 636/636, Playwright 91/91, beide Durchläufe grün, Produktions-Build ohne Fehler. Die fünf letzten Nachträge hat nach der Nachprüfung niemand mehr unabhängig gelesen, sie sind durch die Tests und die Bilder belegt.

**Gescheiterter Workflow am 2026-12-12 (Lauf 49012139761) und Korrektur am 2026-12-13:** 88 von 91 Browser-Tests grün; `journal.spec.ts` (Tagebuch) und `trip.spec.ts` (Home am Start der Reise, Bus wischen) liefen in ihre Zeitgrenze. An der App lag es nicht.
- **Ursache:** Die Helfer in `e2e/phones.ts` brachen jeden Klick nach einer Sekunde ab und begannen von vorn. Der Rechner von GitHub zeichnet ohne Grafikkarte und braucht für einen Klick auf Home länger – die Schleife kam nie ans Ziel.
- **Korrektur, nur am Testaufbau:** `ONE_TRY` (10 s je Klick), die Zeitgrenzen je Test und je Prüfung über `timeLimit` (im Workflow das Dreifache), ein erneuter Abgleich in `openTask`, wenn der Stand nicht ankam. Geprüft wird dasselbe wie vorher.
- **Beleg:** dieselben Schritte wie im Workflow in Ubuntu 24.04 (WSL) mit vier Kernen und zwei Testbrowsern. Ungebremst 91/91 (17 Minuten), auf unter GitHub-Tempo gebremst 91/91 (55 Minuten, am Endstand 60; GitHub brauchte 39). Gegenprobe mit dem alten Testaufbau in derselben Bremsung: genau die drei Tests von GitHub scheitern, mit denselben Meldungen. Windows auf zwei Kernen: 91/91. Am Endstand mit allen Kernen: Typecheck 0 Fehler, Vitest 636/636, Playwright 91/91, Produktions-Build ohne Fehler. Durch `pruefer` gelesen, ein Hinweis (auch die Frist je Prüfung über `timeLimit`) übernommen.
- **„Eingefrorene“ Testseiten:** Auf zwei Kernen blieben in früheren Läufen einzelne Seiten über eine Minute stehen. Eine Überwachung hat im letzten Lauf zwei Aussetzer erfasst (6 und 25 s): Das JavaScript der App und das Netz antworteten dabei normal, nur das Zeichnen fehlte, und es kam von selbst wieder. Auf Windows teilen sich alle Seiten eines Testbrowsers einen Zeichenprozess, der auf zwei Kernen überlastet ist. Dass auch die langen Aussetzer daher kamen, ist wahrscheinlich, aber nicht belegt. In den beiden vollen Linux-Läufen unter GitHub-Bedingungen gab es keinen.
- **Veröffentlicht am 2026-12-13 (Lauf 49124302644):** Workflow grün (Typecheck, Vitest 636/636, Playwright 91/91 in 22 Minuten, Worker, Pages). Die Live-Adresse liefert `67b522f` mit Kapitel 2, der Worker antwortet und weist fremde Herkunft ab. Das Haus des Paars ist laut lesender Abfrage vor und nach dem Hochladen in allen Zahlen gleich.
- **Wer unter WSL testet:** Die Umgebung liegt auf dem PC des Nutzers in Ubuntu 24.04 unter `/root/paartrip-ci` (dort `linux-sync.sh` und `linux-run.sh`). Wichtig: `--workers=2` angeben (Playwright zählt sonst alle Kerne des PCs) und den Tonserver von WSL ausblenden (`/mnt/wslg`, `PULSE_SERVER`). Der Testbrowser kann sonst beim Start des Tons daran hängenbleiben; auf GitHub gibt es keinen.

## Phase 11 – Inhalte Kapitel 2: abgeschlossen am 2026-12-12

**Akzeptanzpunkte:** P11-01 bis P11-13 in `tests.json`. Der Entwurf wurde vor dem Eintragen geprüft: ein Workflow mit vier Blickwinkeln (Plan und Regeln, technische Folgen des Umzugs, Prüfbarkeit, Machbarkeit der Zahlen), jeder Befund von einem Skeptiker gegengeprüft. 28 Befunde wurden bestätigt und eingearbeitet. Die wichtigsten:
- Der Bus hatte damals 26 Plätze für 20 Bauzüge, also höchstens 6 Dekostücke (später auf 27 erweitert, siehe unten).
- Der Katalog muss den ungünstigsten Fall abdecken: Kühlbox und Wasserkanister passten damals auf zwei Platzarten. Seit dem leeren Bus passt jedes Stück auf genau eine.
- Kapitel 1 endet künftig mit „A new task arrives tomorrow“. Was P7-02 für das letzte Kapitel verlangt, gilt danach am Ende von Kapitel 2, und P10-03 wird abgelöst.
- Die Testkapitel folgen auf die echten Kapitel. Die e2e-Helfer müssen sie über Präfix oder Titel finden, nicht über die Nummer.
- `shared/share.test.ts` misst einen festen Plan (`shared/state-size.ts`). Ein Test muss zeigen, dass die echten Zahlen darunter bleiben.
- Für Kapitel 2 braucht es einen eigenen Worker-Durchlauf und eine eigene Simulation vieler Häuser.

**Vom Nutzer entschieden (2026-12-10/11):**
- **Keine Rätsel in Kapitel 2.** Mischung: 36 Fragen, 12 Aufgaben im echten Leben, 12 Notiz oder Foto. Fragen kommen höchstens zwei Tage hintereinander, dann in verschiedenen Antwortarten.
- Eckdaten bleiben: 60 Aufgaben, 12 Halte zu je 5, Bauzug jede 3. Aufgabe.
- **Geschenke:** 7 Dekostücke und 5 feste Gutscheine. Ursprünglich waren je 6 geplant; der Nutzer wollte nur 5 Gutscheine, deshalb kommt ein siebtes Dekostück dazu.
  - Dekostücke (vom Nutzer gewählt) am Ende von:
    - Hamburg: Leuchtturm-Lampe
    - Toskana: Olivenbäumchen im Terrakottatopf
    - Barcelona: bunter Fächer an der Wand
    - Lissabon: bemalte Azulejo-Fliese an der Wand
    - Kyoto: Bonsai
    - Chiang Mai: bemalter Papierschirm
    - Hạ Long: Holz-Dschunke
  - Feste Gutscheine: **klassische Gutscheine von Alex an sie** (a → b), wie in Kapitel 1. Verteilung (vom Nutzer freigegeben):
    - Alpen: Fußmassage
    - Provence: Frühstück ans Bett
    - Seoul: Filmabend, sie wählt den Film
    - Angkor: eine Woche ohne eine ungeliebte Hausarbeit
    - Đà Nẵng: Wochenende weg (Finale)
  - Was vorher nicht passte:
    - Erlebnisse wie Fondue-Abend, Picknick, Karaoke oder Fotobuch („das ist es noch nicht“).
    - Briefe und Andenken zum Sammeln (angeboten, nicht gewählt).
    - Snacks aus dem Land: erst gewählt, nach der Recherche verworfen („bin doch kein Fan von der Idee mehr“).
- **Gutscheine gewählt (2026-12-11):** Frühstück ans Bett, Fußmassage, Filmabend (sie wählt den Film), eine Woche ohne eine ungeliebte Hausarbeit, Wochenende weg (als Finale in Đà Nẵng).
  - Nicht gewählt: Ausschlafen, Wellness-Abend, Überraschungs-Date, Abend ohne Handys, Ausflug ihrer Wahl, Gericht aus ihrer Kindheit, ein Wunsch frei.
  - Auch eine zweite Runde mit acht neuen Ideen passte nicht: Du-hattest-recht-Joker, Thermostat-Hoheit, K-Pop-Refrain, Bergwacht auf Abruf, Warteschleife, Reparaturliste, Wärmflasche, Zuhören ohne Ratschläge. Gesammelt hatte sie ein Workflow aus vier Blickwinkeln mit einer Jury. Danach entschied der Nutzer: „vielleicht doch nur 5 Gutscheine“.
- **Bus mit 27 Plätzen:** Jeder Halt braucht ein Geschenk (checkComplete), deshalb gibt es ein siebtes Dekostück, die Azulejo-Fliese aus Lissabon. Für sie bekommt der Bus einen Platz mehr (vom Nutzer gewählt), denn 20 Bauzüge + 7 Dekostücke = 27. Wie bisher geht die Rechnung ohne Reserve auf.

- **Leerer Bus, Möbel freispielen (Nutzer, 2026-12-11):**
  - Anlass: Im Bild der Plätze sah der Nutzer Plätze auf Sitzen, Betten und unten im Gang („ich bin etwas beunruhigt …“). Dann fragte er: „warum sind zum Beispiel schon Stühle da? … Küche … Gardinen. Warum sind das nicht Möbel, die ich freispiele?“
  - Der Bus aus Phase 10 war fertig eingerichtet. Bei der Probe war dem Nutzer „zu wenig Interior“ gewesen, deshalb hatte ich die Einbauten mitgezeichnet.
  - Neu: Der Bus beginnt als leere Hülle mit Fahrerhaus, Wänden, Fenstern, Boden, Nasszelle und eingebauten Ablagen.
  - Freigespielt werden Sitzecke, Küche, Bett hinten, Bettzeug im Alkoven, Gardinen und Lampen, dazu Deko an Wänden, auf den Ablagen, auf dem Dach und draußen.
  - **Nie** stehen Stücke auf Sitzen oder Betten oder unten im Gang. Stücke, die auf Möbel gehören, gibt es nicht: Ein Platz kann nicht erst entstehen, wenn ein Möbel steht.
- **Platzplan des leeren Busses (27 Plätze = 20 Bauzüge + 7 Dekostücke, so umgesetzt):**
  - Innen 17:
    - je 1 Sitzecke (`seating`), Küche (`kitchen`), Bett (`bed`) und Bettzeug im Alkoven (`bunk`),
    - 3 Gardinen (`curtain`, alle Fenster gleich groß),
    - 3 Deckenlampen (`ceiling`, hängen von der Oberkante ihres Felds),
    - 3 Wandplätze (`wall`),
    - 4 Ablagen (`surface`, eingebaute Borde).
  - Draußen 10: 3 Dach (`roof`), 2 unter der Markise (`awning`), 5 neben dem Bus (`ground`).
  - `floor` entfällt: Rucksäcke, Kühlbox und Kanister stehen draußen.
  - Dekostücke: Leuchtturm-Lampe, Bonsai und Dschunke auf Ablagen; Fächer und Azulejo an der Wand; Olivenbaum und Schirm draußen.
  - Der Katalog braucht je Art mehr Stücke als Plätze. Für die großen Möbel heißt das je zwei Entwürfe zur Wahl.
- **Texte (2026-12-11):** 60 Aufgaben, 12 Szenen und 5 Gutscheine, zuerst in `drafts/chapter-2/`, heute in `content/chapter-2/` (tasks/, story/, coupons.json, chapter.json).
  - Geschrieben hat sie ein Workflow: vier Autoren, zwei Kritiker (Spaß und Ton; Regeln und Stimmigkeit), danach überarbeitet. 46 Befunde, davon 12 „muss“.
  - Eine doppelte id (`knowme-village-shop`) habe ich selbst behoben, Tag 20 fragt jetzt etwas anderes.
  - Eine Prüfung gegen Schema und Plan (Mischung, Reihenfolge, Rollen, Sonderbuchstaben) ist ohne Befund.
  - Titel „On the Road“ / „Lên đường“; im ersten Bauzug wählt b.
- **Leerer Bus (Probe, 2026-12-11):**
  - `rooms/bus-inside.*` ist jetzt eine leere Hülle. Der Kleiderschrank ist zugunsten von Luft entfallen. Die drei Fenster sind gleich groß (Rahmen 80×44), dazu kommen vier eingebaute Borde.
  - Die alten Einbauten sind jetzt Stücke: `dinette-teal`, `kitchen-sage`, `bed-cream`, `bunk-bedding`, `curtains-gingham`, `ceiling-lamp-brass`.
  - `floor` gibt es nicht mehr: Rucksäcke, Kühlbox und Kanister passen auf `ground`.
  - `shared/trip-content.test.ts` prüft jetzt die Zahl der Plätze je Art (vorher nur die Arten).
  - Zwei Workflow-Runden mit Gutachtern haben behoben:
    - die Sitzecke saß nicht mittig unter ihrem Fenster,
    - eine Naht im Vordergrund lag auf Gardinen und Möbeln,
    - die Deckenlampen wirkten zu dunkel, weil das Decken-Halbdunkel in den Raum statt in den Vordergrund gehörte,
    - die Borde waren nicht einheitlich,
    - ein Wandplatz lag hinter der Banklehne.
  - **Vom Nutzer freigegeben am 2026-12-11** („Approved“): leerer Bus, eingerichteter Bus (Probe) und die 7 Dekostücke.
  - Danach: Der Moka-Kocher steht draußen (`ground`), denn auf einem Wandbord neben der Dusche wäre er unglaubwürdig. 10 Stücke haben einen vietnamesischen Zweitnamen bekommen (mit der Dschunke 11).
- **Katalog (2026-12-11):**
  - 16 weitere Stücke, gezeichnet im Gauntlet mit drei Runden Zeichner/blinder Gutachter: je ein zweiter Entwurf für Sitzecke, Küche, Bett und Bettzeug, drei Gardinen, drei Deckenlampen, Fotoschnur, Sofortbildkamera, Muschelglas, Kajak sowie Surfbrett und Blechlaternen.
  - Zwei Stücke ersetzt: Das Surfbrett blieb nach zwei Runden unerkennbar und wurde zu alten Koffern. Die Blechlaternen wurden zu Makramee-Blumenampeln (zu nah an Laternen und Lichterkette aus Kapitel 1, klein nur dunkle Punkte).
  - **Neue Regel:** Ein Stück erscheint auch als 68-px-Kärtchen im Bauzug-Angebot, mit sichtbarem Überhang (`PieceArt`). Deshalb bleibt die sichtbare Zeichnung innerhalb -20…120 der viewBox, wie bei den Lampen von Kapitel 1.
  - Was die Regel geändert hat:
    - Die Lichtkegel der Deckenlampen reichten bis 700 Einheiten und sind jetzt ein weicher Lichthof.
    - Der Alkoven-Platz ist größer (`bunk-1`: x 124, y 59, size 64), das Bettzeug ist passend umgerechnet.
    - Der schwebende Hängeschrank der Küche ist weg.
  - Danach 45 Stücke für 27 Plätze: je Platzart mehr Angebotsstücke als Plätze, 12 mit vietnamesischem Zweitnamen.
  - **Katalog vom Nutzer freigegeben am 2026-12-11** („Freigegeben“), zusammen mit dem Bild des Busses mit den zweiten Entwürfen.
- **Dekostücke (Probe, 2026-12-11):** 7 Stücke (`pieces/deco-*`), gezeichnet in drei Runden Zeichner/blinder Gutachter. Alle wurden erkannt. Die Endnoten (Erkennbarkeit/Stil/Qualität) liegen zwischen 6 und 9, nicht alle erreichen 8.

**Umzug und Belege (2026-12-11/12)**, gebaut von drei `builder`-Agenten in einem Workflow:

- **Umzug:**
  - Kapitel 2 liegt in `content/chapter-2` (per `git mv`), `draft.json` ist entfallen.
  - Die Begriffe stehen in `content/vi-terms.json` (33 Begriffe).
  - `drafts/` gibt es nicht mehr, und `build-content.ts` liest es nicht mehr.
- **Testkapitel:** Sie hängen jetzt hinter den echten Kapiteln (t2- = Kapitel 3, t3- = 4, t4- = 5). Die Test-Reise übernimmt Bus, Karten und Halte der echten Reise, ohne deren Dekostücke. Tests finden die Testkapitel über das Präfix (`e2e/test-chapters.ts`, `chapterWith`). Die Hilfsroute `finish-chapter` nimmt `?now=`.
- **Neue Belege:**
  - `shared/chapter-2.test.ts`, 26 Tests: Eckdaten, Geschenke und Platzrechnung (P11-02); Mischung, Reihenfolge und Rollen (P11-03); Katalog (P11-05); Fundstellen und Sonderbuchstaben (P11-07); Zahlen höchstens wie PLANS (P11-09).
  - `worker/test/chapter-2.test.ts`: Kapitel 1 zu Ende, am Folgetag Kapitel 2 mit allen 60 Aufgaben, Bauzügen und Dekostücken über den lokalen Worker.
  - `shared/chapter-2-build.test.ts`, 20 Tests: 40 Häuser je Wahlstrategie, auch mit Strategien, die einzelnen Dekostücken den Platz eng machen, und mit geheimen Gutscheinen. Jeder Bauzug bringt ein Stück, jedes Dekostück findet seinen Platz. Mit einem Platz weniger schlagen 10 der 20 Tests fehl.
  - e2e:
    - `chapter-end.spec.ts`: bis zur 30. Aufgabe nichts aus Kapitel 2; am Tag der 30. Aufgabe „A new task arrives tomorrow“, am Folgetag Hamburg; P7-02 jetzt am Ende von Kapitel 2.
    - `screens.spec.ts`: alle 60 Aufgaben von Kapitel 2 auf Today.
    - `trip-real.spec.ts`: Bus im Endstand und ganz belegt, bei 440×956, 375 px und im Querformat.
- **Bewusst geänderte Tests** (Erwartungen gleichwertig oder strenger, keine ohne Ersatz entfallen):
  - `scripts/production-content.test.ts`: Der Wächter „nichts aus drafts/“ ist ersetzt durch „Kapitel 2 mit Route im App-Bündel, der Worker bekommt nichts davon“ und „kein Bau- und Testschritt liest drafts/“. Damit ist P10-03 abgelöst.
  - `scripts/content-pipeline.test.ts`: Testkapitel hinter den echten Kapiteln.
  - `shared/chapter-1.test.ts`: Fundstellen von Kapitel 1. Die von Kapitel 2 prüft `chapter-2.test.ts`, und zwar strenger.
  - `shared/chapters.test.ts`: „ohne Folgekapitel“ gilt jetzt am Ende von Kapitel 2; das Ende von Kapitel 1 führt am Folgetag in Kapitel 2.
  - `shared/trip-content.test.ts`: Bus aus `content/`; die Plätze werden je Art gezählt.
  - `src/lib/trip.test.ts`, `worker/test/chapters.test.ts`, `worker/test/share.test.ts`: Testkapitel über das Präfix.
  - e2e:
    - `chapters`, `question-formats`, `share`, `trip`, `journal`: Testkapitel über das Präfix.
    - `chapter-end`: siehe oben.
- **Fehler, den die neue Sichtprüfung fand:**
  - Im Querformat lag bei Rollstand 0 ein antippbares Bus-Stück unter der rechten Safe Area.
  - `House.svelte` hat jetzt unsichtbare Wächter in der Safe Area links und rechts des Wischbereichs. Sie fangen dort den Tipp ab und sind im Hochformat 0 breit.
  - Die Prüfung selbst blieb unverändert. Ein Bauer wollte sie lockern, der Berechtigungsfilter hat das verhindert.
- **Größe (P11-09):**
  - `generated/content.json` hat 1,81 MB (gzip 401 KB), vorher 272 KB.
  - Der Plan sah rund 1,4 MB vor. Mehr sind es wegen der Möbel des leeren Busses und der 45 Stücke.
  - `content-rules.json`: 37 KB.
  - App-Bündel `index-*.js`: 1,98 MB (gzip 498 KB), vorher 0,55 MB. Das liegt unter der Precache-Grenze von 4 MB; der Precache hat 23 Einträge mit 8,9 MB, vorher 7,5 MB.
  - Worker-Bündel: 163 KiB (gzip 42 KiB).
- **Startzeit in WebKit (P11-09, nur gemessen):** 8 Läufe je Fassung mit frischem Kontext, vom Aufruf bis zum ersten bedienbaren Knopf, Produktions-Build über `vite preview` auf dem PC.
  - Vorher: Median 247 ms (DOMContentLoaded 63 ms).
  - Nachher: Median 244 ms (DOMContentLoaded 91 ms).
  - Bewertet wird die Startzeit auf dem iPhone vor dem Hochladen (Phase 12).
- **Kapitel 1 unverändert (P11-11):**
  - `content/chapter-1` ist unverändert.
  - Verglichen wurden die 200 Screenshots von Kapitel 1 (Projekt `webkit-iphone`) mit dem Stand nach Phase 10, Pixel für Pixel. Es weichen genau dieselben 28 Bilder ab wie beim Zufallsvergleich in Phase 10: Angebot im Bauzug, Kopplungscode, Phase von Rauch und Funkeln. Die Abweichungen sind gleich groß wie dort.
- **Review durch `pruefer` (2026-12-12):** fünf Blickwinkel (Inhalte Halt 1–6, Inhalte Halt 7–12, Texte im Querschnitt, geänderte bestehende Tests, Akzeptanz und Code), danach eine Gegenprobe jedes Befunds. 34 Befunde, kein Blocker: 29 bestätigt (davon vier doppelt gemeldet), vier Geschmackssache, einer widerlegt („Đèn mây“ ist ein üblicher Name). Alle bestätigten sind behoben, die Geschmackssachen ebenfalls, wo sie den Text besser machen.
  - Texte:
    - Vier Postkarten geändert: In Hamburg war schon „der Kessel an“, obwohl der Bus leer beginnt. In Lissabon hieß es „Tomorrow“, obwohl dort noch vier Aufgaben folgen. Alpen und Barcelona erzählten dasselbe wie ihre Szene.
    - Die letzte Szene beschrieb eine frische Ankunft, obwohl der Bus da schon fünf Tage steht.
    - Zwei Aufgaben neu gedreht: `knowme-temple-week` fragte dasselbe wie `knowme-miss-from-home`. `photo-colour-hunt` war dieselbe Idee wie `photo-something-golden` und heißt jetzt `photo-hidden-face`.
    - „Who of us“ heißt jetzt überall „Which of us“, auch in der Überschrift auf Today (Kapitel 1 nutzt diese Frageart nicht).
    - „Petrol“ heißt bei zwei Stücken jetzt „petrol-blue“, sonst klänge es nach Benzin.
    - Das Bettzeug heißt „Bộ chăn ga gối“ statt „Chăn gối“: Das ist im Vietnamesischen auch eine Umschreibung fürs Intimleben.
  - Wischen: Die Wächter im Querformat liegen jetzt im Wischbereich selbst. Vorher ließ sich der Bus aus der Safe Area heraus nicht wischen.
  - Tests geschärft: Sechs absichtlich eingebaute Fehler (Platz auf der Sitzbank, Platz im Gang, Szene nennt ein Geschenk, Vertipper in einer Fundstelle, Bau liest `drafts/`, Test liest `drafts/`) machen jetzt je einen Test rot. Neu ist der Test für den leeren Bus (P11-13). Im Querformat prüft `trip-real.spec.ts` jetzt jeden Raum des Busses, vorher nur den Innenraum. „Kein Hinweis auf Kapitel 2“ gilt am Ende von Kapitel 1 wieder auf Today, Home und Gifts.
- **Zwei Zeichenfehler aus Phase 10, beim Ansehen der Bilder gefunden (2026-12-12):** Der Lichtschein des Scheinwerfers sowie Licht und Halbdunkel am Boden endeten an der Raumgrenze als eckige Kante, und die weichen Ränder des Wischbereichs begannen oben mit einer waagerechten Kante. Alles läuft jetzt weich aus. Nachgemessen an allen zwölf Halten (Helligkeitssprung an der Raumgrenze, mit und ohne Bus): Übrig ist nur die Spitze des Schattens unter dem Bus.
- **Abschluss (2026-12-12), alles am endgültigen Stand:** Typecheck 0 Fehler, Vitest 634/634, Produktions-Build ohne Fehler (App-Bündel 1,99 MB, Precache 8,9 MB). Playwright im vollen Lauf 87/88: Der eine rote Test suchte den Knopf „Back“ und traf auch das Stück „Backpacks“ – nur wenn die Rucksäcke zufällig im Bus stehen, deshalb war der Lauf davor 88/88. Die drei Stellen verlangen jetzt den genauen Namen; danach die Specs chapters und journal 5/5 und der betroffene Test achtmal hintereinander grün. Ein Browser-Durchlauf mit 16 Browsern gleichzeitig riss an einem Test die Zeitgrenze, weil nebenher ein Spiel über acht Kerne belegte; mit `npm run test:e2e -- --workers=6` ist er grün.
- **Vom Nutzer freigegeben am 2026-12-12** („Ja, passt so“): die fünf Gutscheintexte samt Verteilung auf die Halte, der Bus im Endstand (App-Bild), der Titel „On the Road“ / „Lên đường“ und dass b im ersten Bauzug wählt. Das Hochladen ist damit nicht freigegeben.
- **Panne beim Aufräumen (2026-12-12):**
  - Der Startzeit-Vergleich lief in einem temporären Worktree mit Junction auf `node_modules`. Das Entfernen der Junction scheiterte an der Shell-Syntax, danach löschte `git worktree remove` über die Junction das echte `node_modules`.
  - Wiederhergestellt mit `npm ci` aus `package-lock.json`. Vorher mussten zwei eigene `vite preview`-Prozesse beendet werden, die eine Datei sperrten.
  - Danach: Typecheck 0 Fehler, Vitest 633/633. Am Repo ging nichts verloren.
  - Fehlen dürfen nur optionale Plattform-Pakete. Die Install-Skripte von esbuild und workerd hat npm nicht ausgeführt (allow-scripts); Tests und Worker laufen trotzdem.

## Phase 10 – Reise-Oberfläche: abgeschlossen am 2026-12-10

**Mit dem Nutzer abgestimmt:**
- Karte: zwei gemalte Karten (Europa oben, Ostasien unten), dazwischen ein Meeresband mit dem Schiff.
- Bus: Querschnitt wie das Haus (innen Bett, Küche, Sitzecke; Dach; Platz unter der Markise). Dahinter die Landschaft des aktuellen Halts, sie wechselt mit jedem Halt.
- Alles auf Home: Karte, darunter der Bus. Das Tagebuch öffnet sich über einen Knopf und über erreichte Halte. Die untere Leiste bleibt.
- Postkarte „Greetings from …“ bei der Ankunft an einem Halt. Szene und Geschenk bleiben am Ende des Halts.
- Tagebuch je Halt: Postkarte, Fotos und Notizen, aufgedeckte Fragen kurz mit Herz, die Szene. Keine Aufgaben im echten Leben, keine Geschenke.
- Bauzug im Bus nur bei jeder 3. Aufgabe (20 Stücke, rund 26 Plätze).
- Karte als Überraschung: alle Halte als Punkte, Namen nur bei erreichten und beim nächsten.

**Entwurf:** Drei unabhängige Entwürfe (schlank, Erlebnis, Risiko), zwei Gutachter. Beide wählten „schlank“, ergänzt um Teile der anderen. Festgelegt:
- **Halte:** Hamburg ist Halt 1, Đà Nẵng Halt 12. Halt i umfasst die Aufgaben nach Meilenstein i−1 bis Meilenstein i. Angekommen ist man, sobald die erste Aufgabe des Halts erscheint.
- **Keine Änderung an Stand, Sicht oder Aktionen.** Route, Ankunft, Tagebuch und Postkarten werden aus Sicht und Inhalten abgeleitet (`src/lib/trip.ts`). Einzige Regeländerung: `build.every` im Kapitel (ohne Angabe 1).
- **Inhalte einer Reise:** `route.json` (Karten und Halte in Reihenfolge), `maps/<id>.json/.svg` (Europa, Meer mit `ferry` und `<id>.ferry.svg`, Asien), `stops/<id>.json/.svg` (Halt mit Kartenpunkt, Postkartentext und 3:2-Ausschnitt; die SVG ist die Landschaft hinter dem Bus, viewBox `0 0 W+800 H` mit W = Busbreite, der Bus steht bei x 400 bis 400 + W, H = Summe der Bus-Raumhöhen – in Kapitel 2 also `0 0 1600 440`), Bus-Räume wie im Haus. Die Postkarte ist ein Ausschnitt der Landschaft, Rahmen und Briefmarke zeichnet die App.
- **Bis Kapitel 2 fertig ist**, liegen diese Zeichnungen in `drafts/chapter-2/` und die Begriffe in `drafts/vi-terms.json`. Gelesen wird das nur mit `--with-test-chapter`. Phase 11 verschiebt den Ordner per `git mv` nach `content/chapter-2/`.
- **Testkapitel:** `t2-` bleibt unverändert. Neu sind `t3-` „Test Trip“ (Reise, 24 Aufgaben, Meilensteine 2, 4, …, 24, Bauzug jede 3.) und `t4-` (kleines Haus danach, nur für die abgeschlossene Reise).
- **Gerät:** Merker `Settings.postcardsSeen` mit Schlüssel `<Haus>:<Kapitel>:<Halt>`. Angekündigt wird nur die Postkarte des aktuellen Halts.
- **Oberfläche:** `TripMap`, `JournalScreen` (über `ui.journal`), `Postcard`; `House` mit Landschaft statt Dach und Galerie; abgeschlossene Reise nur lesbar. Texte sagen im Bus „bus“ statt „house“.
- **Stil:** Erst eine Probe (Karte, Bus, Landschaft Hamburg, Tagebuchseite) zur Freigabe durch den Nutzer, dann die übrigen elf Landschaften. `parseSvg` lehnt `<filter>` und `<text>` ab. Auf Home an jedem Halt und auf jeder Tagebuchseite prüfen `trip.spec` und `journal.spec`, dass keine id doppelt im DOM steht (die allgemeine Sichtprüfung `checkScreen` prüft keine ids).

**Nach der ersten Probe (2026-12-07/08, Nutzer):** Die Probe zeigte Home mit Karte, den Bus vor Hamburg, die Tagebuchseite Hamburg und die Karte der abgeschlossenen Reise; Änderungswünsche gab es nur zum Bus.
- Der erste Bus („zu kurz, Cockpit und Details kaum erkennbar“) wurde zum langen **Wohnmobil mit Alkoven** (Fahrerhaus von außen, Kabine aufgeschnitten). Das gefiel („der Van ist gut“), war aber noch „zu kurz, zu wenig Interior“.
- Deshalb: **doppelt so lang (Bus 800 breit) und seitlich zu wischen**; die Seite rollt weiter nur nach unten. Innen mehr Raum (Alkovenbett, Sitzgruppe, Küche, Bad, Schrank, Heckbett), der Lagerplatz unter der Markise darf kleiner sein.
- **Nicht überladen** („das Haus ist schon relativ vollgerümpelt“): mehr Luft zwischen den Möbeln, sinnvoll und nicht streng symmetrisch verteilt. Es bleibt bei einem Stück je 3. Aufgabe (rund 26 Plätze).
- **Für Phase 11 bindend:** Kein Stück aus dem Haus kommt im Bus wieder vor. Dieselbe Art ist erlaubt (ein Sofa), aber nur als neues, anders gestaltetes Stück.
- Schema: Bus-Räume sind gleich breit (mindestens 400), die Landschaft ist 800 breiter als der Bus (`TRIP.busLeft` links und rechts).

**Zweite Probe (2026-12-09):** Der Nutzer hat das lange Alkoven-Wohnmobil vor Hamburg freigegeben („ist ok so“). Vorher behoben:
- `trip.spec.ts` „Home am Start der Reise“ lief unter Volllast in die Zeitgrenze (allein 13 s, im vollen Lauf bis über 60 s; keine wackelnde Schaltfläche, sondern 30 Einzelabfragen). Die unbekannten Halte werden jetzt in einer Abfrage gleich streng geprüft (Gegenprobe mit eingebautem Fehler schlägt an), Zeitgrenze 120 s wie die Sichtprüfung der Reise.
- Querformat: Die weichen Ränder des Wischbereichs begannen erst hinter der Safe Area – dort stand eine harte Kante. Sie beginnen jetzt am Bildschirmrand (neuer Test, mit dem alten Stand rot).
- Zwischen dem Abendhimmel von Home (`--dusk`) und dem Himmel der Landschaft lag eine waagerechte Kante; ein weicher Übergang oben in `.scenery` verbindet beide für jede Landschaft.
- Danach: die übrigen elf Landschaften im Gauntlet (Zeichner und blinder Gutachter je Halt gegen Hamburg als Messlatte, bis 8/10).

**Die übrigen elf Landschaften (2026-12-10):**
- Vier Runden Zeichner/Gutachter je Halt: Alle Orte waren erkennbar, aber keiner kam über 7/10. Grund laut Gesamtblick: Die Reihe passte nicht zusammen. Toskana, Provence, Barcelona und Lissabon waren als helle Goldene Stunde fast doppelt so hell wie Hamburg, Lissabon überladen, der Drache von Đà Nẵng maßstabslos, bei Angkor und Hạ Long riss der obere Rand aus dem Petrol.
- Deshalb gemessen statt geschätzt: Helligkeit gesamt, hinter dem Bus und am Boden, Horizontglut und Farbe der obersten Zeilen mit Zielbändern aus Hamburg (Hilfsskript im Scratchpad, nicht im Repo). Eine Runde Angleichen (blaue Stunde, dunkler Boden, Petrol oben) brachte alle elf auf mindestens 7,5/10 und „bereit“, ein Feinschliff nach erneutem Gesamtblick die letzten Ausreißer (Chiang Mai zu dunkel, Alpen-Vordergrund, Sonnenscheibe in Angkor, Wiederholung der Zitrusbäumchen).
- Wo der Feinschliff etwas verschlechterte, gilt die Runde davor: Lissabon (die gelbe Tram war blass geworden), Đà Nẵng (der Drache glühte nicht mehr golden).
- **Vom Nutzer freigegeben am 2026-12-10** („ja freigegeben!“), zusammen mit dem Bus vom Vortag.
- Größe: Die zwölf Landschaften wiegen zusammen 861 KB (gzip 221 KB), Bus, Karten und Stil-Stücke weitere 291 KB. **Für Phase 11 merken:** `generated/content.json` wächst damit von 272 KB auf rund 1,4 MB; vor dem Hochladen Ladezeit und Speicher auf dem iPhone prüfen.

**Review (2026-12-10):**
- **Kapitel 1 unverändert, gemessen:** Vor und nach Phase 10 entstanden je 200 Screenshots von Kapitel 1 (alle Tests im Projekt `webkit-iphone`), Pixel für Pixel verglichen. 173 sind gleich. Die übrigen 27 unterscheiden sich nur durch Zufall je Lauf (Kopplungscode, Angebot im Bauzug, Phase von Rauch und Funkeln, Versionszeile); zwei Läufe desselben Codes unterscheiden sich an denselben Bildern gleich stark.
- **Workflow:** Sieben Blickwinkel und eine Vollständigkeitsprüfung, jeder Befund von zwei Skeptikern gegengeprüft. 26 Befunde, 15 bestätigt, keiner betrifft Kapitel 1. Behoben:
  - Bus: Nach dem Platzieren auf einem Platz rechts der Busmitte blieb der linke Teil des Busses abgeschnitten. `.world` war ein Scroll-Container, den `scrollIntoView` mitrollte; jetzt `overflow: clip`.
  - Karte: Ein am Rand eingerücktes Schild „Next: …“ rutschte unter den eigenen Punkt. Die Schilder gleiten jetzt ein Stück entlang ihrer Seite, und jedes wird gegen alle anderen geprüft. Das behebt auch eine Überdeckung in der Provence bei 375 px, die erst die neue Prüfung aller Halte fand.
  - Tippflächen der Halte sind rund; ein noch nicht erreichter Halt schluckt keine Taps mehr. Abstand und Randabstand der Halte sind aus der schmalsten Kartenbreite abgeleitet (53 bzw. 27 Einheiten), alle Karten sind 400 breit. Die Halte in `drafts/` erfüllen das.
  - `route.json` durfte eine Karte doppelt nennen (Home wäre abgestürzt); das wird jetzt abgelehnt.
  - `parseSvg` ist strenger: Handler ohne Leerzeichen davor, `<img>`, `<a>`, Verweise nach außen auch ohne Schema, `<style>`, `filter` als Attribut oder CSS.
  - Texte: „next gift after task N“ im Bus; der Vorlesetext eines Stücks im Bus heißt „Stück, Raum“ statt „in the inside the camper“.
  - Fehlende Belege ergänzt: alle 12 Halte (Home bei 440 und 375 px, alle Tagebuchseiten), Postkarten-Merker, Tagebuch der abgeschlossenen Reise, Umstellen im Bus, Kapitel 1 ohne Reise, Einlesen von Route und Entwurf, Plätze in allen drei Bus-Räumen. Jede neue Oberflächenprüfung schlug mit dem alten Fehler an.
  - `tests.json`: Die Spalte „check“ nennt jetzt die Dateien, in denen die Belege stehen.
- **Bestehende Tests:** Zwei wurden für das neue Testkapitel erweitert, nicht abgeschwächt. `shared/chapters.test.ts` erwartet die Kapitel 1–4 samt Art, `scripts/production-content.test.ts` prüft alle Präfixe und Titel der Testkapitel. `e2e/chapter-end.spec.ts` prüft zusätzlich, dass Home in Kapitel 1 nichts von einer Reise zeigt.
- **pruefer** (unabhängig, danach): nichts, was die Abnahme blockiert. Behoben:
  - Zwei Postkartentexte passten nicht zur Route. Chiang Mai kündigte eine Insel an, als Nächstes kommt aber Angkor. Hạ Long erzählte von Hội An, das neben Đà Nẵng liegt; der Begriff ist aus `drafts/vi-terms.json` entfernt.
  - Der Wortlaut von P10-01 nennt jetzt die strengeren Grenzen (53 statt 48, Rand 27, Karten 400 breit).
- **Bewusst offen:** Die Vorschau eines Stücks in der Leiste setzt dessen Zeichnung ein zweites Mal ein, ihre ids stehen dann doppelt im DOM. Das ist schon in Kapitel 1 so und unsichtbar, weil beide Kopien gleich sind.
- Ein Tagebuch-Test lief unter Volllast einmal rot: Er holte den Stand auf dem anderen Gerät, bevor die Antwort beim Server war. Der Helfer `answerEither` wartet jetzt auf die Bestätigung („waiting“ bzw. die Aufdeckung dieser Frage); danach zweimal hintereinander grün.

**Belegt (2026-12-10, nach allen Korrekturen):**
- Typecheck: 0 Fehler.
- Vitest: 585/585 in 40 Dateien.
- Playwright: 82/82 im vollen Lauf (8,4 min).
- `generated/content.json` unverändert 272 KB, nur Kapitel 1; der Screenshot-Vergleich von Kapitel 1 nach den Korrekturen zeigt wieder nur Zufall je Lauf.

**Freigabe:** Karte und Tagebuchseite (Home mit Karte, Karte in der Provence, Tagebuchseite Hamburg, Tagebuch im Querformat) vom Nutzer freigegeben am 2026-12-10 („Yes, approved“).

**Akzeptanz:** P10-01 bis P10-13 in `tests.json`, alle erfüllt.

**Hochgeladen** mit Zustimmung des Nutzers am 2026-12-10, live seit Commit `159ae93`:
- Der Workflow war grün (Build samt aller Tests, Worker, Pages).
- Das Bündel der Live-Adresse trägt den Commit und enthält nichts aus der Reise: keine Postkartentexte, kein Testkapitel, keine Route, keine Landschaften.
- `/sync` und `/photos/<id>` antworten ohne Token mit 401; `sw.js` steht unverändert.
- Für Kapitel 1 ändert sich nichts Sichtbares.

## Phase 9 – Notizen und Fotos: abgeschlossen am 2026-12-07

**Mit dem Nutzer abgestimmt** (jeweils die Empfehlung):
- Wer beiträgt, legt die Aufgabe fest: einer oder beide.
- Eine Foto-Aufgabe ist ein Foto plus optionaler Satz. Eine Notiz ist reiner Text.
- Abgeschickt ist endgültig.
- Fotos mit längster Seite 1600 px, rund 300 KB.

**Entwurf:** Drei unabhängige Entwürfe, zwei Gutachter. Beide wählten „schlank“:
- Das Foto reist als Teil derselben Aktion durch die bestehende Warteschlange und wird im selben Schreibvorgang wie der Stand gespeichert. Es gibt keine zweite Warteschlange und keine verwaisten Fotos.
- Übernommen aus den anderen Entwürfen:
  - Ein Foto reist allein und mit 90 s Zeitgrenze. Scheitert es, kommt die Sicht trotzdem.
  - Der Entwurf bleibt bis zur Bestätigung stehen.
  - Fotos liegen in einer eigenen IndexedDB je Haus; die bestehende Datenbank wird nicht umgebaut.
  - Beitragende werden beim Erscheinen festgehalten.
  - Größentest für den Stand.

**D1-Grenze geklärt:**
- Die Dokumentation ließ offen, ob gebundene Werte zur 100-KB-Grenze einer Anweisung zählen. Lokal nachgeprüft: Ein gebundener Wert von 500 KB geht, ein SQL-Text von 150 KB nicht („statement too long“). Die Grenze gilt also dem SQL-Text; ein Wert darf bis 2 MB groß sein.
- Der größtmögliche Stand zweier Kapitel (jeder Text in Höchstlänge, auch mit vietnamesischen Zeichen) misst 155 KB. `shared/share.test.ts` hält ihn unter 1 MB.
- Fotos liegen trotzdem in Stücken unter 100 KB, das ist in jedem Fall sicher.

**Gebaut:**
- Kern `shared/share.ts` (Hauptagent).
- Worker: Tabelle `photos`, Route `GET /photos/<id>` (builder).
- Gerät: Verkleinern, Fotospeicher, Nachladen, Abgleich (builder).
- Oberfläche: `ShareTask`, `SharedCard`, `Photo` (Hauptagent).
- Testkapitel mit einer Foto-Aufgabe für beide und einer Notiz für einen.

**Belegt:**
- Typecheck grün.
- Vitest: 507/507 in 36 Dateien.
- Playwright: 69/69, darunter 3 neue Tests zu Foto und Notiz:
  - verkleinert auf 1600 × 1067 unter der Byte-Grenze,
  - Foto und Text überstehen einen Neustart,
  - verborgen bis beide abgeschickt haben,
  - offline nachgereicht und offline sichtbar,
  - nach einer Ablehnung ist die Eingabe samt Foto wieder da,
  - „Start over“ leert den Fotospeicher.
- Worker-Test über die echte Schnittstelle: Stücke unter 100 KB, Zugriff nur mit eigener Sicht, gleiche 404 für verborgen, ausgedacht und fremd, keine Bilder im Stand.

**Review:**
- Sechs Blickwinkel, jeder Befund gegengeprüft. Geheimhaltung, Daten und Verträglichkeit fanden nichts.
- Behoben:
  - „Send“ ließ sich während des Einreihens zweimal tippen.
  - Der Hinweistext folgt jetzt den festgehaltenen Beitragenden.
  - Das Herunterladen eines Fotos hatte nur 15 s Zeit.
  - Eine abgebrochene Antwort wurde still zu „nichts“ und beendete das Nachladen aller Fotos.
  - Dazu fehlende Belege: Ablehnung, Neuanfang, Foto-id über Aufgaben und Kapitel, Schema-Fall, Abruf erledigter Fotos, Verweise in `tests.json`.

**Hochgeladen** mit Zustimmung des Nutzers am 2026-12-07, live seit Commit `ca9d0d2`.
- Der Workflow war grün (Build samt aller Tests, Worker, Pages), die Migration `0003_photos.sql` wurde auf der echten D1 angewendet.
- Das Bündel der Live-Adresse trägt den Commit und enthält nichts aus dem Testkapitel, auch kein Test-Foto.
- `/sync` und `/photos/<id>` antworten ohne Token mit 401.
- Für Kapitel 1 ändert sich nichts Sichtbares.

**Bewusst offen:**
- Ob der echte Worker mit einem 400-KB-Foto unter 10 ms CPU bleibt, lässt sich lokal nicht messen. Der Worker rechnet nicht am Bild, er zerlegt es nur. Nach dem Hochladen beobachten, sobald es echte Fotos gibt (Phase 11).
- Ob Safari die EXIF-Drehung richtig übernimmt, zeigt nur das iPhone.
- Nach einem gescheiterten Foto-Upload zeigt der Streifen „Offline“, obwohl die Sicht frisch ist. Das Foto ist ja tatsächlich noch unterwegs.
- Idee: Dieselbe Sperre gegen Doppeltippen auch für „Lock it in“ bei Fragen. Dort würde ein zweites Tippen nur abgelehnt.

## Phase 8 – Frageformate: abgeschlossen am 2026-12-06

**Mit dem Nutzer abgestimmt** (Auswahl im Gespräch, jeweils die Empfehlung):
- „Wer von uns eher …?“ mit Ich / Du / Beide. Ein Herz gibt es bei richtigem Tipp.
- Skala 1–10: Der Tipp zählt bis 1 daneben.
- Rangliste aus vier Dingen: Ein Herz gibt es, wenn Platz 1 stimmt. Beim Aufdecken steht zusätzlich, wie viele Plätze übereinstimmen.
- „Satz vollenden“ wie die frei getippten Fragen: Wer geantwortet hat, entscheidet, ob der Tipp zählt.

**Gebaut** (Regeln in CLAUDE.md, „Frageformate (seit Phase 8)“):
- Neue Antwortarten der Frage: `who`, `scale`, `rank`, `sentence`. „Dies oder das“ ist eine Auswahl mit genau zwei Antworten, dargestellt als zwei Karten.
- Was passt und wann ein Tipp zählt, steht an einer Stelle: `shared/knowme.ts`.
- Eine Eingabe und eine Aufdeckung für alle Arten. Der Zwischenstand übersteht einen Neustart, auch eine halb sortierte Rangliste.
- Das Testkapitel beginnt mit je einer Frage jeder neuen Art.

**Belegt:**
- Typecheck und Vitest 430/430 (28 mehr als nach Phase 7, davon 19 in `shared/question-formats.test.ts`).
- Ein Worker-Test spielt jede Art über die Schnittstelle: Unpassendes wird abgelehnt, vor dem Aufdecken ist nichts zu sehen, Herzen und `knowme.judge` folgen den Regeln.
- Playwright 66 Tests, darunter 2 neue: Jede Art wird auf zwei Geräten gespielt, jede Eingabe und Aufdeckung geht durch die Sichtprüfung.
  - Im letzten vollen Lauf fiel einmal „Refresh“ in `e2e/sync.spec.ts` wegen Zeitüberschreitung aus. Einzeln lief er dreimal grün. Der Test ist in Phase 8 unverändert; er wackelt unter Last.
- Für Kapitel 1 ändert sich nichts. Es nutzt nur `choice` und `text`, belegt in `shared/compat.test.ts`. Die vorige App-Version liest neue Arten nie.

**Review:**
- Unabhängig aus fünf Blickwinkeln, jeder Befund gegengeprüft, danach ein zweiter, gründlicherer Durchgang durch `pruefer`.
- Behoben:
  - Falsche Verweise auf Testdateien in `tests.json`.
  - Falsch nachgerechnete Kommentare zu Ranglisten. Dazu verschiedene Zahlen auf beiden Seiten, damit vertauschte Plätze auffallen.
  - `answerText` zeigt jetzt auch bei wer/Skala/Text nichts, wenn die Antwort nicht zur Frage passt.
  - Ein Typfehler in einem Test, den Vitest nicht bemerkt.
  - Der fehlende Worker-Beleg für abgelehnte Abgaben und `knowme.judge`.

**Hochgeladen** mit Zustimmung des Nutzers am 2026-12-07, live seit Commit `6943024`. Der Workflow war grün (Build samt aller Tests, Worker, Pages). Das Bündel der Live-Adresse trägt den Commit und enthält nichts aus dem Testkapitel. Der Worker antwortet; `/sync` ohne Token gibt 401. Für Kapitel 1 ändert sich nichts Sichtbares.

## Phase 7 – Kapitelwechsel: abgeschlossen am 2026-12-06

**Gebaut** (Regeln in CLAUDE.md, Abschnitte „Kapitel“, „Kapitelwechsel“, „Testkapitel“, „Altstand vor Phase 7“):
- Stand je Kapitel: Das laufende steht flach im `HouseState`, abgeschlossene stehen in `past`. Gutscheine tragen ihr `chapter`. `upgradeState` übernimmt Stände von vorher.
- Wechsel in `advance`, sobald das Kapitel ganz abgeschlossen ist, frühestens am Tag nach der letzten Aufgabe. Der Worker ruft `advance` auch nach den Aktionen auf. Der Worker ist austauschbar über `createWorker(content)` (`worker/src/app.ts`).
- Oberfläche:
  - Unter den Laternen auf Home ein Knopf je abgeschlossenem Kapitel. Das alte Haus (`PastChapterScreen`) ist nur zum Ansehen da: alle Laternen leuchten, die Erinnerungsstücke sind da, nichts lässt sich umstellen.
  - Aufgedeckte Fragen gelten über die Kapitelgrenze.
  - Eine gespeicherte Sicht oder Sicherungsdatei der vorigen Version wird beim Laden umgestellt (`upgradeCachedView`).
  - Der Gifts-Satz „…when the next chapter begins“ ist weg.
- Testkapitel (aus Kapitel 1 abgeleitet) nur in `generated-next/`, mit eigenem Test-Worker und eigenem e2e-Build. Ein Wächter-Test hält es aus allem heraus, was veröffentlicht wird.

**Belegt:**
- Typecheck, Vitest 402/402 und Playwright 64/64 (davon 4 neue Tests zum Kapitelwechsel, einer mit den echten Inhalten: Am Tag nach Aufgabe 30 bleibt alles still, kein Hinweis auf ein nächstes Kapitel).
- Ein Altstand nach 23 Aufgaben, geschrieben vom Code vor Phase 7, wird verlustfrei übernommen und spielt weiter (`shared/fixtures/`).
- Die Sicht für die vorige App-Version ist als Typ eingefroren (`shared/compat.test.ts`).

**Review:**
- Unabhängiges Review aus fünf Blickwinkeln, jeder Befund gegengeprüft:
  - Daten des Paars
  - kein vorzeitiger Hinweis auf Kapitel 2
  - Verträglichkeit mit der vorigen Version
  - Oberfläche
  - Tests
- Die ersten vier fanden nichts. Bestätigt wurden zwei Testlücken, dazu kam ein schwacher Test aus einem widerlegten Befund. Alle drei sind behoben:
  - Der Kapitelfilter beim Hinterlegen eines geheimen Gutscheins war ungetestet. Neuer Fall, belegt durch eine Mutationsprobe.
  - „Genau ein Wechsel bei gleichzeitigen Abgleichen“ konnte über HTTP nicht scheitern, weil sich zwei Anfragen im Test nicht verschränken. Neu ist ein Test an der Speicherschicht: Ein Schreiber mit veraltetem Stand kann den Wechsel nicht zurückdrehen (Mutationsprobe am `rev`-Schutz). Den Schreibschutz belegte bis dahin kein Test direkt.
  - Der Altstand-Test prüft jetzt auch, welche Aufgabe als nächste kommt.

**Hochgeladen** mit Zustimmung des Nutzers am 2026-12-06, live seit Commit `ea4be92`. Der Workflow war grün (Build samt aller Tests, Worker, Pages). Das Bündel der Live-Adresse trägt den Commit und enthält nichts aus dem Testkapitel. Der Worker antwortet; `/sync` ohne Token gibt 401. Solange `content/` nur Kapitel 1 enthält, gibt es keinen Wechsel und keinen sichtbaren Unterschied, außer dass „…when the next chapter begins“ bei Gifts fehlt.

## Vor Phase 7: Partner neu verbinden (2026-12-06)

**Nutzer:** „Gibt es die möglichkeit ein Backup zu machen? Was wenn einer von uns ausversehen seine app löscht oder so??? Kann man dann wieder verbinden ohne verlust?“ Antwort: Die Sicherung als Datei gibt es seit Phase 2. Ohne sie gab es bisher keinen Weg zurück. Entschieden: Neu-Verbinden mit einem Code vom Partner, noch vor Phase 7.

**Gebaut:**
- Route `POST /relink` und Migration `0002_relink.sql`.
- Einlösen über "I have a code".
- Abschnitt „If … loses the app“ in Settings (`src/components/PartnerRelink.svelte`), Hinweis auf dem Startbildschirm.
- `ANLEITUNG.md` Abschnitt 6.
- Regeln in `CLAUDE.md`, Abschnitt „Neu verbinden“.

**Belegt durch Tests:**
- `worker/test/relink.test.ts` (12 Tests gegen den echten Worker): gleiche Sicht wie vorher, altes Telefon abgemeldet, nur einmal gültig, 24 Stunden, ein neuer Code ersetzt den vorigen, kein Code ohne Partner bzw. Token, Push-Anmeldung entfernt, gleichzeitiges Einlösen (auch direkt an der Speicherschicht, weil sich zwei HTTP-Anfragen nicht verlässlich verschränken lassen), Code in keiner Antwort, fremde Häuser unberührt.
- e2e-Test in `e2e/sync.spec.ts`.

**Review:**
- Unabhängiges Review aus vier Blickwinkeln (Sicherheit, D1, Teststärke, Oberfläche und Regeln), jeder Befund gegengeprüft.
- Bestätigt und behoben:
  - Der Hinweistext klang so, als werde das alte Telefon zum Ablauf des Codes abgemeldet. Richtig ist: erst beim Einlösen.
  - Der Schutz beim Einlösen war ungetestet. Eine Mutationsprobe belegt jetzt, dass der neue Test ihn fängt.
- Bewusst so gelassen:
  - Auch ein verlorenes Telefon, das noch ein gültiges Token hat, könnte einen Code ausstellen. Gewollt, siehe CLAUDE.md.
  - Ein ausgestellter Code ist nach dem Schließen der Einstellungen nicht mehr zu sehen. Ein neuer ersetzt ihn, das sagt der Text.

**Belegt:** Typecheck, Vitest 363/363 und Playwright 60/60.
- Der Kapitel-Durchlauf in `worker/test/chapter.test.ts` braucht allein knapp 2 s.
- Im vollen Lauf überschritt er zweimal die üblichen 5 s, weil jede Testdatei ihren eigenen workerd startet und die neue Datei einen weiteren dazubringt.
- Deshalb hat er jetzt eine eigene Grenze von 30 s; geprüft wird dasselbe wie vorher.

**Hochgeladen** mit Zustimmung des Nutzers am 2026-12-06, live seit Commit `702ffb6`. Der Workflow war grün (Build samt Tests, Worker samt Migration `0002_relink.sql`, Pages). Die Live-Adresse liefert den neuen Stand, und `POST /relink` antwortet ohne Token mit 401. Auf den iPhones noch nicht ausprobiert.

## Erweiterung: Kapitel 2 „Campingbus-Reise“ – Plan (2026-12-06)

**Nutzer:** „das spiel macht uns spaß … Große erweiterung. Die Rätsel haben uns deutlich weniger spaß gemacht als die fragen und antworten sachen und ab und zu mal aufgaben wie bild senden, notiz schreiben.“ Stand am 2026-12-06: rund 23 von 30 Aufgaben aus Kapitel 1 erledigt.

**Entschieden (Auswahl im Gespräch):**
- **Ort:** ein neuer Ort statt eines weiteren Hauses. Ihr reist im Campingbus, den ihr unterwegs Stück für Stück gemütlich macht (Bauzug wie im Haus, Plätze im und am Bus). Dazu kommt ein Reisetagebuch: An jedem Halt gibt es eine Postkarte bzw. ein Andenken, und die eigenen Fotos und Notizen stehen dort als Seiten. Der Fortschritt ist als Route auf einer gezeichneten Karte zu sehen.
- **Länge:** 60 Aufgaben, eine pro Tag wie bisher. 12 Halte zu je 5 Aufgaben, Meilenstein mit Geschenk am Ende jedes Halts.
- **Route** (vom Nutzer abgestimmt; Indien, Türkei und andere Länder, die das Paar nie bereisen will, kommen nicht vor; Ziele immer vorher abstimmen):
  - Europa: Hamburg (Start) → Alpen (Schweiz/Österreich) → Italien (Gardasee, Toskana) → Frankreich (Provence, Côte d'Azur) → Spanien (Barcelona, Andalusien) → Portugal (Lissabon; dort geht der Bus aufs Schiff nach Asien).
  - Asien: Japan (Kyoto) → Südkorea (Seoul) → Thailand (Chiang Mai, Inseln) → Kambodscha (Angkor) → Vietnam (Hạ Long, Hội An) → Ziel Đà Nẵng.
- **Aufgabenmix:** Der Rätselanteil wird halbiert (Kapitel 1: 12 von 30; Kapitel 2: rund 12 von 60, nur die beliebtesten Arten; welche, fragt Phase 11 beim Nutzer nach). Dazu rund 28 Fragen, 12 Aufgaben im echten Leben und 8 mit Notiz oder Foto in der App.
- **Neu:**
  - weitere Frageformate
  - Notizen in der App
  - Fotos in der App. Das ist eine bewusste Aufhebung von „keine Medien-Uploads“ und „keine Rasterbilder“, gewünscht vom Nutzer am 2026-12-06. Die Fotos werden auf dem Gerät verkleinert und liegen in der bestehenden D1. Nur das Paar sieht sie; es gibt keinen neuen Dienst und keine Kosten.
- **Das Haus aus Kapitel 1 bleibt** mit allen Erinnerungen erhalten und lässt sich jederzeit ansehen.
- **Kapitel 2 erscheint erst nach der 30. Aufgabe.** Vorher gibt es in der App keinen Hinweis darauf. Der Update-Hinweis „New version“ zwischendurch ist laut Nutzer in Ordnung. Ist Kapitel 1 fertig, bevor Kapitel 2 live ist, zeigt Today weiter das Kapitelende.

**Phasen** (Akzeptanzpunkte kommen jeweils zu Phasenbeginn in `tests.json`):

| Phase | Inhalt | Modell (Effort) |
| --- | --- | --- |
| 7 – Kapitelwechsel | Stand je Kapitel (heute `HouseState.chapter` und Listen ohne Kapitelbezug); `upgradeState` mit Altstand-Test; Kapitelart `house` bzw. `trip` im Schema. Kapitel 2 beginnt über `advance` am Tag nach der letzten Aufgabe von Kapitel 1; vorher nennt keine Sicht und keine Oberfläche etwas daraus. Das Haus aus Kapitel 1 bleibt als Erinnerung erreichbar. Zählung für Bauzug und Meilensteine je Kapitel. | Opus 5.5 (hoch) |
| 8 – Frageformate | Dies oder das, Wer von uns eher …, Skala 1–10, Satz vollenden, Rangliste: Schema, Regeln, Bausteine, Aufdecken wie bei `knowme`. | Opus 5.5 (hoch) |
| 9 – Notizen und Fotos | Neuer Aufgabentyp. Fotos werden auf dem Gerät verkleinert (JPEG, unter der Zeilengrenze von D1), der Worker rechnet nicht an Bildern (10 ms CPU). Sie liegen in einer eigenen D1-Tabelle mit Abruf nur mit Token des Hauses und einer Kopie in IndexedDB für offline. Verborgen bis zur eigenen Abgabe wie bei Fragen. CLAUDE.md wird angepasst. | Opus 5.5 (hoch) |
| 10 – Reise-Oberfläche | Karte mit Route (eigene SVG, keine Kartendienste), Campingbus mit Plätzen innen und außen, Reisetagebuch mit Postkarten, Fotos und Notizen. Stil wie die Optik-Phase, Sichtprüfung per Screenshot. | Opus 5.5 (hoch) |
| 11 – Inhalte Kapitel 2 | 60 Aufgaben, 12 Halte mit Szenen, Stücke für den Bus, Postkarten, Geschenke und Gutscheine (Ideen von Alex abfragen), `vi-terms.json`. Review durch `pruefer`. | Sonnet 5.5 (hoch) |
| 12 – Abnahme | Ganzes Kapitel im Test durchspielen, Übergang von einem echten Altstand, ANLEITUNG.md, Hochladen nur mit Zustimmung. | Opus 5.5 (mittel) |

## Nach der Abnahme: Musik (2026-11-13)

**Nutzer:** "ich würde gerne musik einfügen. die drei lieder habe ich erzeugt. eins ist eher nachts/abend themed." Entschieden (Auswahl im Gespräch): Tag-/Abendlied im Haus, auf Gifts und in den Einstellungen, "Everyday Pulse" bei den Aufgaben; an als Voreinstellung, leise, eigener Schalter "Music"; die Lieder dürfen im öffentlichen Repo liegen.

**Gebaut:** `public/music/{day,night,pulse}.m4a` (aus den WAV-Dateien: Lautheit angeglichen, 1,5 s ein- und 4 s ausgeblendet, AAC 112 kbit/s), `src/lib/music.ts` (Player über WebAudio, ohne Browser testbar), Schalter "Music" in Settings, Lieder im Precache. Regeln dazu in `CLAUDE.md` (Verbotene Ansätze: Audiodateien nur diese Lieder; Abschnitt "Musik"). Wie es klingt und ob der Wechsel weich genug ist, beurteilt der Nutzer auf dem Gerät.

## Nach der Abnahme: Kopf und unterer Rand auf dem iPhone (2026-11-13)

**Nutzer (Screenshot vom iPhone 16 Pro Max; seine Frau hat ein iPhone 18 Pro Max):** Unter der unteren Leiste ein heller Streifen, oben ein milchiger Schleier über "Nhà Mình"; der Platz oben soll besser genutzt, die Uhr gut ins Design eingebunden werden, mit Rücksicht auf die Dynamic Island. Hinweis des Nutzers: Sein Việt-Trainer hat das Problem nicht.

**Ursache:** `black-translucent` unter iOS 26/27 – das System legt einen Schleier über den oberen Rand, und `100dvh` ist um die Statusleiste (~62 pt) zu klein, daher der Streifen. Der Việt-Trainer nutzt `default` mit einer festen, einfarbigen Fläche unter der Uhr.

**Geändert:** Statusleiste `default`; Kopfleiste als haftende, einfarbige Fläche in Petrol mit drei Spalten wie die Statusleiste (Refresh unter der Uhr, Name unter der Dynamic Island, Einstellungen unter dem Akku); Abstände im Abendhimmel knapper; unter der App die Farbe der unteren Leiste, falls iOS die Höhe doch zu klein meldet. Belegt: Typecheck 0 Fehler, Vitest 339/339, Playwright 57/57 (neu: Statusleisten-Einstellung und einfarbige, haftende Kopfleiste). Ob Schleier und Streifen auf den iPhones weg sind, zeigt erst das Gerät – und erst nachdem die App neu zum Home-Bildschirm hinzugefügt ist (iOS merkt sich die Einstellung beim Hinzufügen).

## Phase 6/6 – Abnahme: abgeschlossen am 2026-11-13

**Nutzer am 2026-11-13:** "update angekommen. sieht gut aus. Wenn sonst alles fertig ist, können wir die stände zurücksetzen und wir koppeln neu."

**Belegt am 2026-11-13** (Einzelheiten je Punkt in `tests.json`, Block Phase 6):
- Typecheck 0 Fehler, Vitest 339/339 (darunter der Durchlauf des ganzen Kapitels gegen den echten Worker, `worker/test/chapter.test.ts`), Build grün.
- Playwright: Zwei volle Läufe liefen unter starker Last durch andere Sitzungen auf dem Rechner (9,7 bzw. 7,6 statt sonst 3,4 Minuten). Sie endeten mit 5 bzw. 3 roten Tests, alle wegen Zeitüberschreitung oder zu knapper Wartezeit. Jeder dieser Tests war einzeln wiederholt grün, `e2e/puzzles.spec.ts` auch komplett (14/14). Der Code ist seit dem letzten vollen grünen Lauf (56/56, Optik-Phase) und dem grünen Workflow für `396507d` unverändert.
- Keine Secrets in Arbeitsbaum und Git-Historie. Cloudflare nur im Rahmen des Gratis-Tarifs (Worker-Bündel 117,5 KiB, gzip 29,3 KiB; 1 Cron; 1 D1).
- Das Update ist auf beiden iPhones angekommen (Nutzer).

**Echte Datenbank geleert am 2026-11-13** (Zustimmung des Nutzers, siehe oben): 4 Häuser, 8 Geräte und 6 Aktionen aus den Probeläufen gelöscht, Push-Anmeldungen gab es keine; `d1_migrations` unberührt, Worker antwortet. Vorher als SQL gesichert (nur lokal, nicht im Repo). Die Geräte zeigen danach "This phone isn't linked to the house anymore." → Start over → neu koppeln (Alex legt an), siehe `ANLEITUNG.md`.

**Vom Nutzer zu prüfen:** Ton nach Sperre und App-Wechsel (P6-07), Push auf beiden iPhones nach dem neuen Koppeln (P6-08), Darstellung unter Uhr und Dynamic Island auf dem Gerät.

**Beobachtung:** Unter Last scheitern im vollen Lauf am ehesten die Zwei-Geräte-Tests mit vielen Abgleichen (`puzzles.spec.ts` split-code-1 und sequence-1, `house.spec.ts`). Der Grund ist Zeit, nicht der Code. Wird das lästig, hilft im vollen Lauf ein Worker weniger (`workers` in `playwright.config.ts`), statt Zeitgrenzen weiter anzuheben.

## Optik-Phase: abgeschlossen am 2026-11-13

**Richtung des Nutzers (2026-11-12/13, wörtlich):** "grafik soll cozy, romantic sein, ohne übertrieben in kitsch zu geraten!!!! Nur romantisch angehaucht, sehr cozy. SEHR BEEINDRUCKEND visuell." Dazu: Dinge zu zweit sollen erkennbar seins und ihres sein ("dass ihre handschuhe kleiner sind als meine zum beispie. Sowas gibt einen gewissen detailtouch"). Und zur Probe: "es stört mich den mond doppelt sehen zu können" – der Mond steht nur noch über dem Dach, nicht mehr im Fenster.

**Die Probe (gebaut, lokal gesichert, vom Nutzer am 2026-11-13 freigegeben):** Home-Bildschirm mit Abendhimmel, Dach, Dachboden und Wohnzimmer samt sechs Stücken (Sofa, Sessel, Stehlampe, Monstera, Bild, Kerzen). Bilder: `screenshots/probe/vorher-nachher-home.png` und `nachher-detail.png` (nicht im Repo).

**Was dafür gebaut ist:**
- **Vordergrund je Raum:** `rooms/<id>.front.svg` liegt über den Stücken (Licht der Hängelampe, Halbdunkel in den Ecken, Hauswände im Schnitt) – `Room.front`, optional. So liegt das Licht auch auf den Stücken, und ein Lichtschein endet an der Hauswand.
- **Dach als Inhalt:** `content/chapter-N/roof.svg` (`Chapter.roof`, optional) – Dach, Mond, Sterne, Rauch, zwei Vögel. Den Himmel dahinter malt die App aus den Tokens (`.sky` in HomeScreen, `.crown` in House), die Zeichnung ist dort durchsichtig. Ein anderes Kapitel kann ein anderes Dach mitbringen.
- **Licht der Stücke:** Lampen und Kerzen zeichnen ihren Schein selbst, über ihr Feld hinaus (`overflow="visible"` in RoomView, `overflow: visible` in PieceArt). Wer eine Lampe aufstellt, macht den Raum heller.
- **Bewegung:** Die Zeichnungen nennen nur, was sich regt (`class="fx-flicker|fx-twinkle|fx-steam|fx-smoke|fx-drift"`); wie, steht in `src/app.css`. Bewegt werden nur kleine Teile; bei "Bewegung reduzieren" steht alles.
- **Meilensteine als Laternen** an einer Schnur (HomeScreen), erreichte leuchten. Neue Tokens `--dusk`, `--mauve`, `--afterglow`, `--lantern`, mit Kontrastprüfung.
- **Regel für die Zeichnungen:** Jede `id` in einer SVG beginnt mit der id der Datei (`sofa-shadow`, `living-room-wall`, beim Dach `roof-`, beim Vordergrund `<raum>-front-`), in Komponenten mit `ui-`. Alle Zeichnungen stehen inline in derselben Seite; gleiche ids aus verschiedenen Dateien würden sich gegenseitig die Verläufe nehmen. Keine SVG-Filter (Weichheit über Verläufe) – Filter würden bei jeder Bewegung neu gerechnet.

**Belegt am 2026-11-13:** Typecheck 0 Fehler, 323 Vitest-Tests, 54 Playwright-Tests (53 und der Hilfs-Test der Probe) in einem Lauf.

**Ausgerollt am 2026-11-13 (nach der Freigabe):**
- **Küche** (`kitchen.svg` + `kitchen.front.svg`): halbhoch gefliest, Abendfenster mit Kräutern und Leinenrollo, Schränke in Petrol mit leuchtendem Backofen, Holzplatte, Läufer, Emaille-Hängelampe; das Paar: zwei Topfhandschuhe (groß in Petrol, klein in Rosé).
- **Garten** (`garden.svg` + `garden.front.svg`): Dämmerung ohne Mond, Hecke, Holzzaun mit Querlatte, Nachbardächer, Glühwürmchen, im Vordergrund Gras und ein Zweig; das Paar: zwei Paar Gummistiefel am Zaun.
- **Alle 45 Stücke** im neuen Stil (Schatten, Verläufe, Lichtschein bei Laterne, Lichterkette, Seidenlaterne, Grill, Zwerg). Wo es passt, "seins und ihres": Phở-Schalen, Kaffeegläser, Tassen an der Teekanne, Pfeffermühle und Salzstreuer, Krüge, Stuhlkissen, Bankkissen, Koi, Lotusblüten, Vögel, Zapfen der Kuckucksuhr.
- **Neue Bewegung `fx-sway`** (pendelt um den Aufhängepunkt): Pendel, Quaste, Windspiel, Glücksumschläge.
- **Prüfung der ids** in `checkContent`, mit Test: Jede id einer Zeichnung beginnt mit der id ihrer Datei (Raum, `<raum>-front-`, Stück, `roof-`).
- **Übrige Bildschirme:** Today, Gifts und Einstellungen beginnen unter demselben Abendhimmel (`.dusk` in `app.css`, der Inhalt liegt als helles Blatt mit runden Ecken darüber; der Stand "x of 30" steht bei Today im Kopf). Willkommen zeigt das Dach des ersten Kapitels über dem Blatt. Meilenstein-Szene mit Himmel, Lichterkette und plastischem Geschenk. Karten, Knöpfe, Geschenk-Zeilen und die Auswahl im Bauzug liegen mit Schatten auf (`--lift`); Sterne als `--stars`.

Der Nutzer hat die Bilder von Küche, Garten und den übrigen Bildschirmen am 2026-11-13 gesehen: "bilder sind gut!".

**Danach gebaut (2026-11-13):**
- **Übergänge** (`src/lib/motion.ts`): Ein Stück, das ins Haus kommt (auch umgestellt), sinkt ein paar Einheiten ein, staucht sich beim Aufsetzen und federt nach; am Boden weitet sich ein heller Hauch und verfliegt. Beim Öffnen des Hauses steht alles still. Ein neuer Bildschirm (Reiter, Einstellungen) blendet auf und rückt ein paar Pixel nach oben. Bei "Bewegung reduzieren" nichts davon – Svelte spielt Übergänge über die Web Animations API, die die CSS-Regel nicht erreicht, deshalb fragt jede Funktion selbst nach. Belegt in `e2e/house.spec.ts` ("ein Stück, das dazukommt, setzt sich ab …") und `e2e/shell.spec.ts` ("ein neuer Bildschirm blendet auf …"); beide schlagen nachweislich an, wenn die Abfrage fehlt. Sie halten über `recordMotion` (`e2e/phones.ts`) fest, welche Bewegung begonnen hat, statt sie im Flug zu erwischen – unter Last waren 240 bzw. 620 ms oft vorbei, bevor der Test nachsah.
- **Querformat:** Neben dem Haus liegt die Abendlandschaft statt der einfarbigen Fläche – unter der Traufe glimmt das Abendrot nach, nach unten wird es Nacht mit Sternen, auf Höhe des Sockels dunkle Hügel, neben dem Garten dunkler Boden mit Glühwürmchen. Ist neben dem Haus Platz, scheint sein warmes Licht hinaus.
- **Durchgesehen:** Rätsel-Bausteine und die Leiste beim Platzieren passen zum neuen Stil und bleiben, wie sie sind – beim Rätseln geht Lesbarkeit vor Stimmung.
- Das Stück `candle` heißt jetzt "Two candles" (die id bleibt).
- **Sichtprüfung des eingerichteten Hauses:** `e2e/screens.spec.ts` legt nach dem vollen Haus jeden Raum im Hoch- und im Querformat ab und prüft die Ränder. Die Hilfsroute `fill-house` stellt dafür echte Stücke aus dem Angebot auf (vorher Platzhalter, die nicht zu sehen waren). Der vorübergehende `e2e/optik-probe.spec.ts` ist entfernt.
- Gestaltungsvorgaben in `CLAUDE.md` neu gefasst.
- **Fehler gefunden und behoben:** Ein leuchtender Platz (und ein Stück im Haus) sprang beim Drücken um eine halbe Breite nach rechts unten. Die Plätze standen über `transform: translate(-50%, -50%)` auf ihrem Feld, und `button:active` in `app.css` überschrieb genau dieses `transform`. Normal glitt der Platz in 0,12 s weg, mit "Bewegung reduzieren" sprang er sofort – das Loslassen landete daneben, das Antippen kam nicht an. Daran schwankte der Übergangs-Test. Jetzt zentriert die eigene Eigenschaft `translate` (RoomView). Belegt durch den neuen Test "ein gedrückter Platz bleibt unter dem Finger …" (mit dem alten Stand rot: 24–42 px Sprung) und 12 von 12 grünen Läufen beider Tests unter Last; der Übergangs-Test selbst ist unverändert.
- Der Titel von `describe-arrange-2` heißt jetzt "The kitchen shelf, just so" (vorher "The spice rack …", passte nicht zu Tassen und zum Text der Rätselart – notiert in Phase 5).

**Review durch `pruefer` (Opus 5.5):** nichts Kritisches. Wichtig: feste `rgb()`-Werte in sechs Komponenten (aus früheren Phasen), die der Farbtest nicht fand – jetzt `color-mix` mit Token, und `scripts/contrast.test.ts` sucht auch nach `rgb()`/`hsl()`; für das Aufblenden fehlte ein Browser-Test (ergänzt); `PROGRESS.md` und `tests.json` meldeten die Phase vor dem grünen Lauf als erfüllt (erst danach gesetzt). Klein: Bilder der Sichtprüfung konnten mitten im Aufblenden entstehen (`check()` wartet jetzt), ein Kommentar in `apple-tree.svg` passte nicht zur Zeichnung. `pruefer` hat die Korrekturen gegengelesen: nichts mehr offen.

**Zeitgrenze der Browser-Tests:** 60 s statt 30 s (`playwright.config.ts`). Zwei-Geräte-Tests brauchen auf diesem Rechner allein bis zu 27 s; mit fremden Läufen daneben rissen sie die Grenze. Die Prüfungen sind dieselben.

**Belegt am 2026-11-13 (Abschluss):** Typecheck 0 Fehler, 339 Vitest-Tests, 56 von 56 Browser-Tests in einem Lauf allein (3,4 Minuten).

**Nicht belegt:** Ob Haus und Übergänge auf dem iPhone flüssig laufen, ist nicht gemessen; Bewegung lässt sich an Standbildern nicht beurteilen. Hochgeladen am 2026-11-13; auf den iPhones noch nicht bestätigt.

**Fehler aus Phase 5, behoben am 2026-11-13:** `worker/test/chapter.test.ts` schwankte (drei von sechs Läufen rot): Am Meilenstein 25 fand das Vogelbad je nach Haus-id keinen freien Gartenplatz. Dahinter steckte ein Fehler der Regeln: War eine Platzart mit Stücken voll, die nur dorthin passen, wurde nie wieder ein Platz frei – das Dekostück wäre für immer ohne Platz geblieben. Nachgestellt für alle drei Dekostücke. Jetzt bleibt jedem ausstehenden Dekostück ein Platz frei (`placeSpotsFor`, `moveSpotsFor`, `decoNeeds` in `shared/rules.ts`; Begründung in `CLAUDE.md`). Belegt: neue Tests in `shared/rules.test.ts` (kleines Haus mit bekannten Größen; dazu das ganze Kapitel in 40 Häusern mit fünf Arten zu wählen, Dekostück sofort oder erst am Schluss, mit und ohne geheime Gutscheine), 338 Vitest-Tests, der Durchlauf über den Worker achtmal hintereinander grün. Der Test selbst ist unverändert. Ein Haus, das unter den alten Regeln schon eine Platzart gefüllt hat, repariert das nicht – vor dem echten Start beginnt ohnehin jedes Haus neu.

## Phase 5/6 – Inhalte Kapitel 1: abgeschlossen am 2026-11-12

Lief auf dem Modell der Sitzung (Fable 5.2; geplant war Sonnet 5.5). Subagenten: `pruefer` (Opus 5.5) einmal für das Review. `fliessband` lief nicht – die 26 Stücke und 30 Aufgaben entstanden direkt, das war billiger als Aufträge zu verteilen und nachzuprüfen.

**Gebaut und belegt** (Typecheck 0 Fehler, 317 Vitest-Tests, 53 Browser-Tests in WebKit, Produktions-Build und Worker-Bündel):
- **30 Aufgaben** in `content/chapter-1/tasks/`, Reihenfolge in `chapter.json`: 12 Rätsel (je Art Variante 1 in der ersten, Variante 2 in der zweiten Hälfte, Rollen getauscht, beide führen und handeln gleich oft), 10 Fragen (6 Auswahl, 4 frei), 8 Aufgaben im echten Leben (abwechselnd an einen oder beide; a und b je zweimal allein). Nie zweimal hintereinander dieselbe Art. Die zehn Test-Aufgaben `example-*` sind umbenannt und überarbeitet.
- **Katalog:** 45 Stücke (42 im Angebot, 3 Dekostücke), 26 davon neu gezeichnet; für jede Platzart mehr Stücke als Plätze. 12 Stücke mit vietnamesischem Zweitnamen. `content/vi-terms.json` hat 16 Begriffe.
- **Szenen:** die sechs Texte bleiben, drei leicht geändert (keine Szene nennt mehr ein bestimmtes Geschenk).
- **Prüfungen:** `checkComplete` (kein Meilenstein hinter der letzten Aufgabe – Befund W4 aus Phase 4 –, genau eine Szene, Geschenk nie leer) und in `checkContent` die Wortprüfung für Vietnamesisches mitten im Text; beide brechen den Bau ab. `shared/chapter-1.test.ts` hält Umfang und Rollenverteilung von Kapitel 1 fest, `worker/test/chapter.test.ts` spielt alle 30 Aufgaben samt Bauzügen mit zwei Spielern über den lokalen Worker.
- **Reihenfolge-Rätsel:** Die Anfangslage liegt jetzt mindestens drei Handgriffe von der Lösung entfernt (`startOrder`, `MIN_START_MOVES`).
- **Test-Geschirr:** `open-task` gilt Meilensteine auf dem Weg als gesehen (sonst müsste jedes Gerät vor einer späten Aufgabe durch jede Szene); die Bildschirm-Tests kennen zwei Varianten je Rätselart (die Erklärung erscheint nur vor der ersten).

**Review durch `pruefer` (Opus 5.5):** nichts Kritisches. Wichtig: Die Anfangslage von `sequence-1` verriet fast die Lösung (behoben in `startOrder`, mit Test); Szene 15 erzählte die Papierlaterne, die mit einem geheimen Gutschein gar nicht kommt (umgeschrieben). Klein: `sequence-2` war nur länger, nicht schwerer (Hinweise verlangen jetzt Schlussfolgern); der Text von `reallife-toast` passte nicht zum Knopf "It arrived" (jetzt wird ein Toast geschickt); drei Wandstücke hingen zu hoch (nach unten gerückt); `checkComplete` meldete kein Dekostück an einem Meilenstein mit festem Gutschein (ergänzt, mit Test); ein Hinweis in `map-legend-1` war überflüssig (jetzt braucht es alle drei). Die Korrekturen hat `pruefer` nicht noch einmal gelesen.

**Nicht belegt:**
- Kein Mensch außer der KI und `pruefer` hat die Texte und Rätselhinweise gelesen; die vietnamesischen Begriffe sind ungeprüft.
- Auf den iPhones ist von Phase 5 nichts zu sehen (nicht hochgeladen). Dort läuft Phase 4 mit einem Haus, das `example-split-code` schon gelöst hat – dieselbe Aufgabe käme nach dem Hochladen als `split-code-1` noch einmal. Vor dem echten Start beginnt ohnehin jedes Haus neu (siehe Phase 4).
- Während der Phase liefen auf dem Rechner Testläufe anderer Projekte; unter dieser Last und bei zwei eigenen Läufen gleichzeitig scheiterten Browser-Tests an Zeitgrenzen. Belegt ist der eine Lauf allein: 53 von 53 in 3,0 Minuten.

**Für die Optik-Phase notiert (dort erledigt):** Der Titel "The spice rack, just so" passt nicht ganz zum Text der Rätselart ("how the shelf should look").

## Phase 4/6 – Aufgaben und Rätsel: abgeschlossen am 2026-11-12

Lief auf Fable 5.2 statt Opus 5.5. Subagenten: fünf `builder` (Sonnet 5.5) für die Rätsel-Bausteine MapLegend, DescribeArrange, SpotDifference, Sequence, BlindMaze samt Treibern – zwei davon brach das Nutzungslimit beim Abschlussbericht ab, ihre Dateien waren fertig; `pruefer` (Opus 5.5) zweimal: Review der Phase, danach Review der Korrekturen. `explorer` und `zusammenfasser` wurden nicht gebraucht.

**Gebaut und belegt** (Typecheck 0 Fehler, 284 Vitest-Tests, 46 Browser-Tests in WebKit, Produktions-Build läuft):
- Regeln (`shared/rules.ts`): Tagesablauf `advance`, `puzzle.solve`, `knowme.submit`, `knowme.judge`, `reallife.confirm`, `announceTask`; jede erledigte Aufgabe läuft über `finishTask` → `completeTask` (Bauzug, Meilenstein).
- Sechs Rätselarten: Logik in `shared/puzzles/`, Schema samt Prüfung "widerspruchsfrei, lösbar, nicht ohne Partner lösbar", Bausteine in `src/screens/today/puzzles/`, Erklärung je Art vor dem ersten Start, Treiber in `e2e/puzzle-drivers/`. Zehn Test-Aufgaben in `content/chapter-1/tasks/` (je Rätselart eine, zwei Fragen, zwei Aufgaben im echten Leben).
- Worker: `advance` bei jedem Abgleich, Cron `0 6 * * *` für "neue Aufgabe", stellbare Uhr nur mit `TEST_CLOCK=1`. `TEST_ACTIONS`, der Test-Knopf und `HouseView.testActions` sind entfernt; `test.completeTask` wird immer abgelehnt.
- Oberfläche: Today mit Rätsel-Hülle, Kennst-du-mich, Aufdecken mit Herz und Entscheidung, Aufgabe im echten Leben; Punkt am Reiter; Zwischenstand einer Aufgabe in den Geräte-Einstellungen.
- Akzeptanz P4-01 bis P4-07: in `tests.json` auf `passed`, mit Fundstellen.
- Gefundene und behobene Fehler während des Baus: Zwei Einstellungsänderungen kurz nacheinander überschrieben sich (`SyncEngine.updateSettings`, mit Test). Der Test-Handgriff `openTask` übersah eine Meilenstein-Szene, die erst mit dem Abgleich kam (nur im Test, unter Last).

**Review durch `pruefer` (Opus 5.5) am 2026-11-12 über `20d1d4c..7c4893b`:** nichts Kritisches; vier wichtige und sechs kleine Befunde. Was daraus wurde (Commits `3002dd2`, `61357f5` und folgende):
- **W1 – Karte und Legende war allein lösbar: behoben.** Gesucht sind jetzt mehrere Verstecke auf einmal (`treasures`), geprüft wird nur die ganze Auswahl; ein einzelnes Versteck verrät nichts (Treiber prüft das). Jede Variante jeder der sechs Arten muss mindestens 50 verschiedene Eingaben zulassen (`MIN_ATTEMPTS`, vorsichtig gezählt); Reihenfolge braucht damit fünf Schritte, Zwei Bilder acht Felder. Die Inhaltsprüfung lehnt Zeichen ab, deren Name in ihrer Bedeutung steht; die Test-Variante hat neutrale Zeichen und einen Titel, der nichts verrät. "Fehlversuche unbegrenzt und ohne Strafe" gilt unverändert.
- **W2 – verwaiste Aufgabe blockierte das Haus: behoben.** `upcomingTask` richtet sich nach den erledigten ids; eine offene Aufgabe, die die Inhalte nicht mehr kennen (oder nur in anderer Art), macht in `advance` sofort der nächsten Platz. Fünf Tests in `shared/tasks.test.ts` ("Tagesablauf, wenn sich die Inhalte ändern"), die am alten Code scheitern.
- **W3 – Altstände ohne `judged`: behoben.** `upgradeState` (`shared/stored-state.ts`) ergänzt das Feld bei jedem Laden; belegt in Vitest und gegen den Worker mit einem Stand, wie Phase 3 ihn schrieb. Die App verkraftet auch eine alte gespeicherte Sicht (`src/lib/tasks.ts`). Die echte Datenbank muss dafür nicht mehr geleert werden.
- **W4 – Meilensteine jenseits der Aufgabenzahl: nicht im Code geändert, Phase 5 zugewiesen.** Das ist eine Frage der Vollständigkeit: Kapitel 1 hat bis Phase 5 nur zehn Test-Aufgaben, eine Prüfung "kein Meilenstein hinter der letzten Aufgabe" bräche jetzt den Bau ab, und eine Sonderregel in den Spielregeln wäre mit vollständigen Inhalten toter Code. Die Prüfung gehört zu P5-02 (dort vermerkt). Folge bis dahin, falls vorher hochgeladen wird: Nach zehn Aufgaben sagt Today "That was the last one", die Gutscheine an 20 und 30 bleiben verhüllt, ein danach hinterlegter geheimer Gutschein wartet an Meilenstein 15. Sobald Phase 5 die 30 Aufgaben bringt, spielt dasselbe Haus weiter (W2) und erreicht sie.
- **K1, K2: als Setzung in `CLAUDE.md`** (Cron-Lauf für rund acht Häuser mit Mitteilungen und ohne Merker gegen doppelte; keine "neue Aufgabe" beim Nachrücken). **K3 behoben:** Grundriss höchstens 6 Spalten, neuer Browser-Test aller Rätsel bei 375 px Breite. **K4 behoben:** Getipptes wird bei jedem Zeichen gesichert (Browser-Test mit Neuladen, scheitert am alten Code). **K5 behoben:** Der Test verlangt für jedes Gerät genau "rejected". **K6 behoben:** Der Treiber prüft, dass bei Rolle 2 kein Schritt auf der Karte steht.

**Nach-Review durch `pruefer` (Opus 5.5) am 2026-11-12 über `779edde..61357f5`:** W2, W3 und K1 bis K6 als erledigt bestätigt; keine gelöschten oder abgeschwächten Tests. W4 wertet er als "nicht behoben" – die Zuweisung an Phase 5 trage nur, solange das beim Hochladen bedacht wird (siehe unten). Nachbefunde, alle eingearbeitet:
- Die Mindestzahl möglicher Eingaben prüften nur drei der sechs Arten. Jetzt alle sechs, vorsichtig gezählt: Geteilter Code – Symbole je Stelle ohne die, die die Regel selbst nennt; Beschreiben und Anordnen – Auswahl der gebrauchten Teile mal ihre Plätze; Wegweiser – Wege ohne Blick auf die Wände bis zur Länge des richtigen; Zwei Bilder – zwei Unterschiede bis zur Hälfte der Felder. Tests je Art in `shared/puzzles/puzzles.test.ts`.
- Erledigte Test-Aufgaben zählen für Bauzug und Meilensteine weiter mit: als Bedingung für den echten Start festgehalten (unten und in `CLAUDE.md`).
- Die Test-Karte war so regelmäßig angelegt (je zwei Verstecke an jedem Eckzeichen), dass sich die Auswahl ohne Legende eingrenzen ließ: neu angelegt. Die Ausnahme von der Tagesregel beim Ersetzen einer verwaisten Aufgabe steht jetzt in `CLAUDE.md`.
- Ein drittes Review fand nicht statt; die Nachbesserungen sind durch Tests belegt.

**Live seit 2026-11-12** (Commit `7947867`, Workflow-Lauf 43277756855 grün: Typecheck, alle Tests, Build, Worker, Pages; keine neue Migration). Mit Phase 4 allein hat das Kapitel zehn Test-Aufgaben (siehe W4) – gut zum Ausprobieren auf den iPhones, nicht zum echten Spielen. In WebKit von der Live-Adresse aus nennt die Versionszeile `7947867`; zwei Geräte haben sich gekoppelt, beide bekamen `example-split-code`, Rolle 1 löste, beide sahen "1 of 10 tasks done", danach A "Your pick" und B "Ada picks next"; der Test-Knopf ist weg. Das Protokoll des Worker-Deploys nennt `schedule: 0 6 * * *`; die stellbare Uhr (`TEST_CLOCK`) steht nicht in `wrangler.jsonc`.

**Bedingung für den echten Start (nach Phase 5/6):** Jedes Haus beginnt neu. Erledigte Test-Aufgaben bleiben im Stand und zählen für Bauzug und Meilensteine weiter mit; mit den 30 echten Aufgaben fiele Meilenstein 30 sonst schon auf etwa die zwanzigste. Also die echte Datenbank mit Zustimmung des Nutzers leeren (dort liegen auch drei Probehäuser aus den Abnahmen) – die App bietet danach auf den iPhones "Start over" an.

**Nicht belegt:**
- Auf den iPhones (vom Nutzer gemeldet am 2026-11-12): Update angekommen, beide gekoppelt, die erste Aufgabe (Geteilter Code) zu zweit gelöst – "sonst hat es funktioniert". Einziger Mangel: Die offene App zeigte den Schritt des anderen erst nach Schließen und Öffnen; daraus der Knopf "Refresh" (siehe unten). Nicht gemeldet: die übrigen fünf Rätselarten mit dem Finger, Lesbarkeit der Symbole, die Mitteilung am Morgen.
- Der Cron-Trigger ist bei Cloudflare eingetragen (Protokoll des Deploys); dass er morgens läuft und die Mitteilung ankommt, ist nur lokal über das Test-Geschirr belegt.
- Ob die Hinweise der Test-Rätsel für Menschen gut verständlich sind, hat niemand außer der KI beurteilt; die echten Varianten kommen in Phase 5.

## Zwischenwunsch nach Phase 4: "Refresh" in der Kopfleiste (2026-11-12)

Der Nutzer meldete von den iPhones: Hat der andere etwas getan, musste man die App schließen und neu öffnen, um es zu sehen. Gebaut wie von ihm vorgeschlagen: ein Knopf oben neben den Einstellungen (nur mit Haus), der den Stand holt (`src/components/TopBar.svelte`, ruft `syncNow`). Das Symbol dreht sich mindestens 0,7 s und wird blasser (bleibt sichtbar, wenn Bewegung abgeschaltet ist); ohne Netz sagt der Streifen darunter, woran es liegt. Keine Änderung am Worker oder an der Schnittstelle.

Belegt: Typecheck 0 Fehler, 284 Vitest-Tests, 47 Browser-Tests in WebKit – neu `e2e/sync.spec.ts`, '"Refresh" in der Kopfleiste holt den Schritt des anderen, ohne dass die App verlassen wird' –, Produktions-Build, Bildschirmfoto `screenshots/07-today.png` angesehen. Lokal committet. Der Nutzer hat entschieden: hochgeladen wird er erst zusammen mit Phase 5. Auf dem iPhone noch nicht geprüft.

## Phase 3/6 – Haus und Gutscheine: abgeschlossen am 2026-11-12

Lief auf Fable 5.2 statt Sonnet 5.5. Subagenten: `builder` (Sonnet 5.5) für `src/lib/sound.ts`, `fliessband` (Haiku 5.5) für 18 Platzhalter-Stücke und 5 Platzhalter-Szenen, `pruefer` (Opus 5.5) für das Review. `explorer` wurde nicht gebraucht.

**Gebaut und belegt** (Typecheck grün, 187 Vitest-Tests, 29 Playwright-Tests in WebKit):
- Regeln in `shared/rules.ts`: `completeTask` (zählt die Aufgabe, legt den Bauzug an, öffnet am Meilenstein das Geschenk), `build.choose`, `build.place`, `piece.move`, `milestone.seen`, `coupon.requestRedeem`, `coupon.confirmRedeem`. Bauzüge laufen einer nach dem anderen; ein Zug bekommt sein Angebot erst, wenn er dran ist.
- Test-Aufgaben: Aktion `test.completeTask`, nur wenn der Worker `TEST_ACTIONS=1` hat. Lokal und in den Tests an; seit 2026-11-12 auf Wunsch des Nutzers auch im Betrieb (`worker/wrangler.jsonc`), damit sich der Bauzug auf den iPhones ausprobieren lässt. Entfällt mit Phase 4.
- Inhalte: Wohnzimmer, Küche, Garten mit 34 Plätzen (wall 8, surface 9, floor 6, ground 8, fence 3); 16 Platzhalter-Stücke plus 3 Dekostücke (Meilensteine 5, 15, 25); 6 Platzhalter-Szenen. Schema: Platz mit `size`, Raum mit `outdoor`.
- Oberfläche: Kopfleiste mit Einstellungs-Symbol, untere Leiste (Home, Today, Gifts) mit Punkt, wenn etwas wartet; `src/screens/` mit Haus und Bauzug, Erinnerungsstücken unter dem Dach, Meilenstein-Szene mit Geschenk, Gifts mit Einlösen, Einstellungen mit Ton-Schalter. Today zeigt bis Phase 4 nur den Stand (und, mit Test-Aktionen, den Knopf "Finish a test task").
- Ton über WebAudio (`src/lib/sound.ts`, `audio.ts`): Platzieren, Lösen, Enthüllen; abschaltbar.
- iPhone-Hülle: 13 Startbilder je Gerätegröße (`scripts/splash-sizes.ts`, `scripts/gen-assets.ts`), Verweise über `vite.config.ts`; nicht im Precache.

**Review durch `pruefer` (Opus 5.5) am 2026-11-12:** nichts Kritisches oder Wichtiges; Geheimhaltung, Rollen, Verträglichkeit mit den installierten Apps, Test-Aktionen und die geänderten älteren Tests ohne Befund. Drei kleine Befunde, alle behoben:
- Ein Bauzug hätte hängen bleiben können, wenn mehrere offene Züge um den letzten Platz einer Art konkurrieren (mit den Platzhaltern nicht auslösbar, mit dem echten Katalog schon). Jetzt läuft immer nur ein Zug, und Umstellen darf ihm nicht den letzten Platz nehmen.
- Das Mitlesen der Server-Antworten in den Browser-Tests konnte die letzte Antwort verpassen; es wartet jetzt, bis jede gelesen ist.
- Geschenk mit Dekostück, Karte fürs Dekostück, volles Haus und Querformat mit seitlichen Rändern waren nicht vermessen; `e2e/screens.spec.ts` deckt sie jetzt ab (35 Zustände).
- Die Behebungen hat `pruefer` nicht noch einmal gesehen; belegt sind sie durch die Tests.

**Setzungen** (Begründung in `CLAUDE.md`): Das Dekostück stellt auf, wer zuerst kommt. Nach dem letzten Meilenstein ist das Hinterlegen geschlossen. Wer eine Aktion selbst auslöst, bekommt dazu keine Mitteilung; beim Wählen im Bauzug geht "partner_done" an den anderen.

**Live seit 2026-11-12** (Commit `d0189a1`, Workflow-Lauf 43222721648 grün: Build mit allen Tests, Worker, Pages): In WebKit von der Live-Adresse aus nennt die Versionszeile `d0189a1`; zwei Geräte haben sich gekoppelt, "Finish a test task" zählte "1 of 30", danach sah A "Your pick" und B "… picks next". In der echten Datenbank liegen damit zwei Probehäuser aus den Abnahmen; die iPhones des Nutzers waren bis dahin noch nicht gekoppelt.

**Nicht belegt oder offen:**
1. Auf den echten iPhones ist von dieser Phase nichts geprüft: Darstellung unter Uhr und Dynamic Island, Startbild, Klang (der Test-Browser hat kein Audio – geprüft ist nur der Weg von der Geste bis zum Ton).
2. Der Nutzer hat am 2026-11-12 entschieden: hochladen mit Test-Knopf (`"TEST_ACTIONS": "1"` in `worker/wrangler.jsonc`). Was damit auf den iPhones entsteht, sind Probestände.
3. Ein Browser-Testlauf scheiterte gleich zu Beginn mit zehn Tests im 30-Sekunden-Zeitlimit (der Browser kam nicht hoch); der Lauf davor und der danach waren mit 29 von 29 grün. Die Ursache ist nicht ermittelt, vermutlich ein Hänger des Rechners. Tritt es im Workflow auf: Lauf wiederholen und dann nachsehen.
4. P2-11 (Probe-Mitteilung auf dem iPhone) ist weiter unbestätigt – der Nutzer hat sie laut Auskunft vom 2026-11-12 noch nicht ausprobiert.
5. Vor jedem weiteren Push fragen – er löst auf beiden iPhones einen Update-Hinweis aus.

## Phase 2/6 – Abgleich und Push: abgeschlossen am 2026-11-12

Gebaut am 2026-11-11 auf Fable 5.2 ohne Subagenten (sie waren nicht geladen), eingerichtet am 2026-11-12, ebenfalls auf Fable 5.2. Das Review durch `pruefer` (Opus 5.5) lief am 2026-11-12.

**Gebaut und lokal belegt** (Typecheck grün, 93 Vitest-Tests, 13 Playwright-Tests in WebKit):
- Worker `worker/` (Cloudflare, D1): Koppeln per Code, Token-Prüfung, Abgleich mit Schutz vor doppelten Aktionen und gleichzeitigem Schreiben, CORS nur für die App-Adresse, Obergrenze an Häusern, Web Push mit VAPID samt Probe-Mitteilung. Tests in `worker/test/` laufen gegen den echten Worker in lokalem workerd (`createTestHarness` aus wrangler).
- Regeln und gefilterte Sicht: `shared/rules.ts`, `shared/view.ts`, `shared/wire.ts` (Prüfung der Anfragen), `shared/limits.ts`, `shared/time.ts`, `shared/push-texts.ts`. Von den Aktionen ist bisher nur `coupon.deposit` umgesetzt; alle anderen lehnt der Server ab, bis Phase 3 und 4 ihre Regeln bringen.
- App: lokale Kopie in IndexedDB (`src/lib/store.ts`), Abgleich mit Warteschlange (`src/lib/sync-engine.ts`, `session.svelte.ts`), Export/Import (`device-file.ts`), Push (`push.svelte.ts`, Empfang in `src/sw.ts`), Oberfläche in `src/components/` (Pairing, HouseStatus, SecretGifts, DeviceSettings, RestoreBackup). Der Abschnitt "Secret gifts" ist vorläufig und dient als echter Träger für den Abgleich.
- Zwei-Geräte-Tests `e2e/sync.spec.ts` gegen den lokalen Worker (`e2e/api-server.ts`, Port 8788).
- Cloudflare-Gratis-Grenzen geprüft (Doku, Stand 2026-10-29): Workers 100.000 Anfragen/Tag, 10 ms CPU je Anfrage, 50 Unteranfragen, 5 Cron-Trigger; D1 10 Datenbanken, 500 MB je Datenbank, 5 Mio. gelesene und 100.000 geschriebene Zeilen/Tag, 50 Abfragen je Aufruf. Bei Überschreitung Fehler, keine Kosten.
- **Fehler aus Phase 1 behoben:** Nach der Erstinstallation erschien fälschlich "New version – Update" (gemessen: 37 von 40 frischen Installationen, nach der Korrektur 0 von 40). Ursache und Korrektur: `updateIsWaiting` in `src/lib/update-logic.ts`. Der neue Test in `e2e/update.spec.ts` erwischt den alten Fehler im Testlauf nicht zuverlässig (mit Aufzeichnung tritt er seltener auf) – belegt ist die Korrektur durch die Messung und die Vitest-Tests.
- Sichtprüfung der neuen Bildschirme im Querformat (956×440, Safe Area seitlich 59 px): nichts läuft über. `npm audit` nach der Installation von wrangler unverändert (7 Hinweise in Build-Werkzeugen).

**Bei Cloudflare eingerichtet (2026-11-12, mit Zustimmung des Nutzers, Gratis-Tarif):**
- Konto des Nutzers; wrangler ist auf diesem PC angemeldet (`npx wrangler whoami`). Im Konto liegt eine weitere Datenbank aus einem anderen Projekt – nicht anfassen.
- D1-Datenbank `paartrip` (Westeuropa), Migration `0001_init.sql` angewendet; id in `worker/wrangler.jsonc`.
- Worker `paartrip-api` unter `https://paartrip-api.alex-rettig.workers.dev` (steht als `VITE_API_URL` in `.env.production`).
- VAPID: öffentlicher Schlüssel in `worker/wrangler.jsonc`, privater nur als Worker-Secret `VAPID_PRIVATE_KEY`. Er wurde im Speicher erzeugt und direkt übergeben, es gibt keine Kopie. Geht er verloren: neues Paar erzeugen, öffentlichen Schlüssel ersetzen, beide Geräte melden Push neu an.
- Lesende Proben gegen den veröffentlichten Worker: `GET /` antwortet, falscher Code → `invalid_code`, erfundener Token → `unauthorized` (beides liest D1), ohne oder mit fremdem `Origin` → 403 ohne CORS-Kopfzeilen, Preflight von der App-Adresse → 204.
- Workflow `.github/workflows/deploy.yml`: neuer Job `worker` (Migrationen, Deploy) zwischen Build und Pages.

**Review durch `pruefer` (Opus 5.5) am 2026-11-12:** nichts Kritisches; Verborgenes, Zugriff, Schutz vor Doppeltem auf dem Server, Web Push und Secrets ohne Befund. Behoben, jeweils mit Test (jetzt 99 Vitest-, 14 Playwright-Tests):
- Import einer Sicherung, während ein Abgleich beginnt: Aktionen der neuen Rolle gingen mit dem alten Token hinaus. Jetzt sperrt `switchDevice` den Abgleich während des Wechsels (`src/lib/sync-engine.ts`).
- Ein Gerät, das der Server nicht mehr kennt, hing fest. Jetzt bietet `HouseStatus` nach Rückfrage "Start over" an (`SyncEngine.reset`).
- Workflow: Nur noch der Job `deploy` darf auf Pages veröffentlichen; der Build hat keine Deploy-Rechte mehr.
- Sicht: auch erledigte Aufgaben und Abgaben werden Feld für Feld aufgebaut (`shared/view.ts`).
- Import und Neuanfang lösen die Push-Anmeldung der bisherigen Rolle (`push.svelte.ts`) – im Test nicht prüfbar, weil WebKit in Playwright kein Push kennt.
- Eine Sicherung mit einer nicht mehr gültigen wartenden Aktion wird jetzt übernommen; die Aktion fällt weg und wird gemeldet. Das ist eine bewusste Änderung: Der frühere Test verlangte, dass eine solche Datei abgelehnt wird.
- Scheitert eine Regel an einer Aktion, gilt die Aktion als abgelehnt, statt jeden weiteren Abgleich mit einem Serverfehler zu blockieren (`applyAction` in `shared/rules.ts`).
- Nicht geändert, aber in `CLAUDE.md` festgehalten: Der Schutz hängt am Token, nicht an der Origin-Prüfung; `MAX_HOUSES` ist nur eine Bremse.

**Abnahme am 2026-11-12:**
- Push auf `main` mit Zustimmung des Nutzers; Workflow-Lauf 43174145516 grün: Build mit allen Tests (die Worker-Tests liefen dabei erstmals unter Linux), Job `worker` (keine neue Migration, Worker veröffentlicht), Job `deploy` (Pages). Die Repo-Secrets `CLOUDFLARE_API_TOKEN` (Token `paartrip-github`: Workers Scripts Write, D1 Write, Account Settings Read) und `CLOUDFLARE_ACCOUNT_ID` hat der Nutzer angelegt.
- P2-07: In WebKit von der Live-Adresse aus (Versionszeile `a45b30d`) haben sich zwei Geräte gekoppelt; eine Aktion von A kam bei B an, der Text blieb verborgen. Anfragen an den veröffentlichten Worker: `POST /houses` 201, `POST /houses/join` 201, `POST /sync` 200.
- P2-08: Suche über die gesamte Git-Historie nach privaten Schlüsseln, Tokens, Konto-ID und E-Mail-Adresse ohne Treffer. Das Worker-Secret `VAPID_PRIVATE_KEY` ist nach dem Deploy aus dem Workflow weiter gesetzt.

**Offen:**
1. P2-11: Der Nutzer prüft die Push-Mitteilung auf dem iPhone (App vom Home-Bildschirm öffnen, koppeln, "Turn on notifications", dann die Probe-Mitteilung).
2. In der echten Datenbank liegt ein Probehaus aus der Abnahme ("Probe A & Probe B"); was der Nutzer zum Testen anlegt, ist ebenfalls ein Probestand (Obergrenze 20 Häuser). Vor dem echten Start die Datenbank mit Zustimmung des Nutzers leeren – oder ab dann jede Änderung am gespeicherten `HouseState` als Umstellung mitliefern. "Start over" sorgt dafür, dass die Telefone nach dem Leeren nicht festhängen.
3. Dieser Abschluss-Commit (nur Doku) ist lokal und geht mit dem nächsten Push hinaus – ein eigener Push würde auf beiden iPhones nur einen weiteren Update-Hinweis auslösen.

## Was steht

- Gerüst: Svelte 5, Vite 8, TypeScript 6, vite-plugin-pwa 2 (`injectManifest`), eigener Service Worker `src/sw.ts`.
- Update-Funktion vollständig, per Playwright in WebKit mit nachgestelltem zweitem Deploy belegt (`e2e/update.spec.ts`).
- Datenmodell und Schnittstelle als Typen: `shared/model.ts`, `shared/actions.ts`, `shared/api.ts`.
- Inhalts-Pipeline: `shared/content-schema.ts` + `scripts/build-content.ts` → `generated/content.json`; je ein Beispieleintrag pro Typ unter `content/chapter-1/` (Platzhalter bis Phase 5). Die drei festen Gutscheine und die Meilensteine 5–30 stehen schon mit ihren echten Werten drin.
- Workflow `.github/workflows/deploy.yml`, fünf Subagenten, `CLAUDE.md`, `tests.json`.

## Wünsche des Nutzers vom 2026-11-12 (während Phase 5)

- **Optik – eigene Phase nach Phase 5, vor der Abnahme:** "Da muss grafisch/visuell DEUTLICH mehr drin sein", "Baue mehr Tiefe ein", "Mach die App visuell beeindruckend", ausdrücklich mit Zeit dafür. Das hebt die Vorgabe "flächig, keine Verläufe" aus `CLAUDE.md` auf: Tiefe (Licht, Schatten, Schichten, Bewegung) ist jetzt gewollt. Betrifft Räume, alle 45 Stücke, Haus-Ansicht, Karten und Übergänge. Erst eine Probe (ein Raum, einige Stücke, ein Bildschirm) als Bild an den Nutzer, dann ausrollen. Grenzen bleiben: alles als SVG und CSS, keine Rasterbilder, keine externen Quellen, Kontrast AA, Tap-Ziele 44 px, `prefers-reduced-motion`, keine Farbe als Informationsträger in Rätseln.
- **Erweiterbarkeit – wichtig für später, jetzt nichts verbauen:** Nach den 30 Tagen soll es weitergehen können, etwa ein Urlaub an einem anderen Ort (Insel) oder eine größere Villa mit 90 statt 30 Tagen – ohne dass das alte Haus und die Erinnerungen verloren gehen. Was dafür schon steht: Inhalte liegen je Kapitel als Dateien (`content/chapter-N/`), die Regeln lesen das Kapitel über `chapterOf` aus dem Stand, der Server hält den ganzen Stand, `upgradeState` bringt Altstände auf eine neue Form, die App aktualisiert sich selbst. Mehr Aufgaben, Plätze und Stücke im selben Haus brauchen nur Inhaltsdateien. Was für einen zweiten Ort fehlt (nicht in diesem Projektumfang – "Kapitel 2" ist Nicht-Ziel): Der Stand kennt genau ein Kapitel (`HouseState.chapter`; `done`, `placements`, `buildTurns`, `milestones` ohne Kapitelbezug). Ein neuer Ort braucht den Stand je Kapitel, eine Regel für den Übergang und in der App den Wechsel zwischen den Orten; der alte Ort bleibt dabei unverändert liegen und ansehbar. Regel bis dahin: keine neue Annahme "es gibt nur Kapitel 1" in Regeln oder Oberfläche, ids bleiben über Kapitel hinweg eindeutig.

## Offene Punkte für spätere Phasen

- **Neue Rätselvarianten:** Was eine Variante einhalten muss, prüft der Bau (mindestens 50 mögliche Eingaben, Grundriss höchstens 6 Spalten, Zeichen ohne Bezug zur Bedeutung). Ob frei formulierte Hinweise eindeutig und verständlich sind, kann nur ein Mensch bzw. `pruefer` beurteilen. Der Zeichenvorrat hat 16 Symbole (`shared/puzzles/tiles.ts`); mehr brauchen eine Zeichnung in `src/components/Glyph.svelte`.
- **Texte:** Fragen, Aufgaben, Szenen und Stücknamen sind fertig, aber von keinem Menschen gelesen.
- **Kapitelende:** Nach der letzten Aufgabe zeigt Today "That was the last one"; mit 30 Aufgaben fällt das mit Meilenstein 30 zusammen. Ob das als Abschluss des Kapitels genügt, entscheidet die Abnahme.
- **Vietnamesische Begriffe** in `content/vi-terms.json` sind ungeprüft, bis die Frau des Nutzers die Liste gesehen hat.
- `npm audit` meldet 7 Hinweise (niedrig/mittel) in Build-Werkzeugen (glob, minimatch, deepmerge unter workbox-build). Sie laufen nur beim Bauen und stecken nicht in der App; `npm audit fix --force` würde Pakete auf alte Hauptversionen zurücksetzen und bleibt deshalb aus.

## Ideen außerhalb des Umfangs

- **Kapitel 3 (Idee des Nutzers, 2026-12-06):** mit dem Segelboot von Insel zu Insel, Abfahrt mit dem Schiff in Đà Nẵng, wo Kapitel 2 endet.
  - **Richtung vom Nutzer gewählt (2026-12-21):** „Segelboot nach Hause“ – die Reise führt zurück nach Hamburg, zum Haus aus Kapitel 1. Nicht gewählt: eigene Insel, Café neben dem Haus, Jahreszeiten im Haus.
  - **Konzept „The Long Way Home“:** Grundkonzept `drafts/kapitel-3-ideen.md`, Geschichte mit Drehbüchern, Szenen und 45 Aufgaben `drafts/kapitel-3-konzept.md` (Vorschlag), Technik `drafts/kapitel-3-technik.md` (Vorschlag, Gegenprobe fehlt).
  - **Vom Nutzer entschieden (2026-12-22):** Die ganze Route bleibt, alle Ziele passen. Abgelegt wird wie vorgeschlagen im kleinen Segelboot in Đà Nẵng.
  - **Wunsch des Nutzers (2026-12-22):** „gerne mehr story elemente. Cut Szenes, welche du aus code generierst. Das soll ein WOW Kapitel werden.“ Geplant sind Filmszenen, die das iPhone live rechnet (WebGL, keine Videodateien).
  - **Feste Bedingung des Nutzers (2026-12-22):** Haus, Campingbus, Karte, Reisetagebuch, Postkarten, Fotos, Notizen und Gutscheine aus Kapitel 1 und 2 bleiben während und nach Kapitel 3 genauso anschaubar wie bisher. Das wird ein eigener Akzeptanzpunkt mit Test.
  - **Probefilm** `drafts/kapitel-3-film/` (2026-12-22): 65 Sekunden, live gerechnet (WebGL2, gemalte Ebenen, Wasser und Licht im Shader), rund 140 KB Code ohne Bilddateien. **Vom Nutzer für gut befunden** („der film ist gut“). Danach auf seinen Wunsch geändert: keine Katze, keine Haustiere (auf ihrem Platz steht das alte Logbuch); nachts landet eine Ente auf der Reling, sieht sich um und fliegt weiter. Die Geschichte in `drafts/kapitel-3-konzept.md` ist entsprechend umgeschrieben (Ende: zwei Gießkannen statt zweier Näpfe). Geprüft in Edge und WebKit, bei 440×956 und 375×667, im Querformat und mit „Bewegung reduzieren“; rund 1 ms je Bild auf dem Entwicklungsrechner. **Nicht belegt:** Tempo und Wärme auf dem iPhone.
  - **Arbeitsweise (Wunsch des Nutzers, 2026-12-22):** „kein schwarm mehr ab jetzt“ – keine Workflows und keine parallelen Agenten mehr, bis er es wieder will.
  - **Vor Kapitel 3 zu schließen, gebaut am 2026-12-22:** Beginnt Kapitel 3 auf dem Server, bevor eine App aktualisiert ist, zeigte sie auf jedem Reiter nur den Hinweis „This house is further along …“. Behoben in Phase A (Abschnitt oben), live seit `0afd455`; muss vor Kapitel 3 auf beiden iPhones sein.
  - **Nachbarn statt Vorbesitzer** (Entscheidung des Nutzers, 2026-12-22): Das Haus aus Kapitel 1 hat nie jemand anderem gehört. Das alte Logbuch stammt von den Leuten nebenan; ihr Küchenschrank stand an der Straße, am Ende kommt der Zaun weg. Eingearbeitet in `drafts/kapitel-3-konzept.md`.
  - **Film freigegeben** (Nutzer, 2026-12-22): „film passt“, auch mit Logbuch und Ente. Angesehen am PC; auf dem iPhone noch nicht geprüft.
  - **Wachsendes Boot** (Wunsch des Nutzers, 2026-12-22): Das kleine Boot wird in zwei Häfen (Halt 2 und Kapstadt) zur Segelyacht ausgebaut, während es am Steg liegt. Man trifft dort jemanden, der Schiffe baut, und sieht die Baustelle. **Das Boot kommt nie an Land.** Dazu je eine Ansicht für Deck und Kajüte. Ausgestaltung (Wira und Noor, Bauschritte je Aufgabe, Film 11, 7/13/20 Plätze) als Vorschlag in `drafts/kapitel-3-konzept.md`, Abschnitt 2a, Zeichnungen `drafts/kapitel-3-boot.svg` und `drafts/kapitel-3-werft.svg`.
  - **Ende deshalb geändert, vom Nutzer bestätigt** (2026-12-22, „das neue ende passt so“): Das Boot steht am Schluss nicht mehr im Garten, sondern liegt am Ende der Straße am Steg. Der Zaun kommt trotzdem weg.
  - Startzeichen zum Bauen gab der Nutzer am 2026-12-22; Phase A ist gebaut (Abschnitt oben). Phase B ist gebaut, live und vom Nutzer bestätigt, Phase C ist live, Phase D ist gebaut (Abschnitte oben). Offen: vier Gutscheine (Texte wählt der Nutzer), Akzeptanzpunkte für E und F.
- Abendpalette (Indigo, Laternengelb) als zweites Farbschema.
- Die offene App aktualisiert sich von selbst, sobald die Mitteilung über den Schritt des anderen eintrifft (der Service Worker sagt es der offenen Seite, die gleicht ab). Braucht erlaubte Mitteilungen und berührt "keine Echtzeit-Anzeige" – nur, wenn der Nutzer es will; bis dahin gibt es "Refresh".
- Kursive Fraunces für die vietnamesischen Zweitnamen (bräuchte die Kursiv-Schriftdateien im Precache).
