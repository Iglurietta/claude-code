# CutStudio – Videoschnitt im Browser

CutStudio ist ein Videoschnittprogramm, das komplett im Browser läuft (HTML, CSS und JavaScript, ohne Build-Schritt und ohne Server). Funktionsumfang und Bedienung orientieren sich an gängigen Schnittprogrammen wie CapCut.

## Starten

`index.html` direkt im Browser öffnen oder den Ordner über einen beliebigen Webserver ausliefern:

```bash
cd video-editor && python3 -m http.server 8000
```

Danach <http://localhost:8000> öffnen. Empfohlen werden **Chrome oder Edge** (WebCodecs für den bildgenauen Export, Canvas-Filter). Firefox funktioniert ebenfalls; Safari unterstützt nicht alle Filter.

## Funktionen

**Medien & Projekt**
- Import von Video, Audio und Bildern per Dateiauswahl oder Drag & Drop, mit Vorschaubildern und Wellenformen
- Automatisches Speichern im Browser (IndexedDB), Wiederherstellung beim nächsten Öffnen
- Projektdatei speichern/öffnen; fehlende Medien werden per Dateiname wieder verknüpft
- Formate 16:9, 9:16, 1:1, 4:3, 3:4, 4:5, 21:9, 2:1 in 480p bis 4K, 24 bis 60 fps
- Hintergrund als Farbe oder unscharfes Video (für Hochformat aus Querformat)
- Sperrzonen für Instagram Reels, TikTok und YouTube Shorts: markieren in der Vorschau, welche Bereiche Titelzeile, Buttons und Bildunterschrift der App überdecken, zeigen den sicheren Bereich für Text und warnen, wenn Text oder Sticker darin liegen (ein-/ausblenden mit **Z**, nur Vorschau, nicht im Export)
- Markenkit **HUND SCHWEIZ – CD 2027** (Tab «Marke»), übernommen aus dem Design-System «HUND SCHWEIZ – CD 2027»:
  - Markenfarben (Gold, Night, Sand, Paper …) als Farbflächen und als Farbmuster unter jedem Farbfeld
  - Schriften Schibsted Grotesk, Inter und Newsreader (mitgeliefert, funktionieren auch ohne Internet und im Export), mit Schriftstärke 300–900
  - Textstile: Video-Titel, Titel auf Gold, Unterzeile, Kicker mit −6°-Akzentstrich, Untertitel, Zitat, Sticker «Neu!», Button
  - Vorlagen: Intro (Gold wischt ein, Logo), Titelkarte, Bauchbinde (Name auf Gold, Funktion auf Night), Outro (Night, Logo, hundschweiz.ch). Sie passen sich an 16:9 und 9:16 an und halten die Schutzabstände ein
  - Logos (Farbe, Weiss, Schwarz) einmal hochladen; sie werden im Browser gespeichert. Vorlagen wählen automatisch die passende Version
  - Sperrzonen-Vorgabe «HUND SCHWEIZ CD (Reels)»: Text zwischen y = 250 und y = 1600, rechts 140 px frei

**Zeitleiste**
- Beliebig viele Video- und Audiospuren; Spuren ausblenden, stummschalten, sperren, umbenennen
- Magnetische Hauptspur (Lücken werden automatisch geschlossen), Einrasten an Schnitten, Abspielkopf und Markern
- Teilen, Trimmen an den Clip-Rändern, Verschieben zwischen Spuren, Duplizieren, Kopieren/Einfügen, Löschen mit Lückenschluss
- Mehrfachauswahl, Kontextmenü, Zoom (auch Strg+Mausrad), Marker, unbegrenztes Rückgängig/Wiederholen

**Bearbeitung**
- Transformieren direkt in der Vorschau (verschieben, skalieren, drehen, mit Hilfslinien) oder per Regler
- Keyframes für Position, Skalierung, Drehung, Deckkraft und Lautstärke mit Easing
- Zuschneiden, Spiegeln, Einpassen/Füllen/Strecken, 15 Mischmodi
- Tempo 0,1× bis 10× mit Tonhöhenkorrektur, Standbild, Audio extrahieren
- 16 Filter-Presets, Anpassungen (Helligkeit, Kontrast, Sättigung, Farbton, Temperatur, Tönung, Schärfe, Vignette, Körnung, Weichzeichnen)
- 16 Videoeffekte (u. a. Glitch, VHS, RGB-Split, Alter Film, Wackeln, Ken Burns, Blitz, Verpixeln, Leuchten)
- Chroma Key (Green Screen) mit Pipette und Farbsaum-Entfernung; Masken (Kreis, Rechteck, Linear, Band, Herz, Stern) mit weicher Kante
- 19 Übergänge zwischen Clips (Überblenden, Schieben, Wischen, Zoom, Kreis, Glitch …) und 14 Ein-/Ausblend-Animationen

