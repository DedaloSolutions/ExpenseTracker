# ExpenseTracker – Checklist della riscrittura

Riscrittura in **Nuxt 4 + Capacitor** dell'app per tracciare le spese. La versione Angular/Ionic resta sul branch `master`.

## Principi

- **Local-first:** l'app funziona al 100% senza server. Il server serve solo a sincronizzare, quando è raggiungibile.
- **Un utente, più dispositivi:** niente spese condivise.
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

- [ ] Progetto Nuxt 4 in TypeScript strict, modalità SPA (`ssr: false`)
- [ ] Nuxt UI / Tailwind
- [ ] ESLint, Vitest e Playwright
- [ ] Capacitor con progetto Android
- [ ] CI su GitHub Actions: lint, controllo dei tipi, test e build
- [ ] Traduzioni con Nuxt i18n, recuperando i testi di `src/assets/dict.json` da `master`

## 2. Dati locali

- [ ] SQLite su Android e su web, dietro un'unica interfaccia
- [ ] Migrazioni versionate dello schema
- [ ] Tabelle: categorie, spese, luoghi, impostazioni
- [ ] ID in formato UUID, generati sul dispositivo
- [ ] Importi in centesimi interi
- [ ] Data della spesa in formato `YYYY-MM-DD`, senza fuso orario
- [ ] Data di modifica e cancellazione logica su ogni record sincronizzato
- [ ] Scritture multiple sempre in transazione
- [ ] Regola per le spese di una categoria eliminata (oggi verrebbero eliminate a cascata)
- [ ] Test su lettura, scrittura, modifica di più campi e cambio di mese

## 3. Design e struttura

- [ ] Palette, tipografia, spaziature e componenti di base
- [ ] Tema chiaro, scuro e automatico
- [ ] Colore principale a scelta
- [ ] Navigazione adattiva per mobile, tablet e PC
- [ ] Transizioni e numeri animati, rispettando "riduci movimento"
- [ ] Tasto indietro di Android e aree sicure dello schermo
- [ ] Nuova icona e splash screen

## 4. Spese e categorie

- [ ] Inserimento rapido: tastierino per l'importo, tocco sulla categoria, salvato
- [ ] Data e nota facoltative nell'inserimento rapido
- [ ] Dettaglio e modifica della spesa
- [ ] Eliminazione con "Annulla" al posto della richiesta di conferma
- [ ] Calendario a mappa di calore, più intenso nei giorni con più spese
- [ ] Elenco delle spese del giorno e del mese
- [ ] Gestione delle categorie con colore e icona

## 5. Dashboard

- [ ] Totale del mese e dell'anno
- [ ] Grafico per categoria
- [ ] Andamento nel tempo e confronto con il mese precedente
- [ ] Frasi riassuntive: "12% in meno rispetto a novembre", "A questo ritmo chiuderai il mese a 840 €"
- [ ] Gestione dei mesi con pochi dati, senza confronti fuorvianti

## 6. Server e sincronizzazione

- [ ] API Nitro nello stesso progetto, con build separata da quella dell'app
- [ ] Database del server con lo stesso schema logico
- [ ] Autenticazione con un token per dispositivo, revocabile
- [ ] Invio delle modifiche in sospeso e ricezione di quelle nuove tramite cursore assegnato dal server
- [ ] Conflitti: vince la modifica più recente, con gestione degli orologi non allineati
- [ ] Invii ripetibili senza creare doppioni
- [ ] Sincronizzazione all'apertura, al ritorno della rete e manuale
- [ ] Stato visibile: "3 modifiche in attesa", "Sincronizzato 2 minuti fa", errore
- [ ] Collegamento tramite QR a scadenza breve, con inserimento manuale come alternativa
- [ ] HTTPS documentato, necessario fuori dalla rete locale
- [ ] Docker Compose con volume persistente e istruzioni di backup
- [ ] Test: due dispositivi offline, conflitti, cancellazioni, interruzione a metà

## 7. Backup e dati esistenti

