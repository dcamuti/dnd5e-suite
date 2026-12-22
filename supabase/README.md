# Account e campagne condivise: il server

La parte del progetto che vive su [Supabase](https://supabase.com), piano gratuito. Per ora solo le fondamenta (M0): la suite pubblicata non la usa ancora.

| Percorso | Cosa contiene |
| --- | --- |
| `migrations/` | tabelle, permessi e regole di accesso, ricreabili da zero |
| `tests/database/` | prove di chi vede e chi modifica cosa: girano su GitHub a ogni push (lavoro `database`) |
| `config.toml` | configurazione per le prove in locale e in CI, senza chiavi |

## Come sono divisi i dati

| Tabella | Chi legge | Chi scrive |
| --- | --- | --- |
| `profili` | l'interessato e chi gioca con lui | l'interessato |
| `campagne` | proprietario e partecipanti | proprietario |
| `membri` | chi partecipa | nessuno dalla pagina: si entra con un invito (M5); si può uscire o essere tolti |
| `elementi` | solo il master | solo il master |
| `schede` | il master e il giocatore a cui è assegnata | gli stessi; solo il master la assegna o la elimina |
| `pubblicati` | chi partecipa | solo il master |
| `personali` | l'interessato | l'interessato |

- I segreti del master stanno in `elementi` e non raggiungono mai i giocatori: in `pubblicati` va una copia già ripulita.
- Una modifica dichiara la versione da cui parte (`versione=eq.N`): se intanto è cambiata non sovrascrive nulla, e il conflitto si gestisce.
- Le cancellazioni restano come segno (`eliminato`), altrimenti l'elemento ricomparirebbe da un altro dispositivo.

## Chiavi

Il repository è pubblico. Nelle pagine può stare solo la chiave **pubblica** (`sb_publishable_…`): da sola non apre nulla. Chiave segreta (`sb_secret_…`), password del database e segreti di Google e Discord restano nei pannelli dei servizi e in un gestore di password. `node tools/check-segreti.js` controlla che non finiscano qui.

## Preparare un progetto

Non collegare metodi di pagamento: tutto rientra nei piani gratuiti. I nomi delle voci nei pannelli possono cambiare.

### 1. Supabase
1. Crea un account su [supabase.com/dashboard](https://supabase.com/dashboard) e un'organizzazione con piano **Free**.
2. Crea un progetto: nome `antro-prova`, regione **Central EU (Frankfurt)**. Conserva la password del database in un gestore di password.
3. **SQL Editor**: incolla tutto il contenuto di `migrations/20261222220157_base.sql` ed eseguilo, una volta sola.
4. **Authentication → URL Configuration → Site URL**: `https://dcamuti.github.io/dnd5e-suite/`. L'app non richiede altri indirizzi: il ritorno su `127.0.0.1` è sempre ammesso.
5. **Authentication → Sign In / Providers**: disattiva **Email**. Apri **Google** e **Discord** e copia il **Callback URL**, che serve qui sotto.

### 2. Discord
1. Su [discord.com/developers](https://discord.com/developers): **New Application**, nome `Antro del Master`.
2. **OAuth2 → Redirects → Add Redirect**: incolla il Callback URL e salva.
3. Copia **Client ID** e **Client Secret** nella pagina Discord di Supabase, attiva e salva.

### 3. Google
1. Su [console.cloud.google.com](https://console.cloud.google.com) crea un progetto, poi apri [Google Auth Platform](https://console.cloud.google.com/auth/overview) e registra l'app: nome `Antro del Master`, pubblico **External**.
2. **Data Access**: solo `openid`, `userinfo.email` e `userinfo.profile`.
3. **Clients → Create client → Web application**. Origine JavaScript: `https://dcamuti.github.io`. Indirizzo di reindirizzamento: il Callback URL.
4. Copia **Client ID** e **Client Secret** nella pagina Google di Supabase, attiva e salva.
5. **Audience**: aggiungi il tuo indirizzo fra gli utenti di prova. **Publish app** solo quando entreranno altre persone.

### 4. Prova
Servono l'indirizzo del progetto (`https://….supabase.co`) e la chiave pubblica (`sb_publishable_…`), dal pulsante **Connect** del progetto: vanno in `prova-accesso/index.html`. Poi si apre `/prova-accesso/` sul sito, oppure l'app chiusa e riavviata con `--prova-accesso`. La pagina prova accesso, rinnovo, database e uscita con entrambi i servizi. Si toglie quando ci sarà l'accesso vero (M2).
