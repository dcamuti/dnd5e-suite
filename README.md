# Suite D&D 5E

Strumenti web per il Dungeon Master di D&D 5E, pubblicati su GitHub Pages:
https://dcamuti.github.io/dnd5e-suite/

| Cartella | Tool |
|---|---|
| `characters/` | Schede PG |
| `npcs/` | Generatore NPC |
| `encounters/` | Generatore incontri e tracker di combattimento |
| `world/` | Generatore del mondo |
| `journal/` | Diario di campagna |
| `puzzles/` | Enigmi e rompicapi |
| `maps/` | Editor di mappe di battaglia |

Ogni tool è un singolo `index.html` autonomo. I tool condividono i dati tramite il localStorage del browser (stessa origine) e si collegano fra loro con percorsi relativi, quindi funzionano sia online sia aprendo il repository in locale.

Questo repository unifica i precedenti repo `dnd5e-tool-*`, di cui conserva la storia.

## Contenuti generati modificabili

NPC, Mondo (insediamenti, locande, rovine, viaggi, eventi), incontri salvati ed enigmi si possono ritoccare dopo averli generati, con **✏ Modifica** e **✓ Fatto** per tornare alla lettura.

- **NPC**: ogni sezione del dossier diventa un campo dentro la sua frase; c'è uno spazio *Note del master*. Il 🎲 su una sezione ritoccata chiede conferma; **Rigenera tutto** conserva le sezioni ritoccate.
- **Mondo**: nome e paragrafi si riscrivono sul posto, più le *Note del master*; rigenerare un risultato ritoccato chiede conferma. Salvare un elemento già salvato lo aggiorna invece di duplicarlo.
- **Incontri**: nome e note dell'incontro; uno riaperto dall'Archivio si aggiorna con «Salva».
- **Enigmi**: il testo si riscrive direttamente sulla pergamena (titolo, testo per i giocatori, soluzione e indizi); quanto scritto viene ripulito da script e attributi attivi prima di essere salvato.

Salvando, la voce collegata nel Diario si aggiorna; le note scritte nel Diario restano.

## Cornice e aspetto

Tutte le pagine hanno la stessa cornice, in stile «cuoio e oro» con la pergamena per i contenuti (schede, dossier, handout):
- **barra globale** in alto: Antro del Master (porta alla Home), la campagna con il suo profilo (tono, ambiente, magia: si cambiano dal suo menu e orientano i generatori), gli strumenti, la ricerca e il menu Dati. Sul telefono gli strumenti vanno in una barra in basso (Schede PG, Incontri, Mappe, Diario e «Altro», che apre NPC, Mondo, Enigmi, la campagna, la ricerca e i Dati);
- **riga dello strumento**: titolo, una riga di descrizione e le azioni, con una sola azione principale in oro;
- **pulsanti**: oro per l'azione principale, ottone per le altre, rosso solo per combattimento e pericolo; ciò che è selezionato è evidenziato in oro;
- **caratteri**: Cinzel per titoli, pulsanti e schede, Alegreya per il testo (inclusi in `fonts/`, licenza SIL OFL);
- le descrizioni dei pannelli stanno su una riga, con ⓘ per leggerle intere; nei titoli e nelle schede non ci sono emoji.

La Home mostra la campagna in corso e «Riprendi da dove eri» (combattimento in corso, ultima mappa, ultima sessione del Diario). Codice: `common/barra.html` (barra, blocco HTML comune), `common/stile-cornice.css`, `common/cornice.js`.

**Scheda del personaggio.** Sugli schermi larghi la scheda a schermo ha la stessa impaginazione della stampa (Scheda del personaggio, Dettagli, Incantesimi, Grimorio), su pergamena, con in fondo il profilo di combattimento; in modalità Gioco PF, dadi vita, tiri salvezza contro morte, risorse e slot si segnano direttamente sulle pagine e i tiri partono con un clic. La pagina Dettagli (età, aspetto, storia, alleati, tesoro), i punti esperienza e le monete si compilano a schermo, si salvano con il PG e finiscono nel PDF. Sul telefono resta la scheda a sezioni.

## Vista giocatori (Mappe)

Dalle Mappe, «📺 Apri vista giocatori» apre una seconda finestra per la TV o un secondo schermo, aggiornata in tempo reale. Nel pannello «Cosa vedono i giocatori» il master può mettere lo schermo nero (con una scritta, tasto N per alternarlo) o mostrare a tutto schermo un handout: un enigma salvato (solo la versione per i giocatori), un'immagine della libreria o un testo scritto al momento. «Torna alla mappa» li toglie; una riga indica cosa stanno vedendo i giocatori. Lo stato non si salva nella mappa e una vista giocatori riaperta riprende quello che si sta mostrando. «Tieni la TV su questa mappa» (dalla 2.4.2) ferma la vista giocatori sulla mappa aperta: le altre mappe che si aprono o si modificano non vanno sulla TV, finché non si toglie la spunta (vale per la finestra del master aperta). Dagli Enigmi, «Invia alla vista giocatori» manda l'enigma corrente alla stessa finestra (serve la finestra delle Mappe aperta); l'enigma è disegnato dagli Enigmi stessi in modalità TV (`puzzles/index.html#tv=…`).

## App per Windows: Antro del Master