- [ ] Export e import JSON dall'app, con versione del formato
- [ ] Import validato per intero prima di scrivere, poi eseguito in una sola transazione
- [ ] Import sul server del JSON della vecchia app (`categories`, `expenses`)
- [ ] Conversione di ID, importi e date (UTC → giorno locale, `Europe/Rome`)
- [ ] Import ripetibile: ricaricare lo stesso file non crea doppioni
- [ ] Riepilogo finale con numero di spese e totali, da confrontare con la vecchia app

**Passaggio dal vecchio telefono:**

- [ ] Esportare il JSON e verificarlo **prima** di aggiornare o disinstallare la vecchia app
- [ ] Importare il JSON sul server e controllare i totali
- [ ] Installare la nuova app, collegarla con il QR e sincronizzare

## 8. Widget Android

- [ ] Plugin Capacitor in Kotlin che passa al widget un piccolo riepilogo
- [ ] Widget con totale del mese e spesa di oggi
- [ ] Pulsante "+" che apre l'inserimento rapido
- [ ] Aggiornamento a ogni modifica, sincronizzazione e cambio di giorno
- [ ] Tema chiaro/scuro e dimensioni diverse
- [ ] Opzione per nascondere gli importi

## 9. Luoghi e promemoria intelligenti (Android)

Esempio: all'uscita dal supermercato arriva "Hai fatto acquisti da Esselunga?". Un tocco apre l'inserimento rapido con l'ultima categoria usata lì.

**Riconoscere i luoghi**

- [ ] Funzione facoltativa, disattivata all'inizio
- [ ] Posizione salvata all'inserimento, senza mai bloccare o rallentare il salvataggio
- [ ] Posizione ignorata se poco precisa o se la spesa riguarda un altro giorno
- [ ] Spese vicine raggruppate in un luogo, con ultima categoria e ultimi importi
- [ ] Promemoria attivi solo dopo almeno 3 spese nello stesso luogo
- [ ] Casa e lavoro escludibili, perché spesso le spese si inseriscono da lì

**Inviare il promemoria**

- [ ] Geofence di Android nel plugin Kotlin, senza GPS sempre attivo
- [ ] Notifica all'uscita, dopo una permanenza minima
- [ ] In alternativa, notifica dopo circa un'ora di permanenza
- [ ] Un solo promemoria per visita, nessuno se la spesa è già stata inserita
- [ ] Azioni nella notifica: "Aggiungi", "Non ora", "Ignora questo luogo"
- [ ] Inserimento rapido con luogo e ultima categoria già compilati
- [ ] Limite giornaliero e fascia oraria silenziosa
- [ ] Geofence registrati di nuovo dopo il riavvio del telefono e scelti tra i luoghi più usati (massimo 100 per app)

**Permessi e privacy**

- [ ] Spiegazione chiara prima di chiedere posizione, posizione in background e notifiche
- [ ] App pienamente utilizzabile se i permessi vengono negati
- [ ] Posizioni solo sul dispositivo; sincronizzazione con il proprio server a scelta
- [ ] Pagina per vedere, rinominare ed eliminare i luoghi e tutte le posizioni salvate
- [ ] Prova su un telefono reale: affidabilità, ritardi e consumo di batteria

## 10. Pubblicazione e portfolio

- [ ] Demo web con dati finti e pulsante per ripristinarli
- [ ] README con screenshot nei tre formati, architettura e scelte tecniche
- [ ] Schema della sincronizzazione
- [ ] Guida per installare il server
- [ ] APK firmato nelle release di GitHub, con chiave conservata al sicuro
- [ ] Verifica di accessibilità e prestazioni con Lighthouse

---

# Dopo la v1

- [ ] Suggerimento della categoria in base alle note già usate
- [ ] Ricerca rapida con `Ctrl/Cmd+K` e scorciatoie da tastiera
- [ ] Export CSV
- [ ] PWA installabile
- [ ] Budget mensili per categoria
- [ ] Spese ricorrenti

## Fuori programma

Scansione degli scontrini, collegamento alla banca, chat AI, spese condivise e widget iOS.
