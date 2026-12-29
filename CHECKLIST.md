# ExpenseTracker – Checklist della riscrittura

Riscrittura in **Nuxt 4 + Capacitor** dell'app per tracciare le spese. La versione Angular/Ionic resta nella cronologia, fino al commit `ad1a0a7`.

## Principi

- **Local-first:** l'app funziona al 100% senza server. Il server serve solo a sincronizzare, quando è raggiungibile.
- **Più dispositivi, più spazi:** nessun account utente. Il server decide quali dispositivi accedono a quali spazi, personali o condivisi.
- **I dati restano dell'utente:** nessun servizio esterno, posizione compresa.
- **Responsive:** una schermata è finita solo quando funziona su mobile, tablet e PC.

| | Mobile (< 768px) | Tablet (768–1199px) | PC (≥ 1200px) |
|---|---|---|---|
| Navigazione | Barra in basso | Menu laterale compatto | Menu laterale completo |
| Contenuto | Schermata singola | Due colonne | Calendario, elenco e dettaglio affiancati |

### Una funzione è completa quando

- funziona nei tre formati, in tema chiaro e scuro
- è tradotta e usabile da tastiera e screen reader
- gestisce caricamento, errore e lista vuota
- la logica è coperta da test

---

# Versione 1

## 1. Fondamenta

- [x] Progetto Nuxt 4 in TypeScript strict, modalità SPA (`ssr: false`)
- [x] Nuxt UI / Tailwind
- [x] ESLint, Vitest e Playwright
- [x] Capacitor con progetto Android
- [x] Prima compilazione dell'APK
- [ ] Compilazione dell'APK dalla CI, dopo il push
- [x] CI su GitHub Actions: lint, controllo dei tipi, test e build
- [x] Traduzioni con Nuxt i18n, recuperando i testi di `src/assets/dict.json` da `master`

## 2. Dati locali

- [x] SQLite su Android e su web, dietro un'unica interfaccia
- [ ] Verifica di SQLite su un telefono Android reale
- [x] Migrazioni versionate dello schema
- [x] Tabelle: categorie, spese, luoghi, impostazioni
- [x] ID in formato UUID, generati sul dispositivo
- [x] Importi in centesimi interi
- [x] Data della spesa in formato `YYYY-MM-DD`, senza fuso orario
- [x] Data di modifica e cancellazione logica su ogni record sincronizzato
- [x] Scritture multiple sempre in transazione
- [x] Categoria eliminata: le spese non si perdono mai, restano collegate o passano a un'altra categoria
- [x] Test su lettura, scrittura, modifica di più campi e cambio di mese

## 3. Design e struttura

- [x] Palette, tipografia, spaziature e componenti di base
- [x] Tema chiaro, scuro e automatico
- [x] Colore principale a scelta
- [x] Navigazione adattiva per mobile, tablet e PC
- [x] Transizioni e numeri animati, rispettando "riduci movimento"
- [x] Tasto indietro di Android e aree sicure dello schermo
- [ ] Verifica su un telefono di tasto indietro, aree sicure, icona e splash screen
- [x] Nuova icona e splash screen

## 4. Spese e categorie

- [x] Inserimento rapido: tastierino per l'importo, tocco sulla categoria, salvato
- [x] Data e nota facoltative nell'inserimento rapido
- [x] Dettaglio e modifica della spesa
- [x] Eliminazione con "Annulla" al posto della richiesta di conferma
- [x] Calendario a mappa di calore, più intenso nei giorni con più spese
- [x] Elenco delle spese del giorno e del mese
- [x] Gestione delle categorie con colore e icona, partendo da alcune suggerite
- [x] Avviso prima di perdere modifiche non salvate
- [x] Cambio di mese scorrendo con il dito, o saltando a un mese qualsiasi dall'elenco

## 5. Dashboard

