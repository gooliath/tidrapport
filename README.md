# Tidrapport

En snabb och snygg tidrapporteringsapp för hantverkare, byggd som en installerbar webbapp (PWA) optimerad för iPhone.

- Registrera en arbetsdag på under 30 sekunder – datum, arbetsplats, beskrivning, tid, valfri parkeringskostnad och anteckning.
- Kalender med svenska ISO-veckonummer, dagssummor och markering av arbetsdagar som saknar registrering.
- Projektregister med kund, adress, färg, totaltid och arkivering.
- Export som text, PDF och CSV för svensk Excel. Dela via iPhones delningsmeny, e-post eller SMS.
- Rapporteringsstatus: markera vad som skickats, se ej rapporterade timmar och vad som ändrats efter rapport.
- Import från iPhones kalender (.ics) med förhandsgranskning: titel blir arbetsplats, anteckningar blir beskrivning och "8tim" i anteckningarna blir arbetstid.
- Säkerhetskopior som JSON-fil som kan sparas i Filer/iCloud Drive, med validering och dubblettskydd vid import.
- Fungerar helt offline. Ingen server, ingen inloggning, inga kostnader. All data finns i IndexedDB på telefonen.

## Installera på iPhone

1. Öppna appens adress i **Safari** (t.ex. `https://<ditt-användarnamn>.github.io/tidrapport/`).
2. Tryck på **Dela** (fyrkanten med pil uppåt).
3. Välj **Lägg till på hemskärmen** och tryck **Lägg till**.
4. Öppna Tidrapport från hemskärmen. Appen öppnas i helskärm och fungerar därefter utan internet.

> Använd alltid ikonen på hemskärmen. Data som sparas i den installerade appen är skild från data i en vanlig Safari-flik.

### Skydda dina data

- Skapa en säkerhetskopia regelbundet: **Inställningar → Skapa säkerhetskopia → Spara i Filer → iCloud Drive**. Appen påminner när det är dags.
- Avinstallera inte appen från hemskärmen och rensa inte webbplatsdata för sidan i iOS-inställningarna – då raderas den lokala databasen.
- Vid byte av telefon: installera appen på nya telefonen och välj **Återställ från säkerhetskopia**.

## Publicera på GitHub Pages (kostnadsfritt)

Repot innehåller ett färdigt arbetsflöde (`.github/workflows/deploy.yml`) som kör alla tester och publicerar appen vid varje push till `main`.

1. Gör repot **publikt** (Settings → General → Danger Zone → Change visibility). GitHub Pages är gratis för publika repon; för privata repon krävs ett betalt GitHub-konto.
2. Gå till **Settings → Pages** och välj **Source: GitHub Actions**.
3. Pusha till `main` (eller kör arbetsflödet manuellt under **Actions → Testa och publicera → Run workflow**).
4. Appen publiceras på `https://<användarnamn>.github.io/<repo-namn>/`.

Byggsteget sätter `BASE_PATH` till `/<repo-namn>/` automatiskt, så repot kan heta vad som helst.

## Utveckling

Kräver Node.js 22.

```bash
npm install
npm run dev          # utvecklingsserver
npm run build        # produktionsbygge till dist/
npm run preview      # förhandsgranska bygget (med service worker)
npm run typecheck    # TypeScript
npm test             # enhetstester (Vitest)
npm run test:e2e     # webbläsartester (Playwright) i iPhone SE, 15 och 15 Pro Max
npm run icons        # generera om appikonerna från SVG-källan
npm run splash       # generera om iPhones startbilder
```

Första gången webbläsartesterna körs: `npx playwright install chromium`. Har du redan Chrome installerat kan du i stället köra `PW_EXECUTABLE=/sökväg/till/chrome npm run test:e2e`.

### Struktur

```
src/
  db/          IndexedDB: schema, migreringar och transaktioner
  lib/         Ren logik: datum/veckor, tid i minuter, rapport, CSV, PDF, säkerhetskopior, delning
  state/       Applikationstillstånd och automatiskt sparade formulärutkast
  components/  Formulär, listor, ark, tidväljare, ikoner
  views/       Idag, Kalender, Projekt, Exportera, Inställningar, introduktion
tests/
  unit/        Vitest: logik, databas, lagring, säkerhetskopior
  e2e/         Playwright: hela flöden i mobil vy, offline, export
docs/
  iphone-testning.md  Checklista för test på fysisk iPhone
```

### Tekniska beslut

- **Tid lagras som heltalsminuter och belopp som ören** och formateras först vid visning (`7,5 timmar`, `45,50 kr`), så summor blir alltid exakta.
- **Datum lagras som lokala `ÅÅÅÅ-MM-DD`-strängar.** Veckor följer ISO 8601 och börjar på måndag.
- **Databasen versionshanteras** (`DB_VERSION` i `src/db/db.ts`). Migreringar får bara lägga till och omvandla – aldrig radera. Service workern hanterar enbart appens filer och rör aldrig IndexedDB, så en uppdatering kan inte radera tidrapporter.
- **Uppdateringar** installeras först när du trycker på *Uppdatera* i banderollen, så ett formulär du håller på med avbryts aldrig.
- **Säkerhetskopians format är versionerat** (`format` och `schemaVersion`). Äldre format uppgraderas vid import och nyare format avvisas med ett tydligt meddelande.
- **Export markeras aldrig automatiskt som rapporterad.** Efter export frågar appen, och du bekräftar själv.
- **PDF genereras lokalt** med jsPDF. Modulen laddas i förväg på exportsidan så att delningsmenyn öppnas direkt vid tryck, vilket Safari kräver.

## Licens

Privat projekt.