**Text, Sticker, Audio**
- Text mit 12 Vorlagen, Schriftart, Kontur, Hintergrund, Schatten, Zeichenabstand, Schreibmaschinen-Animation
- Emoji-Sticker
- Lautstärke über 100 %, Ein-/Ausblenden, Klangeffekte (Telefon, Radio, Echo, Hall, Bass-Boost, Roboter …)
- Im Browser erzeugte, lizenzfreie Soundeffekte und Musikschleifen, Voiceover-Aufnahme über das Mikrofon, Beat-Erkennung (setzt Marker)
- Untertitel: SRT/VTT-Import und -Export, automatische Untertitel per Whisper-Spracherkennung, die lokal im Browser läuft (das Modell wird beim ersten Mal von huggingface.co geladen)

**Export**
- Bildgenauer Export über WebCodecs: WebM (VP9/Opus, eigener Muxer, offline) oder MP4 (H.264/AAC, lädt `mp4-muxer` von cdn.jsdelivr.net)
- Ersatzweise Echtzeit-Aufnahme über MediaRecorder
- Nur Audio (WAV), aktuelles Bild (PNG), Untertitel (SRT)

## Tastenkürzel

| Taste | Aktion |
|---|---|
| Leertaste | Abspielen / Pause |
| ← / → (mit Umschalt: 1 s) | Bildweise springen |
| J / K / L | 2 s zurück / Pause / 2 s vor |
| ↑ / ↓ | Vorheriger / nächster Schnitt oder Marker |
| S oder Strg+B | Teilen |
| Entf / Umschalt+Entf | Löschen / Löschen mit Lückenschluss |
| Strg+C / X / V / D | Kopieren / Ausschneiden / Einfügen / Duplizieren |
| Strg+Z / Strg+Y | Rückgängig / Wiederholen |
| M | Marker |
| N | Einrasten an/aus |
| F | Vollbild |
| Z | Sperrzonen (Reels, TikTok, Shorts) ein/aus |
| Strg+S / Strg+E | Projektdatei speichern / Exportieren |

Alle Kürzel zeigt das Programm unter **?** an.

## Grenzen

- Rückwärts abspielen (Reverse), KI-Freistellung ohne Green Screen und Text-zu-Sprache sind nicht enthalten.
- Beim Export wird bei geändertem Tempo die Tonhöhe mit verändert (in der Vorschau bleibt sie erhalten).
- Der bildgenaue Export sucht jedes Bild einzeln im Video; seine Geschwindigkeit hängt vom Rechner ab.
- Projektdateien enthalten keine importierten Medien (nur im Editor erzeugte Standbilder und Soundeffekte).

## Aufbau

| Datei | Inhalt |
|---|---|
| `js/util.js` | Hilfsfunktionen, Dialoge, WAV/SRT, Canvas-Pool |
| `js/store.js` | Datenmodell, Schnittoperationen, Keyframes, Rückgängig, IndexedDB |
| `js/media.js` | Import, Vorschaubilder, Wellenformen, Beat-Erkennung, Soundeffekte |
| `js/render.js` | Compositor: Filter, Effekte, Masken, Chroma Key, Übergänge, Animationen, Text |
| `js/playback.js` | Wiedergabe, Web-Audio-Graph, Audioeffekte, Offline-Mixdown |
| `js/timeline.js` | Zeitleiste mit Drag & Drop, Trimmen, Einrasten, Kontextmenü |
| `js/viewer.js` | Vorschau mit Transformations-Griffen |
| `js/brand.js` | Markenkit: Farben, Schriften, Textstile, Logos, Vorlagen |
| `js/inspector.js` | Eigenschaften-Panel |
| `fonts/` | Markenschriften (SIL Open Font License, Lizenztexte im Ordner) |
| `js/library.js` | Bibliothek: Medien, Audio, Text, Sticker, Effekte, Übergänge, Filter |
| `js/export.js` | WebCodecs-Export, WebM-Muxer, MediaRecorder-Ersatz |
| `js/captions.js` | Untertitel (Whisper, SRT) |
| `js/main.js` | Aktionen, Werkzeugleiste, Tastenkürzel, Projektdateien, Start |
