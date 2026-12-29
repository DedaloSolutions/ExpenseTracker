# Come funziona la sincronizzazione

Ogni dispositivo ha una copia completa dei propri spazi e lavora solo su quella. Il server conserva un'altra copia e la usa per far arrivare le modifiche agli altri dispositivi, quando si ricollegano.

## Spazi e accessi

Non ci sono utenti: l'amministratore decide quali dispositivi accedono a quali spazi.

```mermaid
flowchart LR
  T1[Telefono di Anna] --> P1((Anna))
  T1 --> C((Casa))
  PC[PC di Anna] --> P1
  PC --> C
  T2[Telefono di Marco] --> C
  T2 --> P2((Marco))
```

Spese, categorie e spese previste appartengono sempre a un solo spazio. L'accesso viene controllato a ogni richiesta.

## Collegare un dispositivo

```mermaid
sequenceDiagram
  participant A as Amministrazione
  participant S as Server
  participant D as Dispositivo
  A->>S: Crea un codice per gli spazi scelti
  S-->>A: Codice e QR, validi 5 minuti
  D->>S: Codice e nome del dispositivo
  S-->>D: Token
  Note over S: Conserva solo l'hash<br>di codice e token
```

## Uno scambio

```mermaid
sequenceDiagram
  participant D as Dispositivo
  participant S as Server
  D->>S: Che ore sono? Che protocollo usi?
  S-->>D: Ora e versione
  Note over D: Corregge le date delle modifiche<br>se il proprio orologio è sbagliato
  D->>S: A quali spazi ho accesso?
  S-->>D: Spazi concessi e spazi tolti
  loop Per ogni spazio
    D->>S: Modifiche in sospeso, al massimo 500 per volta
    Note over S: Accetta solo le più recenti<br>e le numera in ordine di arrivo
    D->>S: Novità dopo il mio cursore
    S-->>D: Modifiche e nuovo cursore
    Note over D: Salva tutto in una sola transazione
  end
```

Ogni passaggio si può ripetere senza creare doppioni. Se la rete cade a metà, la volta dopo si riparte da dove si era arrivati.

## Quando due modifiche si scontrano

| Situazione | Che cosa succede |
|---|---|
| La stessa spesa cambiata su due dispositivi | Vince la modifica più recente, sull'intera spesa |
| Un dispositivo ha l'orologio sbagliato | Le sue modifiche vengono riportate all'ora del server prima dell'invio |
| Una spesa eliminata qui e modificata là | Vale la stessa regola: l'eliminazione è una modifica come le altre |
| Una spesa spostata in un altro spazio e modificata altrove offline | Vince sempre lo spostamento, altrimenti la spesa sarebbe contata due volte |
| La stessa scadenza segnata come pagata su due dispositivi | Nasce una sola spesa, perché il suo ID dipende dalla scadenza |
| Le categorie suggerite aggiunte su due dispositivi | Nessun doppione, per lo stesso motivo |

Per gli spostamenti ogni spesa ha una *generazione*, che aumenta quando cambia spazio e conta più della data. Una spesa non cambia mai spazio direttamente: l'originale viene eliminata e nell'altro spazio ne nasce una nuova.

## Quando qualcosa va storto

- **Accesso tolto:** il dispositivo cancella la propria copia solo se il server dice di averlo fatto di proposito. Se contiene modifiche mai inviate, chiede prima che cosa farne.
- **Server ripristinato da un backup:** il cursore del dispositivo è più avanti di quello che il server ricorda. Il server lo segnala e il dispositivo gli rimanda tutto.
- **Spazio sparito senza spiegazione,** ad esempio perché creato dopo il backup: il dispositivo lo conserva e permette di esportarlo.
- **Versioni incompatibili:** se il protocollo è diverso non viene scambiato nulla e l'app lo segnala.

## Che cosa non viene inviato

Luoghi, posizione delle spese e preferenze restano sul dispositivo. I dati sul server non sono cifrati: chi lo amministra può leggerli.

## Nel codice

| | |
|---|---|
| Regole comuni e controlli | [`shared/utils/sync.ts`](../shared/utils/sync.ts) |
| Lato dispositivo | [`app/sync/engine.ts`](../app/sync/engine.ts) |
| Lato server | [`server/utils/store.ts`](../server/utils/store.ts) |
| Test | [`tests/unit/sync.test.ts`](../tests/unit/sync.test.ts), [`tests/e2e/sync.spec.ts`](../tests/e2e/sync.spec.ts) |
