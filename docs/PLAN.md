# Piano di sviluppo

Sequenziamento delle feature di [ROADMAP.md](./ROADMAP.md) ottimizzato per
**costo marginale**: ogni fase costruisce il substrato che rende le successive
piccole. Le criticità sono in [AUDIT-2026-07-27.md](./AUDIT-2026-07-27.md).

## Il criterio di ordinamento

Le "Future ideas" della roadmap sembrano sei temi indipendenti. Non lo sono:
condividono tre substrati.

```
                    ┌─ Achievements (0.8)
  AGGREGATI REVIEW ─┼─ Richer Hall of Fame
                    └─ Profiles & taste
                                              ┌─ Deadline reminders
  TABELLA NOTIFICHE ──────────────────────────┼─ Push / email / Discord
                                              └─ Centro notifiche read/unread
                    ┌─ Stagioni multiple / programmate
  READ PATH ────────┼─ Club pubblici + onboarding
                    └─ Achievements cross-club
```

**Achievements, Richer Hall of Fame e Profiles consumano tutti lo stesso dato**:
statistiche aggregate delle review per stagione e per membro. Implementarli in
ordine di roadmap (0.8 → HoF → profili) significa scrivere tre volte la stessa
aggregazione e caricare tre volte lo stesso set di review a ogni pagina. Scritto
una volta uno strato di aggregazione, le tre feature diventano lavoro di
presentazione.

Da qui l'ordine: **stabilizzare → collegare ciò che esiste già → costruire i tre
substrati → fare le feature**. Le fasi 0-2 non aggiungono funzionalità nuove, ma
senza di esse ogni fase successiva costa il doppio.

Le stime sono in giornate-uomo per uno sviluppatore.

---

## Fase 0 — Stabilizzazione · ~4 gg · bloccante per tutto

Nessuna feature nuova. È il prerequisito perché il progetto sia riproducibile,
testabile e non regredisca. Copre già la voce di roadmap
*"Reconcile the challenge model"*.

| # | Intervento | Rif. audit | gg |
| --- | --- | --- | --- |
| 0.1 | Rigenerare `pnpm-lock.yaml`, eliminare `package-lock.json`, fissare `packageManager` | 1 | 0,2 |
| 0.2 | **Migrazione di riconciliazione `season_challenges`** sul modello winner: `winner_user_id`, `method`, `notes`, unique su `season_id`; drop delle colonne giver/receiver | 2, 17 | 1 |
| 0.3 | **Riscrivere le policy RLS di `interest_votes`**: rimuovere la dipendenza da `receiver_user_id`, allineare gli stati ammessi (`INTEREST_VOTING` + `ACTIVE`) a quelli dell'action | 3 | 0,5 |
| 0.4 | Migrazione baseline delle tabelle pre-migrazioni (`profiles`, `clubs`, `club_members`, `seasons`, `anime`, `anime_proposals`, `episode_progress`) con RLS e indici, dump dallo schema reale | 2, 16 | 1 |
| 0.5 | `middleware.ts` per il refresh sessione Supabase | 4 | 0,3 |
| 0.6 | Eliminare `/test-proposal`, `/test-winner`, `/create-season`, `/dashboard` e `app/actions/challenge-winner.ts` | 5 | 0,1 |
| 0.7 | `finishSeason`/`startChallenge`: gestire l'errore sulla query membri; `canFinishSeason` ritorna `false` su lista vuota | 6 | 0,2 |
| 0.8 | Rimuovere `ignoreBuildErrors`, azzerare gli errori di lint, eliminare i `console.log` con dati utente | 11, 12, 21 | 0,5 |
| 0.9 | Repo hygiene: `.zip`, `elenco*.txt`, `tsbuildinfo` fuori dal repo; unificare `docs/features` ↔ `docs/FEATURES`; rimuovere i duplicati (login-experience, auth-layout, use-toast, `lib/supabase.ts`) | 24-26 | 0,3 |