La suite esiste anche come app per Windows 10 e 11, «Antro del Master», costruita con [Tauri](https://tauri.app): gli stessi file del sito in una finestra nativa, senza bisogno di connessione. Il sito su GitHub Pages resta com'è.

- Scaricare l'app: pagina **Releases** del repository, file `.exe`. Si installa per l'utente corrente, senza permessi di amministratore. L'app non è firmata: al primo avvio Windows può mostrare «PC protetto da Windows» → «Ulteriori informazioni» → «Esegui comunque».
- Dati: l'app ha un archivio suo, separato dal browser. Per portarli: «Backup suite» nel sito, «Ripristina backup» nell'app (e viceversa).
- Cartella dei dati (menu Dati, o la domanda al primo avvio): l'app tiene una copia sempre aggiornata dei dati in una cartella a scelta, anche su OneDrive: `antro.json` (dati comuni e registro delle campagne), `campagne/<id>.json` (una per campagna), `immagini/` (`indice.json` e un file per immagine). A ogni avvio una copia di `antro.json`, `campagne/` e dell'indice delle immagini va in `backup/<data_ora>/`; restano le ultime 10. Se l'app è vuota e la cartella no (reinstallazione, nuovo PC), propone di caricarla; se la cartella è più recente dei dati dell'app (cambiata da un altro PC) chiede quali tenere; se un file cambia da fuori mentre l'app è aperta, il salvataggio si ferma e chiede. Vince l'ultimo che salva: non c'è unione delle modifiche fatte in contemporanea da due PC. Codice: `common/app-dati.js` (pagine) e `src-tauri/src/dati.rs` (file).
- Finestre: la vista giocatori delle Mappe, l'iniziativa degli Incontri e le mappe aperte dal tracker si aprono come finestre dell'app, da trascinare sulla TV. I collegamenti a siti esterni si aprono nel browser predefinito. Un secondo avvio porta in primo piano l'app già aperta, invece di aprirne un'altra.
- File salvati (esportazioni, backup): vanno nella cartella Download e un avviso nella pagina dice dove. In stampa, la scheda di un PG ha come titolo il suo nome (intestazione e nome del PDF).
- Aggiornamenti (dalla 1.2.0): una volta al giorno, all'apertura, l'app controlla l'ultima Release (`latest.json`) e propone di installarla; si scarica, si installa senza domande e l'app si riavvia. Dal menu Dati: «Controlla aggiornamenti». Gli aggiornamenti sono firmati con la chiave del progetto (`npx tauri signer generate`): la chiave pubblica è in `src-tauri/tauri.conf.json`, la privata e la sua password stanno solo nei Secrets del repository (`TAURI_SIGNING_PRIVATE_KEY`, `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`) e in un posto sicuro: senza, le app installate non si possono più aggiornare da sole. Codice: `common/app-agg.js` e `src-tauri/src/agg.rs`.
- Porte e nebbia automatica (dalla 1.5.0): nelle Mappe ogni porta è chiusa, aperta o chiusa a chiave (dal pannello dell'elemento, o doppio clic sulla porta per aprirla e chiuderla); i giocatori vedono l'icona della porta aperta. «Rivela stanza» passa dalle porte aperte e si ferma a quelle chiuse. Con «Rivela muovendo i PG» (pannello Giocatori → Nebbia), spostando un token collegato a una scheda PG si rivela la stanza dove arriva, fino a muri e porte chiuse ed entro 60 ft (all'aperto, un cerchio di 12 caselle); aprendo una porta vista da un PG si rivela anche la stanza oltre. I mostri si muovono senza rivelare nulla.
- Tiri del master sulla TV e riepilogo della sessione (dalla 2.1.0): negli Incontri, «📺 Sulla TV» nella barra dei dadi manda ogni tiro anche alla vista giocatori (spento a ogni apertura). Nel Diario, «Inizia la sessione» crea la voce della serata e accende l'annotazione: le pagine annotano mappe aperte, combattimenti conclusi con i PE e tiri memorabili (20 e 1 naturali, dai telefoni e dal master). «Chiudi la sessione» propone il riepilogo da rivedere, con anche PNG, luoghi e agganci aggiunti o risolti nel frattempo, e lo aggiunge in fondo alla voce. Codice: `common/sessione.js` (storage `sessLog`, legato alla campagna ma non esportato con lei).
- Prossima sessione (dalla 2.4.0): nel Diario si prepara la serata con le scene previste e i collegamenti agli elementi della campagna (mappe, incontri, enigmi, NPC, Mondo, voci del Diario), scelti con un filtro tra quelli che trova la ricerca. Durante la sessione la scaletta si apre dal pulsante «Scaletta» nella barra di ogni pagina (sul telefono nel foglio «Altro»): si spuntano le voci, e aprire un elemento collegato lo segna come fatto. Alla chiusura il riepilogo elenca cosa è stato fatto e cosa resta; nel Diario restano solo le voci non fatte. Un elemento eliminato o rinominato resta in elenco come «non più presente». Dati: `diary.next` (esportato con il Diario e con la campagna); codice comune in `common/sessione.js`.
- Telefoni interattivi (dalla 2.0.0): dalla propria scheda sul telefono il giocatore segna PF e PF temporanei, slot, risorse, dadi vita, TS contro morte e spende l'ispirazione; tira i dadi (il risultato compare anche al master e per qualche secondo sulla TV); quando il tracker ha il suo PG senza iniziativa e il combattimento non è iniziato, la tira dalla scheda Iniziativa. Il telefono non cambia nulla da sé: manda richieste, che il server mette in coda col ruolo del codice (al massimo 1 KB l'una, 10 al secondo per telefono) e la pagina del master controlla e applica (solo sul proprio PG, elenco chiuso, valori controllati; lo spettatore non può nulla), sulla scheda e, se il PG è nel combattimento, sulla riga del tracker. Nel pannello del tavolo, «Dai telefoni» elenca le modifiche con «Annulla». Condizioni, riposi e modifica della scheda restano al master. Codice: `tavolo_richieste` in `src-tauri/src/tavolo.rs`, `tavApply` in `common/tavolo.js`.
- Movimento misurato e aree con durata (dalla 1.6.0): trascinando un token compare il percorso con i piedi percorsi rispetto alla velocità (verde entro la velocità, arancione entro lo Scatto, rosso oltre), visibile anche ai giocatori; il terreno difficile (detriti o terreni con «difficile» nel nome) conta il doppio. La velocità arriva dalla scheda PG, dal bestiario, dall'NPC o dal mostro personalizzato, e si può scrivere nel pannello del token. Durante un combattimento del tracker i piedi si sommano nel turno. Nel pannello di un'area, «Durata»: finché non la togli, istantanea (sparisce al turno successivo) o un numero di round, che crea da sé l'effetto nel tracker; l'area sparisce quando l'effetto finisce.
- Luci e visione (dalla 1.7.0): nel pannello Mappa, «Illuminazione» luce intensa (nulla cambia), penombra o buio. Torcia, Fuoco e Candele fanno luce da sé; dal pannello di un token o di un oggetto si sceglie una luce (candela, torcia, lanterna, trucchetto Luce, Luce diurna o misure a scelta: luce intensa e penombra oltre). La luce si ferma a muri, vuoti e porte chiuse. La scurovisione arriva dalla scheda PG: entro il raggio la penombra vale come luce e il buio si vede in grigio. Nella vista giocatori e sui telefoni il buio resta scurissimo (si intuisce ciò che è già stato esplorato) e mostri e oggetti al buio non compaiono; i PG sì. Nell'editor un'anteprima più leggera, che si può spegnere. Il calcolo sta nel codice comune (`common/luci.js`): il tavolo lo usa per togliere i token al buio prima di mandare la mappa ai telefoni, come fa con la nebbia.
- Effetti animati e atmosfera (dalla 1.8.0): nella vista giocatori (TV e telefoni, sui telefoni con meno particelle) le aree si animano secondo il colore: braci per il fuoco, brina per il freddo, bolle per acido e veleno, scintille per fulmine e luce, volute per necrotico e psichico; la neutra resta ferma. Ogni area si può lasciare ferma dal suo pannello. Nel pannello Mappa, «Atmosfera»: pioggia, temporale (con lampi), neve, nebbia o braci e cenere, sopra tutta la vista. Nell'editor solo un'indicazione, senza animazioni. Se il sistema chiede di ridurre il movimento, si vede un fotogramma fermo.
- Piani collegati (dalla 1.9.0): ogni piano è una mappa. Nel pannello di Scale, Scala a pioli o Portale, «Porta a» sceglie la mappa e l'elemento di arrivo; «Collega anche il ritorno» fa lo stesso sull'arrivo. Doppio clic sull'elemento collegato (o «Vai al piano») apre il piano: TV e telefoni seguono l'editor, come per ogni cambio di mappa. In alto a sinistra della mappa, il menu «Piano» con tutti i piani collegati tra loro. Lasciando un PG su un elemento collegato compare una conferma: «Porta …» (solo lui), «Porta tutto il gruppo» (tutti i PG della mappa) o «Resta qui»; i PG passano nelle caselle libere accanto all'arrivo, e con la nebbia automatica la stanza si rivela.
- Il tavolo sui telefoni (dalla 1.3.0): i giocatori seguono la partita dal proprio telefono o tablet, senza installare nulla. Dalle Mappe («📱 Il tavolo sui telefoni») o dal menu Dati il master apre il tavolo: l'app fa da server sulla rete di casa (porta 7337, o la prima libera fino alla 7346) e mostra un QR per ogni PG della campagna, più uno «spettatore». Il QR apre `tavolo/` con tre schede: la mappa (la vista giocatori della TV, da spostare e ingrandire col dito, con «Segui il master»), l'iniziativa (come la «Vista giocatore» degli Incontri, col proprio PG in evidenza) e la propria scheda (layout per il telefono, PF e condizioni aggiornati dal tracker). Ogni QR contiene un codice legato a quel PG: resta valido tra una sessione e l'altra finché non lo si rigenera, ed è salvato con i dati della campagna (non esce con «Esporta questa campagna»). Ai telefoni non arriva nulla di riservato: la pagina del master filtra prima dell'invio (niente note, elementi nascosti, ciò che sta sotto la nebbia o al buio, combattenti nascosti, PF dei mostri, schede degli altri PG) e lo sfondo della mappa viene inviato come nuova immagine coperta di nero dove c'è nebbia. Di default tutti vedono la mappa della TV; con «Mappe separate» ogni PG può avere la sua. Dal pannello degli handout se ne può mandare uno al telefono di un solo giocatore, che lo chiude da sé; lo schermo nero vale per tutti. La prima volta Windows chiede di consentire l'app nel firewall: va consentita sulle reti private. Codice: `common/tavolo.js` (cosa vede ciascuno), `src-tauri/src/tavolo.rs` (server), `tavolo/index.html` (pagina del telefono), modalità `#view=<id>&lan=1` delle Mappe e `#lan=<id>` delle Schede PG.
- Sicurezza del tavolo (dalla 2.4.9). Accesso: senza un codice valido si scaricano solo le pagine della suite, mai i dati; il codice e il numero di collegamenti (4 per codice) si controllano nel momento in cui il telefono entra; rigenerando un codice il server scollega il dispositivo e butta messaggi tenuti da parte e richieste in coda di quel ruolo. Dati inviati: posizione e percorso di un token non partono se finisce (o comincia) sotto la nebbia o al buio; i terreni che stanno solo sotto la nebbia arrivano senza nome né immagine. Dati ricevuti: elenco chiuso di richieste sul proprio PG, al massimo 60 risorse per scheda, coda separata per ruolo; i tiri dai telefoni non fanno uscire mappe e combattimenti dal riepilogo della sessione. Le risposte del server hanno le intestazioni di sicurezza (`Content-Security-Policy`, `nosniff`, `no-referrer`): una pagina nuova del telefono può usare solo risorse del server. Limiti noti: il traffico è HTTP non cifrato, quindi va usata una Wi-Fi fidata; sulle mappe al buio senza nebbia token e oggetti al buio non partono, ma terreno e sfondo sì (chi esamina i dati del telefono può vederli: per nasconderli davvero serve la nebbia).
- Costruzione: il lavoro «App Windows» di GitHub Actions costruisce l'installer a ogni push (artefatto dell'esecuzione) e, con un tag `v…` (es. `v1.0.0`), pubblica una Release. Prima del tag si aggiorna `version` in `src-tauri/tauri.conf.json`.
- File: `src-tauri/` (configurazione, finestre in `src/main.rs`, icone), `tools/build-app.js` (copia in `app-dist/` solo i file del sito e la pagina del tavolo, senza service worker). In locale servono Rust e `npm run app:build`; non è necessario, la costruzione avviene su GitHub.
- L'origine delle pagine nell'app è `https://tauri.localhost` e non va cambiata: i dati dell'app sono legati a quella.

## Campagne

Dal menu **Dati** di qualunque tool si creano più campagne e si passa dall'una all'altra. Sono separati per campagna: Schede PG, NPC, incontri salvati, tracker, Diario, Mondo, Enigmi, Mappe e profilo di campagna. Restano in comune: contenuti homebrew, fonti scelte, libreria immagini, lingua e preferenze dell'interfaccia.

La campagna attiva sta nelle chiavi di sempre del localStorage; le altre sono conservate ciascuna in una chiave `dnd5e_camp_<id>` e il registro è in `dnd5e_camps`. Il backup contiene tutte le campagne; un backup fatto prima di questa funzione si ripristina nella campagna attiva.

Dallo stesso menu una campagna si esporta in un file (con le immagini usate dalle sue mappe) e si importa come nuova campagna in un altro browser: homebrew e preferenze non viaggiano nel file.

## Uso senza connessione

Dopo la prima visita la suite si apre anche senza rete, e dal browser si può installare come app («Installa» nella barra degli indirizzi, oppure «Aggiungi a schermata Home» su telefono e tablet).

- `sw.js` conserva una copia di tutte le pagine, dei font e delle icone. Con la rete viene sempre servita la versione online, quindi un aggiornamento pubblicato arriva subito; la copia locale si usa solo quando la rete manca.
- `manifest.webmanifest` e la cartella `icons/` descrivono l'app installabile.
- I font (cartella `fonts/`) sono locali: le pagine non chiedono nulla a server esterni.
- Funziona su https (GitHub Pages) o in locale con un server; aprendo i file direttamente dal disco la suite funziona come prima, ma senza copia offline.

Se si aggiunge un tool o un file che deve essere disponibile offline, va aggiunto anche agli elenchi all'inizio di `sw.js`.

## Ricerca

Il pulsante **Cerca** nella barra dei tool (da tastiera `/` oppure Ctrl+K) cerca tra gli elementi salvati della campagna attiva: PG, NPC, incontri salvati, mostri homebrew, sessioni e voci del Diario, mondi e fazioni, enigmi, mappe. Un risultato si apre nel suo tool. Il bestiario ufficiale si cerca negli Incontri.

## Schede PG: contenuti e regole

- Caratteristiche: oltre a Standard Array, Point Buy e 4d6 c'è l'«Inserimento manuale» (dalla 2.4.3), per scrivere i valori di base (da 1 a 20, prima dei bonus razziali) tirati al tavolo o decisi dal master; passando al metodo manuale restano i valori già assegnati.
- Equipaggiamento (dalla 2.4.4): dalla scheda («🛡 Equipaggiamento») o nel passo Dettagli della creazione guidata si aggiungono armi, armature e scudi, si equipaggiano o si ripongono nello zaino (un'armatura e uno scudo indossati, al massimo 4 armi) e si potenziano da +1 a +3, ad esempio dopo il lavoro di un fabbro. Il potenziamento si applica da solo: le armi lo aggiungono al colpire e ai danni, armature e scudi alla CA; vale nella scheda, nella stampa e nel profilo di combattimento, dove dalla 2.4.5 l'arma potenziata conta come magica e supera le resistenze alle armi non magiche (`gear().own` per lo zaino, `gear().plus` per i potenziamenti). Dalla 2.4.8 lo stesso oggetto si può avere più volte: la prima copia è indicata dal nome, le altre da `nome#2`, `nome#3`… (`gearObj`, `gearNewRef`), ognuna con il suo potenziamento; le schede salvate prima restano valide senza conversione.
- Homebrew (dalla 2.4.4): armi, armature e scudi già creati si modificano con ✎ nel pannello Homebrew. Il nome resta fisso perché le schede lo usano come chiave; il nome mostrato si cambia con «Nome IT».
- Nomi: nelle scelte (talenti, suppliche, doni del patto, opzioni di classe) compare il nome ufficiale italiano con accanto quello inglese, così si ritrova con entrambi.
- Fonti: l'elenco delle fonti decide quali contenuti sono disponibili. Attivare Tasha (TCE) attiva anche le sue liste ampliate di incantesimi (`TCE_EXP`), che valgono solo per la classe vera e non per Cavaliere Mistico o Mistificatore Arcano.
- Talenti razziali (`FEAT_RACE`): si possono scegliere solo con la razza o la sottorazza richiesta; se la razza cambia, il talento viene tolto.
- Warlock: le suppliche hanno i prerequisiti strutturati (livello, fonte, dono del patto); quelli non verificabili (Deflagrazione Occulta, Sortilegio) sono scritti nella descrizione. Il Patto del Tomo fa scegliere i 3 trucchetti; il patrono Genio fa scegliere il tipo di genio, che decide metà della lista ampliata (`GENIE_SP`).
- Incantesimi sempre preparati: domini, giuramenti, Circolo della Terra, stregoni di Tasha e le sottoclassi di `SUBCL_SP` (Artefice, Ranger di Xanathar e Tasha, Circoli delle Spore, del Fuoco Selvaggio e delle Stelle).
- Calcolo unico (dalla 2.4.6): bonus, TS, abilità, CA, PF e incantesimi escono da `sheetStats`, gli attacchi con armi da `attackList`; li usano la scheda a pagine, quella da telefono, la stampa, `partyStats` e `combatProfile`. Una regola nuova si aggiunge lì, non nelle viste.
- Talenti e privilegi nei numeri (dalla 2.4.7): Resiliente, Vigile, Osservatore, Mobile, Factotum (½ nella scheda da telefono) e Anima di Diamante cambiano TS, iniziativa, prove, passive e velocità in `sheetStats`; `FEAT_NUM` scrive che cosa è stato applicato.
- Armi (`wpnAbil`): la caratteristica migliore tra quelle consentite (accurata, Lama del Sortilegio, Fabbro da Guerra, armi da monaco), sia nella scheda sia nel profilo di combattimento.
- Telefono (fino a 640 px): barra della scheda ridotta a Modalità gioco e Salva (il resto nel menu ⋯), caratteristiche in griglia 3×2, sezioni a schede (Combattimento, Abilità, Incantesimi, Privilegi) con la barra che resta in alto, in modalità gioco pulsanti da 40 px, caselle da 32 e condizioni comprimibili; nella creazione guidata tappe su una riga, Indietro/Avanti fissi in basso ed elenchi senza scorrimento interno. Testi di almeno 13 px. Il desktop non cambia.
- Stampa (`printSheetBuild`): un solo formato, con la disposizione della scheda ufficiale ma senza logo né cornici. Pagina 1: caratteristiche, TS e abilità, combattimento, attacchi (armi e trucchetti d'attacco), equipaggiamento con le monete, personalità, risorse e nomi di privilegi e tratti. Pagina 2: aspetto, storia, alleati e tesoro da compilare a mano, poi privilegi, talenti e opzioni di classe per esteso. Pagina 3: una per ogni classe da incantatore, incantesimi per livello con gli slot e righe libere. Grimorio: la scheda riassuntiva di ogni incantesimo (tempo di lancio, gittata, componenti, durata, effetto), per livello su due colonne, anche su più pagine. Le risorse di classe non si ripetono tra i privilegi. Lo stile (font Cinzel, fregi, nastri delle etichette, emblema della suite) è originale.

## Profilo di combattimento

Ogni PG salvato ha, accanto ai dati riassuntivi `st`, un profilo di combattimento `cb` (nei file esportati `_combat`): CA, PF, tiri salvezza, risorse e azioni con bonus e dadi già calcolati. Lo calcola il tool Schede PG (`combatProfile`), al salvataggio e a ogni apertura; servirà al simulatore degli Incontri, che così non deve conoscere le regole.

- Incantesimi: solo quelli della tabella `SPELL_COMBAT` (in `common/combattimento.js`, condivisa con gli Incontri): trucchetti di danno, danni, cure, controllo e concentrazione fino al 9° livello.
- Privilegi: Attacco Extra, i pacchetti di classe in `CLASS_PKG` e quelli di sottoclasse in `COMBAT_PKG`:
  - Guerriero: Azione Impetuosa, Recupero Energie; Campione: critico con 19-20 (18-20 dal 15°);
  - Barbaro: Ira (azione bonus, usi per livello, danni in più con armi da mischia di Forza, resistenza a contundenti/perforanti/taglienti), Critico Brutale;
  - Ladro: Attacco Furtivo (una volta per turno, con armi accurate o a distanza, se un alleato è in piedi);
  - Paladino: Punizione Divina (decisa dal simulatore secondo l'uso delle risorse) e Punizione Divina Migliorata;
  - Monaco: Arti Marziali (dado per livello, anche sulle armi da monaco), colpo senz'armi bonus, Raffica di Colpi con il ki, colpi magici dal 6°;
  - Warlock: Deflagrazione Agonizzante, Lama Assetata, Bevivita;
  - Artefice Artigliere: Arma da Fuoco Arcana e Cannone Occulto;
  - Druido: Forma Selvatica (GS massimo, volo e nuoto per livello); nel simulatore solo per il Circolo della Luna;
  - Maestro di Battaglia e stile Tecnica Superiore: dadi di superiorità, manovre che aggiungono danni (Atterrare, Spingere, Disarmare…) e Attacco di Precisione; le altre manovre finiscono tra i non simulati;
  - stili di combattimento Arcieria, Duellare, Combattere con Armi Possenti, Difesa (anche nella CA della scheda);
  - Sortilegio e Marchio del Cacciatore: si preparano con l'azione bonus e uno slot, poi +1d6 a ogni colpo (la concentrazione non è simulata).
- Il resto compare nella scheda, riquadro **Profilo di combattimento**, alla voce «Non simulati». Dallo stesso riquadro si escludono azioni, se ne aggiungono a mano e si indicano bonus fissi (CA, armi, attacchi con incantesimi), ad esempio per le infusioni attive. Queste scelte stanno nel PG, nel campo `combat`.

Negli Incontri `monsterProfile(m)` produce lo stesso formato per i mostri del bestiario e per gli homebrew, leggendo il testo delle azioni: attacchi, TS con danni (con ricarica e usi al giorno), Multiattacco (ricostruito come sequenza di attacchi), reazioni e azioni leggendarie (anche «Fa un attacco con la coda»), resistenze e immunità (`bludgeoning:nm` = solo da armi non magiche). Gli incantesimi si leggono dal tratto «Incantesimi» (`mpSpells`): slot per livello, trucchetti, «A volontà» e «N/giorno», con CD e bonus d'attacco del blocco (o calcolati dal GS); Scudo e Controincantesimo diventano reazioni, gli incantesimi senza voce in `SPELL_COMBAT` finiscono in «Incantesimi non simulati». Le azioni prendono il nome italiano dalla tabella `SPELL_IT` (codice comune, gli stessi nomi delle Schede PG). Dal testo si leggono anche charme e dominazione («affascinato», «obbedisce ai suoi comandi»), le azioni possibili solo contro chi è affascinato (Bacio Assorbente, Assorbire Psiche) e il vantaggio ai TS contro le condizioni dei tratti («Devozione Oscura», «Retaggio Fatato»…). L'azione leggendaria «Lancia un trucchetto» usa il trucchetto più forte. Controllo non riconosciuto e azioni non riconosciute finiscono in `missing`. Un test controlla che resti riconosciuto almeno il 95% delle azioni con danni del bestiario.

## Simulatore di combattimento

Negli Incontri, il pulsante **📊 Simula** dell'incontro generato fa combattere molte volte (100–10.000) i PG salvati contro i mostri dell'incontro e riassume i risultati: vittorie, sconfitte e pareggi, durata in round, e per ogni creatura danni inflitti e subiti, probabilità di finire a terra o morire, risorse usate. Mostra anche un combattimento d'esempio round per round e, accanto, la difficoltà secondo la guida del DM.

- Il motore (`SIM_ENGINE`) è autonomo e gira in un Web Worker; se il browser non lo permette, gira nella pagina a blocchi. Con lo stesso seme e le stesse opzioni il risultato è identico.
- Regole: iniziativa, attacchi contro CA (20 critico, 1 manca), TS con metà danni, resistenze, immunità e vulnerabilità (quelle «non magiche» valgono contro le armi dei PG, salvo l'opzione «armi magiche»), multiattacco, ricarica, usi al giorno, azioni leggendarie (3 punti per round, una alla fine del turno di un'altra creatura), slot e risorse dei PG, cure, PF temporanei, tiri contro la morte (opzionali) e morte sul colpo. Pareggio dopo 20 round.
- Condizioni: paralizzato e stordito (perdono il turno, falliscono i TS su For e Des; in mischia contro un paralizzato ogni colpo è critico), trattenuto, accecato, spaventato, avvelenato, prono. Vantaggio e svantaggio sugli attacchi secondo le condizioni di chi attacca e del bersaglio (prono: vantaggio in mischia, svantaggio a distanza); se ci sono entrambi si annullano. Durate: fino alla fine del prossimo turno di chi la infligge, finché non si supera il TS a fine turno, 10 round, prono finché non si rialza a inizio turno, presa finché non ci si libera a inizio turno (prova di Forza contro la CD) o chi afferra cade. Le immunità alle condizioni dei mostri sono rispettate. Le azioni che infliggono solo una condizione vengono scelte quando valgono più dei danni (peso della condizione × danni a round del bersaglio × probabilità).
- Dai mostri: le condizioni si leggono dal testo delle azioni («TS su Forza CD 11 o cade prono», «paralizzato per 1 minuto (ripete il TS…)», «afferrato (CD 12 per liberarsi)»). Restano fuori charme, inghiottire e i veleni che agiscono solo a 0 PF.
- Concentrazione: un solo effetto alla volta per creatura; chi è concentrato non lancia un altro incantesimo a concentrazione. Quando subisce danni fa un TS su Costituzione (CD 10 o metà dei danni, vantaggio con Incantatore da Guerra o Mente Occulta); se fallisce, va a 0 PF o è incapacitato, l'effetto finisce (condizioni, aure, Sortilegio, Marchio, azioni dei turni successivi).
- Incantesimi a concentrazione e di controllo dei PG: Benedizione e Anatema (±1d4 a tiri per colpire e TS), Blocca Persone (solo umanoidi) e Blocca Mostri, Ragnatela e Intralciare (ci si libera con una prova di Forza), Fuoco Fatato (vantaggio contro i bersagli), Schema Ipnotico (incapacitati finché non subiscono danni), Risata Incontenibile di Tasha, Cecità/Sordità; Spiriti Guardiani e Raggio di Luna (danni a inizio turno dei nemici nell'area); Arma Spirituale, Sfera Infuocata, Invocare il Fulmine e Metallo Rovente (dopo il lancio, un'azione o azione bonus nei turni successivi).
- Reazioni: una per round, di nuovo disponibile all'inizio del proprio turno. Scudo (+5 alla CA fino al proprio turno, solo se basta a far mancare il colpo), Parata dei mostri (+N alla CA in mischia, letta dal testo), stile Protezione (svantaggio a chi attacca un alleato, con lo scudo), Schivata Prodigiosa (metà danni), Deviare Proiettili (attacchi a distanza), Parata e Risposta del Maestro di Battaglia, Assorbire Elementi (metà dei danni elementali; con «Equilibrato» solo da 10 danni in su), Rimprovero Infernale e le altre azioni di reazione contro chi ha appena inflitto danni. «Prudente» non spende slot né dadi di superiorità per le reazioni.
- Controincantesimo (PG e mostri): annulla un incantesimo di 1° livello o superiore di un nemico; riesce da solo se lo slot usato è almeno del livello dell'incantesimo (si usa il più basso che basta, dal 3°), altrimenti prova di caratteristica contro CD 10 + livello. Lo slot di chi lancia è comunque speso. «A tutto gas» contro ogni incantesimo, «Equilibrato» dal 3° livello in su, «Prudente» mai.
- Charme e dominazione: chi è affascinato non attacca chi l'ha ammaliato (se è l'unico nemico, perde l'azione); con il Canto dell'Arpia è anche incapacitato. Chi è dominato (Succube, Cambion, Aboleth, Dominare Persone/Bestie/Mostri) combatte per chi lo domina; i suoi compagni lo attaccano solo se non c'è altro bersaglio. Gli effetti finiscono quando muore chi li ha imposti, con un TS riuscito quando si subiscono danni (se il testo lo prevede), o se chi ha ammaliato o un suo alleato fa del male al bersaglio (Driade, Charme su Persone); la dominazione da incantesimo finisce con la concentrazione. Vantaggio ai TS contro il charme per elfi e mezzelfi (Retaggio Fatato) e per i mostri che lo hanno nei tratti. Il combattimento è perso quando tutti i PG sono a terra o dominati.
- Incantesimi dei mostri: gli incantatori del bestiario (Lich, Arcimago, Strega Notturna, Diavolo della Fossa…) lanciano gli incantesimi simulati con i loro slot o usi al giorno. Parola del Potere Stordire (fino a 150 PF, TS su Costituzione a fine turno) e Uccidere (morte istantanea fino a 100 PF). I mostri usano le risorse sempre in modo «Equilibrato»: l'opzione della finestra vale per i PG.
- Dai PG: Attacco Irruento del barbaro (vantaggio con le armi da mischia di Forza, gli attacchi contro di lui hanno vantaggio fino al suo turno successivo; sempre usato), Pugno Stordente del monaco (con il ki: «A tutto gas» finché non riesce, «Equilibrato» una volta per turno), Attacco per Atterrare e Attacco Minaccioso del Maestro di Battaglia, Dardo Guidato (vantaggio al prossimo attacco).
- Forma Selvatica (Circolo della Luna): il simulatore sceglie dal bestiario la bestia consentita più forte (PF × danni attesi), il druido si trasforma con l'azione bonus, a 0 PF torna normale e il danno in eccesso passa a lui; nella forma usa gli attacchi della bestia e non lancia incantesimi.
- Manovre: «A tutto gas» a ogni attacco, «Equilibrato» una per turno, «Prudente» mai; l'Attacco di Precisione si usa solo se il dado può bastare a colpire.
- Privilegi dei PG: Ira, Sortilegio e Marchio del Cacciatore si attivano con l'azione bonus prima di attaccare; Azione Impetuosa appena possibile; Recupero Energie sotto metà dei PF; Raffica di Colpi finché c'è ki; Punizione Divina sempre con «A tutto gas», solo sui critici con «Equilibrato», mai con «Prudente» (che non spende né slot né ki).
- IA: ogni creatura sceglie l'azione con il danno atteso più alto (limitato ai PF del bersaglio), cura un alleato a terra o sotto il 25% dei PF, prepara il cannone se serve. Uso delle risorse: prudente, equilibrato (uno slot solo se rende almeno 1,5 volte l'opzione a volontà migliore) o a tutto gas. Bersagli: il più debole, casuale o il più pericoloso.
- Non simulati: movimento e distanze, attacchi di opportunità, ordini impartiti a chi è affascinato fuori dal combattimento, Raggi Oculari dell'Osservatore, incantesimi di utilità (Volare, Invisibilità, Porta Dimensionale…), incantesimi lanciati a livello superiore (lo slot si spende ma il danno resta quello base). Le azioni non riconosciute di ogni creatura sono elencate nella finestra.
- I PG partono con i PF massimi; i mostri con i PF medi del bestiario (o della variante élite/indebolita).

## Codice comune

Storage, backup, finestre, menu e stile di base sono uguali in tutti i tool. La loro unica fonte è la cartella `common/`: uno script li copia dentro i 7 tool e nella home, tra i marcatori `>>> COMUNE` e `<<< COMUNE`. I file pubblicati restano autonomi: `common/` non viene caricata dal sito.

Per cambiare il codice comune:

1. modificare il file in `common/` (mai il testo tra i marcatori: verrebbe sovrascritto);
2. eseguire `node tools/build-common.js` (oppure `npm run build`), che aggiorna i 7 tool e la home;
3. fare il commit di `common/` e dei tool insieme.

| Blocco | File in `common/` | Contenuto |
|---|---|---|
| `stile` | `stile-*.css` | focus e controlli touch, intestazione e menu, finestre, sezioni comprimibili, icone, cornice (`stile-cornice.css`) |
| `barra` | `barra.html` | barra globale e foglio «Altro» del telefono (blocco HTML, marcatori `<!-- -->`) |
| `storage` | `storage.js` | chiavi dei dati, lettura e scrittura, migrazioni |
| `dati` | `dati-esterni.js`, `id-visibilita.js`, `combattimento.js` | pulizia di ciò che viene importato, ID, visibilità e proprietà; tipi di danno e aree del profilo di combattimento (solo Schede PG e Incontri) |
| `motore` | `motore.js`, `diario.js` | generatore casuale, profilo di campagna, invio al Diario (assente nelle Schede PG) |
| `interfaccia` | `immagini.js`, `backup.js`, `campagne.js`, `finestre.js`, `menu.js`, `interfaccia.js`, `icone.js`, `ricerca.js`, `pwa.js`, `app-dati.js`, `app-agg.js`, `luci.js`, `sessione.js`, `tavolo.js`, `cornice.js` | libreria immagini, backup e ripristino, campagne, finestre e Annulla, menu Dati, preferenze e accessibilità, icone dei pulsanti, ricerca nella campagna, uso senza connessione; nell'app: cartella dei dati, aggiornamenti, tavolo sui telefoni |

Dove un tool deve differire, la variante è scritta nel file comune con righe `/*#if tool*/ … /*#else*/ … /*#endif*/`. La home si indica con `home`: riceve storage, menu Dati, ricerca e uso senza connessione, e usa percorsi senza `../`. Oggi sono due: negli Enigmi l'HTML importato è ammesso (e ripulito), negli Incontri c'è una regola in più per i pulsanti dei punti ferita.

`tools/build-monster-index.js` funziona allo stesso modo per l'elenco dei mostri dell'editor di mappe, ricavato dal bestiario degli Incontri.

## Account (in preparazione)

Le fondamenta per ritrovare campagne e personaggi su ogni dispositivo sono in [`supabase/`](supabase/README.md): tabelle, regole di accesso e relative prove. La suite pubblicata non le usa ancora e i dati restano in locale.

## Test automatici

I test verificano tutti i tool in browser veri (tramite [Playwright](https://playwright.dev)) e controllano che il codice comune dei 7 tool corrisponda a `common/`. Su GitHub partono da soli a ogni push (scheda **Actions**) con Chromium, Firefox e WebKit, il motore di Safari (dalla 2.4.10); avviando «Test» a mano dalla scheda Actions, WebKit gira anche su macOS. WebKit non è Safari vero e proprio: su iPhone e iPad restano da provare a mano gesti, stampa e tastiera.

Per eseguirli sul proprio computer serve [Node.js](https://nodejs.org) 20 o successivo:

```
npm ci                              # una volta: installa Playwright
npx playwright install chromium     # una volta: scarica il browser per i test
npm test                            # controllo del codice comune + tutti i test
npm run test:ui                     # interfaccia grafica per eseguire e ispezionare i singoli test
npm run check                       # solo i controlli veloci: codice comune e chiavi segrete (senza browser)
npx playwright install firefox webkit && npm run test:altri   # facoltativo in locale (su GitHub girano sempre): gli stessi test con Firefox e WebKit
npm run build                       # copia common/ nei 7 tool dopo una modifica al codice comune
```

| File | Cosa verifica |
|---|---|
| `tools/check-common.js` | codice comune dei 7 tool uguale a `common/`; nessun `alert`/`confirm`/`prompt` del browser |
| `tests/01-base` | ogni tool si apre senza errori, barra e menu Dati, smartphone, controlli raggiungibili da tastiera |
| `tests/02-storage` | migrazione delle vecchie chiavi, ID, backup e ripristino (anche di backup vecchi) |
| `tests/03-sicurezza` | testi con HTML o script in dati salvati e importati non vengono eseguiti |
| `tests/04-incontri` | tracker, XP di fine combattimento, PG omonimi, sincronizzazione con le schede |
| `tests/05-diario-collegamenti` | invio al Diario senza doppioni, link all'originale, fazioni, sezioni comprimibili |
| `tests/06-schede` | generazione, salvataggio, Annulla, salita di livello dal Diario, scheda di stampa |
| `tests/07-mappe` | disegno, elementi, annulla, export/import, token collegati, nebbia e vista giocatori, modalità Prepara e Al tavolo, pannello delle opzioni e scheda dell'elemento |
| `tests/08-finestre-immagini` | finestre della suite da tastiera, Annulla, conferma del ripristino, libreria immagini (anche se il browser rifiuta i Blob, come Safari in navigazione privata) |
| `tests/09-mappa-tracker` | creature della mappa portate nel tracker, turno evidenziato e passato dalla mappa, stato per i giocatori |
| `tests/10-aree-ping` | aree d'effetto (cerchio, cono, linea, cubo), creature colpite, vista giocatori, segnalazione di un punto |
| `tests/11-dungeon-mappa` | dungeon generato trasformato in mappa: stanze raggiungibili e chiuse da muri, contenuti, nebbia iniziale |
| `tests/12-campagne` | dati separati per campagna, contenuti comuni, cambio con altre finestre aperte, spazio insufficiente, backup di tutte le campagne |
| `tests/13-ricerca` | ricerca nella campagna: risultati da tutti i tool, apertura nel tool giusto, tastiera, solo la campagna attiva |
| `tests/14-offline` | nessuna risorsa esterna, file del service worker presenti, tutti i tool aperti senza connessione (a server spento) |
| `tests/26-schede-mobile` | Schede PG su un telefono emulato: sezioni, misure di testi e controlli, desktop invariato |
| `tests/27-vista-giocatori-schermo` | schermo nero, handout (enigma, immagine, testo libero), invio dagli Enigmi, vista riaperta |
| `tests/28-app-windows` | cartella dell'app (solo i file del sito), niente service worker e nome dell'app dentro l'app |
| `tests/29-app-dati` | cartella dei dati simulata: scelta, salvataggio, caricamento dopo una reinstallazione, modifiche da un altro PC |
| `tests/30-app-aggiornamenti` | aggiornamenti simulati: proposta all'avvio una volta al giorno, installazione, controllo a mano, niente controllo nelle finestre secondarie |
| `tests/31-tavolo` | tavolo sui telefoni: QR e codici, cosa parte verso ciascun telefono (niente dati riservati, sfondo coperto dalla nebbia), gesti dal vivo, mappe separate, handout per un solo telefono; la pagina del telefono con mappa, iniziativa e scheda in sola lettura (server simulato). Il server vero ha i suoi test in `src-tauri/src/tavolo.rs` (`cargo test`, eseguiti su GitHub dal lavoro «server» di Test) |
| `tests/32-cornice-rifiniture` | icone degli strumenti delle Mappe, misure uniformi di pulsanti e campi, schede vuote del Mondo, nomi sulla mappa del telefono senza sovrapposizioni |
| `tests/33-porte-nebbia` | porte chiuse, aperte o chiuse a chiave; «Rivela stanza» che passa dalle porte aperte; nebbia che si apre muovendo i PG (entro 60 ft) e aprendo una porta vista da un PG |
| `tests/34-movimento-aree` | percorso misurato durante il trascinamento (velocità, Scatto, terreno difficile, somma nel turno, vista giocatori), velocità dal bestiario e dal pannello, durata delle aree (round, istantanea) |
| `tests/35-luci` | illuminazione della mappa, torce e luci dal pannello, muri e porte che fermano la luce, scurovisione, token al buio nascosti ai giocatori, dati per i telefoni |
| `tests/36-effetti` | atmosfera dal pannello e nei dati per i telefoni, aree animate secondo il colore e spegnibili, meno particelle sui telefoni, fotogramma fermo con «riduci il movimento» |
| `tests/37-piani` | collegamento di scale e portali tra mappe, ritorno, menu dei piani, doppio clic per passare, PG trasferiti con conferma accanto all'arrivo |
| `tests/38-tavolo-interattivo` | richieste dai telefoni: applicate sulla scheda e sul tracker, registro con Annulla, controlli (ruolo, elenco chiuso, valori), tiri al master e alla TV, iniziativa; dal telefono: richieste dalla scheda, tiri visibili, iniziativa su richiesta |
| `tests/39-sessione-tiri` | tiri del master sulla TV con l'interruttore degli Incontri; sessione dal Diario: annotazioni da altre pagine, riepilogo da rivedere, salvataggio nella voce, nulla annotato fuori sessione |
| `tests/40-modifica` | modifica di NPC (conferma sul 🎲, «Rigenera tutto», aggiornamento del Diario, niente codice nei campi), Mondo (aggiorna senza duplicare, note del master), incontri riaperti (nome, note, aggiornamento) ed enigmi (testo ripulito, salvataggio che aggiorna) |
| `tests/41-prossima-sessione` | prossima sessione: scene (testo senza codice), collegamenti con il filtro, scaletta nella barra solo in sessione, spunta e apertura da un'altra pagina, riepilogo con le voci fatte e rimaste; elementi spariti, voci non valide scartate, arrivo con `#prossima` |
| `tests/43-caratteristiche-manuali` | caratteristiche scritte a mano nella creazione guidata: bonus razziali applicati, valori fuori da 1-20 o vuoti rifiutati |
| `tests/44-equipaggiamento` | zaino, equipaggia e riponi, potenziamenti su CA, colpire e danni (anche nel profilo di combattimento), pulizia al caricamento; modifica di armi, armature e scudi homebrew |
| `tests/45-calcolo-unico` | per ogni classe scheda da telefono, a pagine, riepilogo e profilo di combattimento danno gli stessi valori; stile Duellare con trucchetti e colpi senz'armi |
| `tests/46-talenti-nei-numeri` | Resiliente, Vigile, Osservatore, Mobile, Factotum e Anima di Diamante in scheda, riepilogo e profilo di combattimento |
| `tests/47-copie-oggetti` | più copie dello stesso oggetto con potenziamenti diversi, anche nel profilo di combattimento e dopo il salvataggio; schede vecchie invariate, riferimenti doppi sistemati |
| `tests/48-sicurezza-tavolo` | tavolo: posizioni e percorsi nella nebbia o al buio che non partono, terreni nascosti senza nome, limiti a ciò che un telefono può scrivere, codice rigenerato, pagine del telefono con la CSP del server |
| `tests/49-accesso` | prova di accesso all'account con un servizio simulato: dal sito e dall'app, accesso negato, ritorno inatteso, niente dati lasciati nel browser; riconoscimento delle chiavi segrete |

Ogni test fallisce anche se la pagina genera un errore JavaScript o apre una finestra nativa del browser.

Le icone dell'editor di mappe provengono da [game-icons.net](https://game-icons.net) (autori Lorc, Delapouite, Skoll) e sono distribuite con licenza [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/).

I font Cinzel e Cinzel Decorative (cartella `fonts/`, © The Cinzel Project Authors) sono distribuiti con licenza [SIL Open Font License 1.1](https://openfontlicense.org); le licenze sono nella stessa cartella. L'icona dell'app deriva da un'icona di game-icons.net.

Le icone dei comandi dell'interfaccia provengono da [Lucide](https://lucide.dev) e sono distribuite con licenza ISC (© Lucide Contributors; parti © Cole Bemis, Feather, licenza MIT). Le icone dei tool provengono da [game-icons.net](https://game-icons.net) (autori Lorc, Delapouite), licenza [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/).
