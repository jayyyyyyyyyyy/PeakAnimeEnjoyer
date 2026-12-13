# Regole di sviluppo — PeakAnimeEnjoyer

Queste regole si applicano a tutto il repository. Mantieni codice, test,
migrazioni e documentazione coerenti con il flusso reale dell'app.

## Prima di modificare

- Leggi la documentazione rilevante in `docs/`, in particolare
  `ARCHITECTURE.md`, `SEASON-LIFECYCLE.md` e `DATABASE.md` per le modifiche a
  stagioni o database.
- Segui il flusso esistente: componenti UI → server actions → logica di dominio
  in `lib/` → Supabase. Non duplicare regole di business nei componenti.
- Non fidarti dei valori inviati dal browser: valida autenticazione,
  appartenenza/ruolo, fase corrente e limiti degli input sul server. Mantieni le
  policy RLS coerenti con i controlli server-side.

## Test obbligatori

- Ogni modifica che cambia comportamento deve aggiungere o aggiornare test
  automatici in `TEST/`. I test sono parte della modifica e devono essere
  versionati su GitHub.
- Copri il comportamento atteso, i casi limite e almeno un caso non valido o di
  regressione quando applicabile. Estrai la logica pura in `lib/` se serve per
  testarla senza dipendenze esterne.
- Prima di consegnare una modifica, esegui `npm test` sull'intera suite e
  correggi ogni regressione introdotta. Esegui inoltre `npm run lint` e
  `npx tsc --noEmit --incremental false` quando la modifica interessa codice
  TypeScript/React.
- Per modifiche a Supabase, autenticazione, RLS o al ciclo del club/stagione,
  esegui anche `npm run test:integration`. Il comando ricrea il database
  Supabase locale con dati fittizi; la CI lo esegue a ogni push e pull request.
- I test devono essere deterministici, senza chiamate a servizi reali, dati
  personali o segreti. Usa fixture finte. I test d'integrazione con Supabase
  devono usare un progetto locale/staging isolato e non dati di produzione.
- Se un controllo non può essere eseguito per un impedimento ambientale,
  dichiaralo chiaramente e non presentare la modifica come verificata.
- Non eseguire l'intera suite a ogni salvataggio del file: esegui test mirati
  durante lo sviluppo e sempre la suite completa prima di considerare conclusa
  la modifica. La CI deve eseguire la suite completa su ogni pull request.

## Database e flusso di stagione

- Ogni modifica allo schema Supabase va accompagnata da una nuova migrazione
  in `supabase/migrations/`; non fare affidamento su modifiche manuali al
  database.
- Mantieni migrazioni, tipi TypeScript, azioni, letture e RLS allineati.
- Le transizioni di stagione devono rispettare la macchina a stati descritta in
  `docs/SEASON-LIFECYCLE.md`; rendi le operazioni ripetibili/idempotenti dove
  possono arrivare richieste duplicate.
- Aggiorna la documentazione quando cambia una decisione, uno schema o un
  flusso utente.

## Sicurezza e qualità

- Non inserire segreti, credenziali, `.env.local`, dati reali o dump del database
  nel repository.
- Non disattivare controlli TypeScript, lint o test per far passare una build.
- Evita `any`; preferisci tipi espliciti e validazione degli input ai confini
  dell'applicazione.
- Rimuovi log di debug e pagine di prova prima di esporre funzionalità in
  produzione.
- Mantieni le modifiche focalizzate e spiega eventuali controlli non eseguiti.

## Comandi di verifica

```bash
npm test
npm run lint
npx tsc --noEmit --incremental false
npm run build
```

Per modifiche a UI o flussi completi, aggiungi verifiche end-to-end quando
l'infrastruttura di test del progetto le supporta.