**Definition of done:** da un clone pulito, `pnpm install --frozen-lockfile &&
pnpm lint && pnpm build` passa, e un DB Supabase vuoto ricostruito dalle sole
migrazioni completa un giro di stagione PROPOSAL → FINISHED.

Il DoD è verificabile: è il primo test di integrazione del progetto.

---

## Fase 1 — Sicurezza e chiusura del debito UI · ~4 gg

Due filoni indipendenti, eseguibili in parallelo.

### 1A — Guardie server-side · ~2 gg

Il principio "never trust the frontend" di `ARCHITECTURE.md` va reso vero.

- **Helper condiviso** `lib/auth/require-membership.ts`:
  `requireMembership(seasonId | clubId, { role?: "OWNER" })` → restituisce
  `{ user, season, membership }` o solleva. Sostituisce le 6 ripetizioni di
  auth → season → membership già presenti nelle action e chiude in un colpo
  solo tutte le mancanze del punto 7 dell'audit.
- Applicarlo a `createSeason` (con `role: "OWNER"`), `submitProposal`,
  `getSeasonProposals`, `updateEpisodeProgress`, `submitInterestVote`,
  `getSeasonHistory`, `getSeasonDetail`.
- `updateEpisodeProgress`: validare intero, `0 ≤ n ≤ anime.episodes`, stagione
  `ACTIVE` (punto 8).
- `createClub`: normalizzare e validare lo slug, messaggi d'errore leggibili
  (punto 20).

Questo helper è anche il prerequisito naturale della Fase 5 (club pubblici),
dove le regole di visibilità si complicano.

### 1B — Collegare le feature già scritte · ~2 gg

Tre feature sono ✅ in roadmap ma invisibili all'utente. È il ROI più alto del
piano: il codice esiste già.

- **Reveal (0.4)**: montare `RevealScreen` / `SeasonResultsCard` per
  `season.status === "FINISHED"` quando le review sono rivelate, al posto di
  `EmptySeasonCard` (`season-status-card.tsx:111`). Oggi il momento clou del
  prodotto — la rivelazione dei voti — non ha una schermata.
- **Notifiche (0.7)**: rendere `NotificationList` in `HomeScreen` usando
  `appNotifications`, già calcolato e già passato come prop.
- **Tab Season**: sostituire il mock hardcoded (Frieren/Marco/8.7) con i dati
  reali della stagione, oppure rimuovere il tab finché non c'è contenuto.
  Mostrare dati finti in un'app di produzione è peggio che non mostrare nulla.
- **Ricerca anime**: rimuovere `.slice(0, 3)`
  (`anime-proposal-form.tsx:155`) — una riga che riabilita la ricerca (punto 9).
- `error.tsx` / `loading.tsx` / `not-found.tsx`; sostituire gli `alert()` con
  `sonner`, già in dipendenze (punto 19).
- Correggere il link a `/register` (punto 22) e riabilitare lo zoom (punto 23).

---

## Fase 2 — Substrati · ~7 gg

Le tre fondamenta su cui poggiano tutte le feature successive. È la fase che
determina il costo di tutto il resto.

### 2A — Rifattorizzare il read path · ~3 gg · abilita ogni feature futura

Da fare **prima** di aggiungere aggregati, non dopo: ogni feature delle fasi
3-5 aggiunge dati a `getClubContext`, e su una cascata sequenziale ogni
aggiunta è un round-trip in più in serie (punto 13).

- Spezzare `getClubContext` in funzioni per-tab: `getHomeContext`,
  `getHallOfFameContext`, `getProfileContext`. Il tab Home smette di pagare
  Hall of Fame e Profile Stats.
- Parallelizzare con `Promise.all` i gruppi indipendenti.
- Spostare il calcolo Hall of Fame **dopo** il controllo di membership.
- Convertire i tab in Server Component con `Suspense` invece di un unico
  client component che riceve tutto per props: i tab non aperti non vengono
  nemmeno interrogati.
- Sostituire il polling a 20 s con Supabase Realtime su `episode_progress`
  (punto 14).