- [x] Totale del mese e dell'anno
- [x] Grafico per categoria
- [x] Andamento nel tempo e confronto con il mese precedente
- [x] Frasi riassuntive: "12% in meno rispetto a novembre", "Se il resto del mese sarà come al solito, chiuderai a circa 840 €"
- [x] Gestione dei mesi con pochi dati, senza confronti fuorvianti

## 6. Server e sincronizzazione

- [x] API Nitro nello stesso progetto, con build separata da quella dell'app
- [x] Database del server con lo stesso schema logico
- [x] Autenticazione con un token per dispositivo, revocabile
- [x] Invio delle modifiche in sospeso e ricezione di quelle nuove tramite cursore assegnato dal server
- [x] Conflitti: vince la modifica più recente, con gestione degli orologi non allineati
- [x] Invii ripetibili senza creare doppioni
- [x] Sincronizzazione all'apertura, al ritorno della rete e manuale
- [x] Stato visibile: "3 modifiche in attesa", "Sincronizzato 2 minuti fa", errore
- [x] Collegamento tramite QR a scadenza breve, con inserimento manuale come alternativa
- [x] HTTPS documentato, necessario fuori dalla rete locale
- [x] Docker Compose con volume persistente e istruzioni di backup
- [ ] Prova del ripristino di un backup seguendo la guida
- [x] Pagina `/server` per collegare e revocare i dispositivi
- [ ] Prova del QR con la fotocamera e del server di casa in HTTP su un telefono reale
- [x] Test: due dispositivi offline, conflitti, cancellazioni, interruzione a metà

## 7. Backup e dati esistenti

- [x] Export e import JSON dall'app, con versione del formato
- [x] Import validato per intero prima di scrivere, poi eseguito in una sola transazione
- [x] Import sul server del JSON della vecchia app (`categories`, `expenses`)
- [x] Conversione di ID, importi e date (UTC → giorno locale, `Europe/Rome`)
- [x] Import ripetibile: ricaricare lo stesso file non crea doppioni
- [ ] Prova di esportazione, condivisione e scelta del file su un telefono
- [x] Riepilogo finale con numero di spese e totali, da confrontare con la vecchia app

**Passaggio dal vecchio telefono:**

- [ ] Esportare il JSON e verificarlo **prima** di aggiornare o disinstallare la vecchia app
- [ ] Importare il JSON sul server e controllare i totali
- [ ] Installare la nuova app, collegarla con il QR e sincronizzare

## 8. Widget Android

- [x] Plugin Capacitor in Kotlin che passa al widget un piccolo riepilogo
- [x] Widget con totale del mese e spesa di oggi
- [x] Pulsante "+" che apre l'inserimento rapido
- [x] Aggiornamento a ogni modifica, sincronizzazione e cambio di giorno
- [x] Tema chiaro/scuro e dimensioni diverse
- [x] Opzione per nascondere gli importi
- [ ] Prova su un telefono: aggiunta alla Home, pulsante "+", aggiornamento a mezzanotte e dopo il riavvio

## 9. Luoghi e promemoria intelligenti (Android)

Esempio: all'uscita dal supermercato arriva "Hai fatto acquisti da Esselunga?". Un tocco apre l'inserimento rapido con l'ultima categoria usata lì.

**Riconoscere i luoghi**

- [x] Funzione facoltativa, disattivata all'inizio
- [x] Posizione salvata all'inserimento, senza mai bloccare o rallentare il salvataggio
- [x] Posizione ignorata se poco precisa o se la spesa riguarda un altro giorno
- [x] Spese vicine raggruppate in un luogo, con ultima categoria e ultimi importi
- [x] Promemoria attivi solo dopo almeno 3 spese nello stesso luogo
- [x] Casa e lavoro escludibili, perché spesso le spese si inseriscono da lì

**Inviare il promemoria**

- [x] Geofence di Android nel plugin Kotlin, senza GPS sempre attivo
- [x] Notifica all'uscita, dopo una permanenza minima
- [x] In alternativa, notifica dopo circa un'ora di permanenza
- [x] Un solo promemoria per visita, nessuno se la spesa è già stata inserita
- [x] Azioni nella notifica: "Aggiungi", "Non ora", "Ignora questo luogo"
- [x] Inserimento rapido con luogo e ultima categoria già compilati
- [x] Limite giornaliero e fascia oraria silenziosa
- [x] Geofence registrati di nuovo dopo il riavvio del telefono e scelti tra i luoghi più usati (massimo 100 per app)

