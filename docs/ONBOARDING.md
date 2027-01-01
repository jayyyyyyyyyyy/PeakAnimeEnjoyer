# Onboarding collaboratori

Questa guida è scritta per l'assistente IA (Claude Code, Codex, Cursor...) di chi
entra nel progetto. Aiuta la persona a preparare il PC, a capire il progetto e a
lavorare con le stesse regole degli altri.

**Per l'IA:** procedi un passo alla volta, controlla che ogni passo sia riuscito
prima del successivo e spiega in parole semplici. Chiedi conferma prima di
installare programmi, fare push o aprire pull request.

## 1. Cos'è il progetto

PeakAnimeEnjoyer è un'app web dove gruppi di amici scelgono, guardano e
recensiscono anime insieme. Ogni club gioca una "stagione" alla volta: proposte,
sfida, voto di interesse, visione, recensioni, classifica finale.

Tecnologie: Next.js 16, React 19, TypeScript, Tailwind CSS 4, Supabase
(database e login). L'app online è su Vercel.

## 2. Cosa installare

| Programma | Note |
| --- | --- |
| Git | |
| Node.js 22 | versione 22.13 o successiva della serie 22 |
| npm 10.9.9 | `npm install --global npm@10.9.9` |
| Docker Desktop | deve essere **aperto**: serve per il database locale |

Serve anche un account GitHub che abbia accettato l'invito al repository.
Non servono account Supabase o Vercel.

## 3. Scaricare il progetto

```bash
git clone https://github.com/jayyyyyyyyyyy/PeakAnimeEnjoyer.git
cd PeakAnimeEnjoyer
npm ci
npm test
```

Usa `npm ci`, non `npm install`, e non usare yarn, pnpm o bun.
Se `npm test` passa, l'installazione è a posto.

## 4. Avviare l'app con un database locale

Ognuno usa un database finto sul proprio PC. **Le chiavi di produzione non
servono e non vanno chieste.**

1. Con Docker Desktop aperto, avvia il database locale ed esegui i test
   d'integrazione. La prima volta scarica parecchio:

   ```bash
   npm run test:integration
   ```

2. Leggi indirizzo e chiavi locali. Le due variabili sono necessarie: senza, il
   comando non mostra le chiavi.

   PowerShell:

   ```powershell
   $env:SUPABASE_EXPERIMENTAL_STACK_ENABLED = "1"
   $env:SUPABASE_DB_PORT = "54330"
   npx supabase --experimental status --output-format json
   ```

   macOS, Linux o Git Bash:

   ```bash
   export SUPABASE_EXPERIMENTAL_STACK_ENABLED=1 SUPABASE_DB_PORT=54330
   npx supabase --experimental status --output-format json
   ```

3. Crea `.env.local` nella cartella principale, con i valori trovati sotto `env`:

   ```bash
   NEXT_PUBLIC_SUPABASE_URL=       # API_URL
   NEXT_PUBLIC_SUPABASE_ANON_KEY=  # ANON_KEY
   SUPABASE_SERVICE_ROLE_KEY=      # SERVICE_ROLE_KEY
   ```

4. Avvia l'app con `npm run dev`, apri <http://localhost:3000> e registra un
   account con email e password inventate.

Da sapere:

- `npm run test:integration` **cancella e ricrea** il database locale: gli
  account di prova vanno registrati di nuovo.
- Il database locale è legato al branch. Se dopo un cambio di branch `status`
  risponde "No managed stack exists", ripeti i passi 1-3.
- Senza le chiavi VAPID l'app funziona, ma le notifiche push sono nascoste.

## 5. Cosa leggere prima di scrivere codice

1. [`AGENTS.md`](../AGENTS.md): regole **obbligatorie** per persone e IA. Se il
   tuo strumento non lo carica da solo, leggilo a inizio sessione.
2. [`ARCHITECTURE.md`](./ARCHITECTURE.md): com'è organizzato il codice.
3. [`DEVELOPMENT.md`](./DEVELOPMENT.md): convenzioni e come aggiungere una
   funzionalità.
4. [`SEASON-LIFECYCLE.md`](./SEASON-LIFECYCLE.md) e
   [`DATABASE.md`](./DATABASE.md): prima di toccare stagioni o database.
5. [`ROADMAP.md`](./ROADMAP.md): cosa è fatto e cosa manca.

In breve: i componenti mostrano i dati, le regole stanno in `lib/`, le scritture
passano da `app/actions/` e il server ricontrolla sempre tutto.

## 6. Come lavoriamo con Git

`main` è la versione buona: **nessuno ci fa push diretto**. Si usa un branch per
ogni modifica, non un branch fisso per persona.

### Iniziare

Di' agli altri su cosa lavori, poi:

```bash
git switch main
git pull
git switch -c nome/cosa-fai
```

Esempi di nome: `marco/fix-login`, `sara/club-search`.

### Commit

Piccoli, uno per ogni cosa, in inglese, nel formato `tipo(area): cosa cambia`:

```
feat(club): show member avatars
fix(season): keep the deadline after a refresh
docs: explain local setup
```

Tipi: `feat`, `fix`, `refactor`, `perf`, `test`, `docs`, `chore`.

Prima di ogni commit guarda `git status` e aggiungi solo i file della tua
modifica, non `git add .`. Se `next-env.d.ts` cambia da solo, lascialo fuori.

### Prima della pull request

Allineati a `main`:

```bash
git fetch origin
git merge origin/main
```

Poi esegui i controlli:

```bash
npm test
npm run lint
npx tsc --noEmit --incremental false
npm run build
```

Aggiungi `npm run test:integration` se hai toccato database, login, permessi o
il flusso di club e stagioni. Ogni modifica di comportamento richiede un test in
`TEST/`.

### Pull request

```bash
git push -u origin nome/cosa-fai
```

1. Apri la pull request verso `main`: cosa cambia, perché, come l'hai provato.
2. Aspetta che i controlli automatici di GitHub siano verdi.
3. Falla guardare a un altro del gruppo.
4. Uniscila e cancella il branch. Per la modifica successiva riparti da `main`.

In caso di conflitti, non scegliere a caso una versione: capisci cosa voleva fare
l'altra persona e, nel dubbio, chiediglielo.

## 7. Cosa non fare

- Push su `main` o `git push --force` su branch usati da altri.
- Mettere nel repository chiavi, password, `.env` o dati veri. Il repository è
  **pubblico**: tutto ciò che viene pushato è visibile a chiunque.
- Collegarsi al database di produzione o lanciare `npx supabase db push`: le
  migrazioni online le applica solo il proprietario del repository.
- Modificare una migrazione già unita a `main`: se ne crea una nuova.
- Lavorare in due sulle migrazioni senza essersi avvisati.
- Disattivare test, lint o TypeScript per far passare i controlli.

## 8. Pronti a iniziare

- [ ] `npm test` passa
- [ ] `npm run test:integration` passa
- [ ] L'app si apre in locale e riesci a registrarti
- [ ] Hai letto `AGENTS.md`
- [ ] Hai concordato con il gruppo la prima modifica
- [ ] Sei su un branch tuo, non su `main`
