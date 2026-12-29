# Server di sincronizzazione

Il server è facoltativo: serve a ritrovare le stesse spese su più dispositivi e a condividerle con altre persone. Può restare spento per giorni, perché ogni dispositivo conserva le proprie modifiche e le invia appena lo ritrova.

## Installazione

Serve Docker. Dalla cartella del progetto:

```sh
docker compose up -d --build
```

L'app web è su `http://localhost:3000`, l'amministrazione su `http://localhost:3000/server`.

1. Apri `/server` ed entra con username `admin` e password `admin`.
2. Scegli subito una nuova password: finché non la cambi non si può fare altro. **Fallo prima di rendere il server raggiungibile da internet**, perché le credenziali iniziali sono uguali per tutti.
3. Crea il primo spazio, ad esempio "Casa".

Chi usava già il server con `ADMIN_PASSWORD` entra con username `admin` e la propria password. Dopo il primo avvio la variabile non serve più: username e password si cambiano dalla pagina `/server`.

### Password dimenticata

Sul computer del server:

```sh
docker compose exec expensetracker node -e "new (require('node:sqlite').DatabaseSync)('/data/expenses.sqlite').exec('DELETE FROM admin')"
```

Si torna a `admin` / `admin`, da cambiare subito (o alla password in `ADMIN_PASSWORD`, se è ancora impostata). Spese, spazi e dispositivi restano come sono.

## Spazi

Uno spazio è un archivio separato, con le proprie spese, categorie e spese previste. Non esistono utenti: si decide quali **dispositivi** accedono a quali spazi.

| Esempio | Anna | Casa | Marco |
|---|:-:|:-:|:-:|
| Telefono e PC di Anna | ✓ | ✓ | |
| Telefono di Marco | | ✓ | ✓ |

Gli accessi si cambiano in qualsiasi momento, sotto ogni dispositivo:

- **aggiunto**: il dispositivo scarica tutto lo storico dello spazio;
- **tolto**: alla sincronizzazione successiva il dispositivo cancella la propria copia. Se contiene modifiche mai inviate, prima chiede che cosa farne.

Eliminare uno spazio cancella le sue spese anche dai dispositivi: prima conviene premere **Esporta**. Il file si può importare di nuovo, anche come spazio nuovo.

## Collegare un dispositivo

1. Apri `/server` usando l'indirizzo che il telefono può raggiungere, ad esempio `http://192.168.1.10:3000/server`.
2. Scegli gli spazi a cui il dispositivo potrà accedere e premi **Crea il codice**.
3. Nell'app apri **Impostazioni → Server e sincronizzazione** e inquadra il QR, oppure inserisci indirizzo e codice.
4. Se sul telefono ci sono già delle spese, l'app chiede in quale spazio unirle. Fino ad allora restano solo sul telefono.

Il codice vale 5 minuti e una sola volta. Un telefono perso si scollega con **Revoca**: i dati già scaricati restano su quel telefono, ma non riceverà più nulla.

## HTTPS

Nella rete di casa, o in una VPN come Tailscale, l'HTTP è accettato. **Da internet serve HTTPS**: senza, chiunque sulla rete potrebbe leggere il token, e l'app rifiuta l'indirizzo.

Con un dominio che punta al server, Caddy ottiene e rinnova da solo il certificato:

```
spese.example.com {
  reverse_proxy localhost:3000
}
```

In questo caso conviene esporre la porta 3000 solo in locale, scrivendo `"127.0.0.1:3000:3000"` in `compose.yaml`.

## Backup

Il comando crea una copia coerente anche con il server acceso, poi la porta fuori dal contenitore:

```sh
docker compose exec expensetracker node -e "new (require('node:sqlite').DatabaseSync)('/data/expenses.sqlite').exec(\"VACUUM INTO '/data/backup.sqlite'\")"
docker compose cp expensetracker:/data/backup.sqlite "./backup-$(date +%F).sqlite"
docker compose exec expensetracker rm /data/backup.sqlite
```

Per ripristinare:

```sh
docker compose stop
docker compose run --rm --no-deps -v "$PWD:/backup:ro" expensetracker sh -c "rm -f /data/expenses.sqlite-wal /data/expenses.sqlite-shm && cp /backup/NOME_DEL_BACKUP.sqlite /data/expenses.sqlite"
docker compose up -d
```

Alla sincronizzazione successiva ogni dispositivo rimanda al server ciò che manca nel backup. Uno spazio creato dopo il backup non viene cancellato dai dispositivi: l'app segnala che non è più disponibile e permette di esportarlo, per poi importarlo da `/server`.

## Importare le spese della vecchia app

Conviene farlo una volta sola, quando si smette di usare la vecchia app.

1. **Prima di installare la nuova app**, apri la vecchia, vai nelle impostazioni ed esporta il file JSON. Salvalo fuori dal telefono.
2. Apri `/server`, scegli **Importa un file**, poi lo spazio di destinazione, e controlla il riepilogo: numero di spese, totale e totali per mese devono coincidere con la vecchia app. Fino alla conferma non viene scritto nulla.
3. Installa la nuova app, collegala con il QR e sincronizza.

> **Attenzione:** la nuova app ha lo stesso identificativo della vecchia. Se è firmata con una chiave diversa, Android rifiuta l'aggiornamento e chiede di disinstallare quella vecchia, **cancellandone i dati**. Per questo il file va esportato e controllato prima.

Importare di nuovo lo stesso file non crea doppioni. Un file più recente aggiunge le novità e aggiorna le spese cambiate nel frattempo, tranne quelle già modificate nella nuova app. Le spese eliminate nella vecchia app vengono segnalate, non eliminate.

La vecchia app registrava l'istante in UTC: il giorno viene ricavato con il fuso orario italiano. Le spese rimaste senza categoria finiscono in "Senza categoria".

Lo stesso import è disponibile nelle impostazioni dell'app, per chi non usa un server.

## Come funziona

In breve; schemi e casi particolari sono in [Come funziona la sincronizzazione](sync.md).

- Ogni dispositivo chiede al server i propri spazi, poi per ciascuno invia le modifiche in sospeso e riceve quelle arrivate dopo il suo ultimo cursore, un numero progressivo assegnato dal server.
- L'accesso viene controllato a ogni richiesta. Conoscere l'ID di una spesa non basta per leggerla o modificarla.
- Se due dispositivi modificano la stessa spesa, vince la modifica più recente. L'ora è corretta su quella del server, quindi un telefono con l'orologio sbagliato non altera il risultato.
- Spostare una spesa in un altro spazio vince sempre su una modifica fatta altrove offline: altrimenti la spesa ricomparirebbe e sarebbe contata due volte.
- Le eliminazioni viaggiano come le altre modifiche.
- Un dispositivo cancella uno spazio solo se il server dice di averne tolto l'accesso, mai perché non lo trova.
- Le posizioni non vengono inviate.
- La password è conservata solo come hash (scrypt) e, dopo 10 tentativi sbagliati, l'accesso si blocca per qualche minuto.
