# Testning på fysisk iPhone

De automatiska testerna körs i Chromium med iPhone-skärmstorlekar. Följande beror på Safari och iOS och behöver verifieras på en riktig iPhone efter publicering. Testa i appen som öppnats **från hemskärmen**.

## Installation och helskärm

- [ ] *Lägg till på hemskärmen* visar ikonen och namnet "Tidrapport".
- [ ] Appen öppnas i helskärm utan Safaris adressfält.
- [ ] Statusfältet (klocka, batteri) överlappar inte rubriker; flikmenyn ligger ovanför hemindikatorn (safe areas).
- [ ] Introduktionen visas första gången och inte igen efter omstart.

## Offline och lagring

- [ ] Slå på flygplansläge, stäng appen helt (svep bort) och öppna igen – appen startar och visar dina registreringar.
- [ ] Registrera arbete i flygplansläge – det finns kvar efter omstart av telefonen.
- [ ] Publicera en ny version (push till `main`), öppna appen, tryck *Uppdatera* – alla registreringar finns kvar.

## Registrering, tangentbord och diktering

- [ ] Tryck i *Utfört arbete* och använd mikrofonknappen på tangentbordet – dikteringen skrivs in.
- [ ] Sidan zoomar inte in när ett fält får fokus.
- [ ] Datumfältet öppnar iOS datumväljare.
- [ ] Tryck på tiden (t.ex. "8") – sifferknappsatsen visas och "7,5" accepteras.
- [ ] Plus/minus ändrar tiden i steg om 15 minuter.
- [ ] Skriv text, stäng appen utan att spara, öppna igen – texten finns kvar.
- [ ] En hel arbetsdag kan registreras på under 30 sekunder.

## Export och delning

- [ ] *Dela* öppnar iOS delningsmeny med rapporttexten.
- [ ] *Kopiera* – klistra in i Anteckningar.
- [ ] *E-post* öppnar Mail med ämne och rapporttext.
- [ ] *SMS* öppnar Meddelanden med rapporttexten.
- [ ] *PDF* öppnar delningsmenyn med en PDF-fil; å, ä och ö visas rätt.
- [ ] *Excel (CSV)* – spara i Filer och öppna i Excel/Numbers; kolumner, decimalkomma och å/ä/ö ser rätt ut.
- [ ] Efter export frågar appen om rapporten är skickad, men markerar inget själv.

## Säkerhetskopiering

- [ ] *Skapa säkerhetskopia → Spara i Filer → iCloud Drive* sparar en .json-fil.
- [ ] *Återställ från säkerhetskopia* kan välja filen från iCloud Drive.
- [ ] Import av samma fil igen ger "dubbletter hoppades över" och inga dubbla registreringar.
- [ ] Datum för senaste säkerhetskopia visas i Inställningar.

## Påminnelse

- [ ] *Inställningar → Påminn mig kl. 17.00* visar iPhones fråga om notiser.
- [ ] *Skicka en testnotis* visar en notis, även när appen är stängd. Ett tryck på den öppnar Tidrapport.
- [ ] Notisen kommer kl. 17.00 en arbetsdag, men inte en helg eller röd dag.
- [ ] Efter avstängning kommer ingen notis.

## Utseende

- [ ] Ljust, mörkt och automatiskt tema (följer iOS-inställningen).
- [ ] Layouten ser bra ut på både mindre (SE/mini) och större (Pro Max) modeller.
- [ ] Ark (t.ex. redigering) glider upp mjukt och stängs med krysset.
