<div align="center">

<img src="public/icon.svg" alt="" width="72">

# ExpenseTracker

Le tue spese su telefono, tablet e PC.<br>
Funziona offline e, se vuoi, si sincronizza con un piccolo server personale.

**[Prova la demo](https://dedalosolutions.github.io/ExpenseTracker/)** · [Installa il server](docs/server.md) · [Come funziona la sincronizzazione](docs/sync.md)

<img src="docs/images/desktop-expenses.png" alt="Pagina delle spese su PC: calendario, elenco e dettaglio affiancati" width="800">

</div>

## Che cosa fa

- **Inserimento in pochi tocchi:** importo, categoria, salva.
- **Calendario a colori:** i giorni in cui si è speso di più risaltano subito.
- **Riepilogo:** andamento, confronto con il mese scorso e previsione di fine mese.
- **Spese previste:** assicurazione, bollo e abbonamenti, con quanto mettere da parte ogni mese.
- **Spazi:** archivi separati, personali o condivisi, da assegnare ai singoli dispositivi.
- **Backup in JSON**, italiano e inglese, tema chiaro e scuro.

| Inserimento | Calendario | Riepilogo | Dettaglio |
|:-:|:-:|:-:|:-:|
| <img src="docs/images/mobile-add.png" alt="Inserimento di una spesa con tastierino e categorie" width="190"> | <img src="docs/images/mobile-expenses.png" alt="Calendario del mese su telefono" width="190"> | <img src="docs/images/mobile-overview.png" alt="Riepilogo del mese su telefono" width="190"> | <img src="docs/images/mobile-detail-dark.png" alt="Dettaglio di una spesa, tema scuro" width="190"> |

Le immagini e la demo usano dati inventati.

## Dove funziona

| Dispositivo | Come si usa | In più |
|---|---|---|
| **Android** | App | Widget per la schermata Home e promemoria nei luoghi in cui si spende di solito |
| **iPhone e PC** | Dal browser | Con un [indirizzo HTTPS](docs/server.md#iphone-e-browser), anche solo in casa, si installa e si apre senza rete |

## Come funziona

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/architecture-dark.svg">
  <img src="docs/images/architecture-light.svg" alt="Nel dispositivo l'interfaccia usa il database locale. La sincronizzazione scambia le modifiche con il server facoltativo, solo quando è raggiungibile." width="680">
</picture>

- **Prima il dispositivo.** Ogni operazione avviene sul database locale. Il server serve solo a scambiare le modifiche e può restare spento per giorni.
- **I dati restano a chi li inserisce.** Nessun account, nessuna statistica, nessun servizio esterno. Le posizioni non lasciano mai il telefono.

## Sviluppo

Serve Node 24 o successivo.

```sh
npm install
npm run dev
```

| Comando | A che cosa serve |
|---|---|
| `npm run lint` | Controlla lo stile del codice |
| `npm run typecheck` | Controlla i tipi |
| `npm test` | Esegue i test unitari |
| `npm run build:demo` | Crea la demo in `.output-demo/public`, per un hosting statico |
| `npm run android:sync` | Prepara il progetto Android |

<details>
<summary><b>Test nel browser e immagini di questa pagina</b></summary>

Test nel browser:

```sh
npm run build && npm run build:server
NUXT_APP_BASE_URL=/ExpenseTracker/ npm run build:demo
npm run test:e2e
```

Immagini dell'app:

```sh
npm run build:demo && npm run screenshots
```

</details>

<details>
<summary><b>Struttura del progetto</b></summary>

| Cartella | Contenuto |
|---|---|
| [`app/`](app) | Interfaccia, database locale e sincronizzazione |
| [`server/`](server) | API di sincronizzazione e amministrazione |
| [`shared/`](shared) | Regole usate sia dall'app sia dal server: date, importi, conflitti, backup |
| [`modules/pwa/`](modules/pwa) | Installazione dal browser e copia offline dell'app |
| [`android/`](android) | Progetto Capacitor, con widget e promemoria in Kotlin |
| [`tests/`](tests) | Test unitari (Vitest) e nel browser (Playwright) |

</details>

<details>
<summary><b>Scelte tecniche</b></summary>

- **SQLite ovunque.** Nativo su Android, compilato in WebAssembly nel browser, integrato in Node sul server: stesse tabelle e stesse regole in tutti e tre.
- **Sincronizzazione scritta apposta**, senza librerie. Regge dispositivi offline a lungo, orologi sbagliati, accessi revocati e server ripristinati da un backup.
- **Importi in centesimi interi e giorni senza fuso orario**, per non avere mai errori di arrotondamento o spese che cambiano data.
- **Un solo progetto Nuxt per app e server.** Condividono tipi e controlli, quindi non possono interpretare gli stessi dati in modo diverso.
- **Una sola interfaccia, tre formati.** Pannelli da trascinare su telefono, due colonne su tablet, tre su PC.
- **Accessibilità controllata a ogni modifica:** i test passano axe sulle pagine principali, nei due temi e nei tre formati.

</details>

<details>
<summary><b>Risultati Lighthouse</b></summary>

Misurati sulla demo compressa e servita in locale:

| | Prestazioni | Accessibilità | Best practice | SEO |
|---|:-:|:-:|:-:|:-:|
| PC | 98–99 | 100 | 100 | 100 |
| Telefono, rete lenta simulata | 80–81 | 100 | 100 | 100 |

Su telefono pesa il primo download di SQLite; nell'app Android è già incluso.

</details>

## Documentazione

- [Installare il server e collegare i dispositivi](docs/server.md)
- [Come funziona la sincronizzazione](docs/sync.md)
- [Pubblicare una versione](docs/release.md)