**Permessi e privacy**

- [x] Spiegazione chiara prima di chiedere posizione, posizione in background e notifiche
- [x] Spiegazione nell'app prima di ogni richiesta di Android, che dopo un paio di rifiuti le blocca
- [x] App pienamente utilizzabile se i permessi vengono negati
- [x] Posizioni solo sul dispositivo
- [x] Pagina per vedere, rinominare ed eliminare i luoghi e tutte le posizioni salvate
- [ ] Prova su un telefono reale: affidabilità, ritardi e consumo di batteria

## 10. Spazi condivisi e gestione del server

Uno **spazio** è un archivio separato, con le proprie spese e categorie. Il server decide quali dispositivi accedono a quali spazi. Non esistono utenti: solo un amministratore e i dispositivi.

| Esempio | Anna | Casa | Marco |
|---|:-:|:-:|:-:|
| Telefono e PC di Anna | ✓ | ✓ | |
| Telefono di Marco | | ✓ | ✓ |

**Accesso amministratore**

- [x] Un solo accesso con username e password, all'inizio `admin` / `admin`
- [x] Cambio della password obbligatorio al primo accesso: prima non si possono creare spazi né collegare dispositivi
- [x] Username e password modificabili dalla pagina `/server`, chiedendo la password attuale
- [x] Password conservata solo come hash lento con sale, tentativi limitati, altre sessioni chiuse dopo il cambio
- [x] `ADMIN_PASSWORD` non più necessaria; chi la usa già mantiene la propria password
- [x] Recupero delle credenziali con un comando sul computer del server, senza perdere dati

**Spazi e dispositivi sul server**

- [x] Creazione, modifica (nome, colore, icona) ed eliminazione degli spazi
- [x] Eliminazione di uno spazio solo dopo aver riscritto il nome, con export proposto prima
- [x] Codice di collegamento legato agli spazi scelti, uno o più
- [x] Tabella dispositivi × spazi, per cambiare gli accessi in qualsiasi momento
- [x] Controllo dell'accesso su ogni richiesta: un dispositivo non può leggere né scrivere in uno spazio non suo, neanche conoscendo l'ID di una spesa
- [x] Import del JSON in uno spazio a scelta
- [x] Dati già presenti sul server spostati in un primo spazio, accessibile ai dispositivi già collegati

**Sincronizzazione**

- [x] Spazio indicato su ogni spesa e categoria; nuova versione del protocollo, con avviso chiaro se app e server non sono allineati
- [x] Un cursore per spazio: chi riceve un nuovo accesso scarica tutto lo storico di quello spazio, e solo quello
- [x] Spostare una spesa in un altro spazio la elimina dal primo e la ricrea nel secondo, in una sola transazione: chi non vede il secondo non riceve nulla
- [x] Accesso tolto: la copia locale si cancella alla sincronizzazione successiva. Se ci sono modifiche mai inviate, prima l'app avvisa e propone di esportarle

**App**

- [x] Senza server esiste solo lo spazio "Personale" e l'app resta com'è oggi
- [x] Le spese già presenti finiscono in "Personale" con l'aggiornamento
- [x] Al primo collegamento si sceglie in quale spazio unire le spese del telefono, mai in automatico in uno condiviso, senza duplicare le categorie con lo stesso nome
- [x] Selettore dello spazio, visibile solo se ce n'è più di uno
- [x] Spazio sempre indicato nell'inserimento rapido e modificabile prima di salvare
- [x] Spostamento di una spesa in un altro spazio, scegliendo la categoria corrispondente
- [x] Calendario, elenco, riepilogo e categorie relativi allo spazio aperto
- [x] Widget con lo spazio a scelta
- [x] Promemoria dei luoghi che riaprono l'inserimento nello spazio usato lì l'ultima volta
- [x] Backup con gli spazi, in una nuova versione del formato; i file attuali restano importabili, in uno spazio a scelta
- [x] Categorie suggerite e file importati con ID diversi per ogni spazio, così lo stesso file può entrare in due spazi senza conflitti