- `next/image` + `images.remotePatterns` per le cover AniList (punto 15).

**Risultato atteso:** TTFB del tab Home da ~18 query sequenziali a ~5 query in
2 ondate parallele.

### 2B — Strato di aggregazione statistiche · ~2 gg · abilita la Fase 3

Il substrato condiviso da Achievements, Richer Hall of Fame e Profiles.

- `lib/stats/` — funzioni pure sopra un set di review: media, mediana,
  deviazione standard (per "most divisive" e "most consistent"), min/max,
  scarto del singolo membro dalla media del club (per "most generous / most
  critical").
- Vista `season_stats` (materialized view o tabella aggiornata al reveal) con
  una riga per stagione conclusa: medie per categoria, conteggio review,
  deviazione. Le classifiche Hall of Fame smettono di ricaricare tutte le
  review a ogni pagina.
- `season_member_stats`: una riga per (stagione, membro) — è il dato che serve
  ai badge di club, ai profili e ai trend.

Con questo, ogni voce delle sezioni "Achievements", "Richer Hall of Fame" e
"Profiles & taste" della roadmap diventa una `select` più un componente.

### 2C — Suite di test · ~2 gg · rete di sicurezza per le fasi 3-5

Vitest sulle funzioni pure di `lib/`, che sono già scritte per essere testabili:
`canFinishSeason` (incluso il caso lista vuota del punto 6),
`buildHallOfFameRankings`, `buildProfileStats`, `buildNotifications`,
`getMemberStatus`, più il nuovo `lib/stats/`.

Va qui, non alla fine: la Fase 2B riscrive il calcolo degli aggregati e la
Fase 3 lo estende. Senza test, ogni feature successiva è una regressione
potenziale silenziosa su dati che nessuno ricontrolla a mano.

---

## Fase 3 — Feature basate sugli aggregati · ~6 gg

Tre voci di roadmap, un substrato. Il grosso è già fatto nella Fase 2B.

### 3A — Achievements & recognition (0.8) · ~2,5 gg

- Badge di club: Best Reviewer, Most Generous / Most Critical Reviewer, Best
  Scout — tutti derivabili da `season_member_stats`.
- Streak e milestone (stagioni completate, episodi guardati insieme):
  richiedono `episode_progress` storico, già presente.
- Estendere `ProfileBadge` in `lib/types/club.ts`, che ha già la forma giusta.

### 3B — Richer Hall of Fame · ~2 gg

Tutte le voci di roadmap sono già calcolate in 2B:

| Voce roadmap | Fonte |
| --- | --- |
| Highest / lowest rated | `season_stats.overall` |
| Most divisive | deviazione standard massima |
| Most consistent | deviazione standard minima |
| Longest anime watched | `anime.episodes` |
| Highest emotional impact | `season_stats.emotional_impact` |
| Club average over time | serie temporale su `season_stats` |
| Per-category trends | idem, per categoria |

Recharts è già in dipendenze e mai usato: i grafici dei trend sono il suo
impiego naturale.

### 3C — Profiles & taste · ~1,5 gg

- **Genere:** la roadmap segna "needs genres on `anime`", ma
  `app/actions/anime.ts:42` **salva già** `genres` da AniList. Il blocco è solo
  sui record storici: serve un backfill una tantum, non uno schema change.
  Superata questa nota, l'analisi per genere è immediata.
- Cronologia di visione dal set aggregato.
- Editing profilo (avatar, bio): l'unica voce che richiede lavoro nuovo —
  colonne su `profiles` + Supabase Storage per l'avatar.

Gli *"advanced, cross-club achievements"* restano fuori: dipendono dalla Fase 5.

---

## Fase 4 — Notifiche e review approfondite · ~7 gg

Due filoni indipendenti, parallelizzabili.

### 4A — Notifiche persistenti · ~4 gg

`DECISIONS.md` documenta la scelta di notifiche derivate, valida "finché non
serve read/unread". La roadmap chiede esattamente read/unread: è il momento di
rovesciare la decisione (nuova voce in `DECISIONS.md`).

1. **Tabella `notifications`** (~1,5 gg) — `user_id`, `club_id`, `type`,
   `payload`, `read_at`, RLS own-row. `buildNotifications` diventa il produttore
   che scrive invece di derivare. Prerequisito degli altri due punti.
2. **Deadline reminders** (~1 g) — cron Supabase su `seasons.deadline`, che
   oggi è popolato da `configureSeason` e mai letto.
3. **Push / email / Discord** (~1,5 gg) — consumatori della tabella. Il webhook
   Discord è il più economico e probabilmente il più desiderato dal target.

### 4B — Deeper reviews · ~3 gg

- **Spoiler tag** (~0,5 gg): colonna booleana su `final_reviews` + blur nella
  UI. Piccolo e molto visibile.
- **Like / commenti sulle review rivelate** (~2 gg): tabella
  `review_reactions`, RLS che consente le reazioni solo su review con
  `revealed = true`. Prima vera feature sociale post-reveal.
- **Sintesi AI dell'opinione del club** (~0,5 gg): una chiamata alla Claude API
  al momento del reveal, risultato salvato su `seasons` (non generato a ogni
  render). Da valutare per ultimo: è l'unica voce che introduce un costo
  ricorrente e una dipendenza esterna.

---

## Fase 5 — Scala e prodotto · ~10 gg

Le voci più invasive, in fondo perché toccano invarianti che tutto il resto
assume.

### 5A — Club pubblici e onboarding · ~4 gg

Flag `visibility` su `clubs`, directory dei club, flusso di richiesta di
adesione. Le regole di visibilità si moltiplicano: fattibile solo con l'helper
`requireMembership` della Fase 1A e le RLS ordinate della Fase 0.

### 5B — Stagioni multiple o programmate · ~4 gg

L'intervento più profondo: rimuove l'invariante "al massimo una stagione non
FINISHED" su cui poggiano `createSeason`, `clubs.current_season_id` e la logica
a stagione singola di `getClubContext`. Va dopo il refactor del read path (2A),
altrimenti è da rifare.

### 5C — Formati di challenge più ricchi · ~2 gg

Il modello dati è già stato riconciliato in Fase 0.2: qui si aggiungono solo i
formati (votazione, torneo, estrazione pesata).

---

## Riepilogo

| Fase | Contenuto | gg | Sblocca |
| --- | --- | --- | --- |
| 0 | Stabilizzazione + riconciliazione schema | 4 | tutto |
| 1A | Guardie server-side | 2 | Fase 5A |
| 1B | Collegare reveal / notifiche / tab Season | 2 | — |
| 2A | Refactor read path | 3 | ogni feature |
| 2B | Strato aggregazione statistiche | 2 | Fase 3 |
| 2C | Suite di test | 2 | rete per 3-5 |
| 3 | Achievements + Richer HoF + Profiles | 6 | — |
| 4A | Notifiche persistenti + reminder + integrazioni | 4 | — |
| 4B | Spoiler, like/commenti, sintesi AI | 3 | — |
| 5 | Club pubblici, stagioni multiple, challenge | 10 | — |
| | **Totale** | **~38 gg** | |

Con 1A‖1B e 4A‖4B in parallelo, il percorso critico scende a **~34 giorni**.

Milestone di rilascio suggerite:

- **0.9 — Stabile** (fasi 0-1, ~8 gg): stessa superficie funzionale di oggi, ma
  riproducibile, sicura e con le feature già scritte finalmente visibili.
- **0.10 — Veloce** (fase 2, ~7 gg): nessuna feature nuova, base pronta.
- **0.11 — Achievements** (fase 3, ~6 gg): la 0.8 originale, allargata.
- **0.12 — Sociale** (fase 4, ~7 gg).
- **1.0 — Public beta** (fase 5, ~10 gg): club pubblici e onboarding, che è
  ciò che una beta pubblica richiede davvero.