**Test**

- [x] Aggiornamento di un database già pieno, su app e server, senza perdere spese
- [x] Dispositivi con spazi diversi: nessun dato arriva a chi non deve vederlo
- [x] Accesso aggiunto, tolto e ridato, anche con modifiche offline in attesa
- [x] Spostamento di una spesa mentre un altro dispositivo la modifica offline

## 11. Spese previste

Spese che si sanno in anticipo, anche solo con una stima: assicurazione, bollo, affitto, abbonamenti. **Non entrano nei totali finché non si pagano**, e l'app non ne registra mai una da sola.

- [x] Nome, importo stimato, categoria, scadenza e ripetizione (mai, ogni 1, 2, 3, 6, 12 o 24 mesi)
- [x] Riquadro "In arrivo" nel riepilogo, dalla scadenza più vicina
- [x] "Pagata" chiede l'importo effettivo, crea la spesa e prepara la scadenza successiva; annullabile
- [x] Quota da mettere da parte ogni mese fino alla scadenza, a partire dall'aggiunta o dall'ultimo pagamento; escluse le spese mensili
- [x] Quota totale del mese in alto nel riepilogo, e totale dei prossimi 12 mesi
- [x] Scadenze passate segnalate come da confermare, anche nella pagina delle spese
- [x] Le scadenze del 29, 30 e 31 restano a fine mese, senza slittare
- [x] Appartengono allo spazio: sincronizzazione, backup, unione degli spazi e spostamento delle categorie
- [x] La stessa scadenza pagata su due dispositivi offline crea una sola spesa
- [x] Test su date, pagamenti, conflitti e aggiornamento dei dati

## 12. Rifiniture

- [x] Su mobile il dettaglio della spesa è un pannello dal basso, come le altre finestre
- [x] Pannelli trascinabili: in alto a tutto schermo, in basso per chiudere, con conferma se ci sono modifiche non salvate
- [x] Animazioni di elenchi, pannelli, menu e pulsanti, ridotte se il sistema lo chiede
- [x] Su mobile il pulsante "+" solo nella pagina iniziale
- [x] Avvisi in alto a destra, più stretti dello schermo
- [x] Stessa scelta della categoria ovunque: le più usate subito, le altre con una ricerca
- [x] Nuova spesa con data e nota su righe separate, la nota cresce con il testo

## 13. Pubblicazione e portfolio

- [x] Demo web con dati finti e pulsante per ripristinarli
- [ ] Pubblicazione della demo su GitHub Pages, dopo il push
- [x] README con screenshot nei tre formati, architettura e scelte tecniche
- [x] Schema della sincronizzazione e degli spazi
- [x] Guida per installare il server
- [x] Release di GitHub con APK firmato, pronta per il primo tag
- [ ] Chiave di firma creata e conservata al sicuro, poi prima release
- [x] Verifica di accessibilità e prestazioni con Lighthouse, accessibilità anche nei test

---

# Dopo la v1

- [ ] Suggerimento della categoria in base alle note già usate
- [ ] Ricerca rapida con `Ctrl/Cmd+K` e scorciatoie da tastiera
- [ ] Conti, divisione delle spese tra persone e trasferimenti: già pronti nella branch `accounts`, tolti per tenere l'app semplice
- [ ] Export CSV
- [x] PWA installabile, anche su iPhone
- [ ] Budget mensili per categoria
- [ ] Notifica prima della scadenza di una spesa prevista
- [ ] Luoghi nella sincronizzazione e nel backup, a scelta

## Fuori programma

Scansione degli scontrini, collegamento alla banca, chat AI, entrate e saldo dei conti, account utente e widget iOS.
