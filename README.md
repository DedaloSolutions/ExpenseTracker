# ExpenseTracker

Un'app per tenere traccia delle spese su telefono, tablet e PC. Funziona interamente offline e, per chi vuole, si sincronizza con un piccolo server personale che può anche restare spento per giorni.

![Pagina delle spese su PC: calendario, elenco e dettaglio affiancati](docs/images/desktop-expenses.png)

<table>
  <tr>
    <td width="25%"><img src="docs/images/mobile-expenses.png" alt="Calendario del mese su telefono"></td>
    <td width="25%"><img src="docs/images/mobile-add.png" alt="Inserimento di una spesa con tastierino e categorie"></td>
    <td width="25%"><img src="docs/images/mobile-overview.png" alt="Riepilogo del mese su telefono"></td>
    <td width="25%"><img src="docs/images/mobile-detail-dark.png" alt="Dettaglio di una spesa, tema scuro"></td>
  </tr>
</table>

<details>
  <summary>Riepilogo su tablet, tema scuro</summary>
  <img src="docs/images/tablet-overview-dark.png" alt="Riepilogo su tablet con andamento, categorie e spese in arrivo" width="600">
</details>

Le immagini mostrano dati inventati.

## Che cosa fa

- **Inserimento in pochi tocchi:** importo, categoria, salva. Le categorie più usate sono sempre a portata di mano.
- **Calendario a colori:** i giorni in cui si è speso di più risaltano subito.
- **Riepilogo:** andamento, confronto con lo stesso punto del mese scorso e previsione di fine mese.
- **Spese previste:** assicurazione, bollo, abbonamenti, con quanto mettere da parte ogni mese.
- **Spazi:** archivi separati, personali o condivisi, da assegnare ai singoli dispositivi.
- **Su Android:** widget per la schermata Home e promemoria quando si arriva in un luogo in cui si spende di solito.
- **Su iPhone e PC:** si installa dal browser e si apre anche senza rete. Serve un [indirizzo HTTPS](docs/server.md#iphone-e-browser), che può restare solo in casa.
- **Backup in JSON**, italiano e inglese, tema chiaro e scuro.

## Principi

- **Prima il dispositivo.** Ogni operazione avviene sul database locale. Il server serve solo a scambiare le modifiche.
- **I dati restano a chi li inserisce.** Nessun account, nessuna statistica, nessun servizio esterno. Le posizioni non lasciano mai il telefono.
- **Una sola interfaccia, tre formati.** Pannelli da trascinare su telefono, due colonne su tablet, tre su PC.

## Architettura

```mermaid
flowchart LR
  subgraph Dispositivo
    UI["Interfaccia<br>Nuxt 4, Vue, Nuxt UI"] --> R[Repository]
    R --> DB[(SQLite)]
    S[Sincronizzazione] <--> DB
    A["Widget e promemoria<br>Kotlin"] <--> UI
  end
  subgraph "Server facoltativo"
    API["API<br>Nitro"] <--> SDB[(SQLite)]
    ADM[Amministrazione] --> API
  end
  S <-. "quando è raggiungibile" .-> API
```

| Cartella | Contenuto |
|---|---|
| [`app/`](app) | Interfaccia, database locale e sincronizzazione |
| [`server/`](server) | API di sincronizzazione e amministrazione |
| [`shared/`](shared) | Regole usate sia dall'app sia dal server: date, importi, conflitti, backup |
| [`modules/pwa/`](modules/pwa) | Installazione dal browser e copia offline dell'app |
| [`android/`](android) | Progetto Capacitor, con widget e promemoria in Kotlin |
| [`tests/`](tests) | Test unitari (Vitest) e nel browser (Playwright) |

### Scelte tecniche

- **SQLite ovunque.** Nativo su Android, compilato in WebAssembly nel browser, integrato in Node sul server: stesse tabelle e stesse regole in tutti e tre.
- **Sincronizzazione scritta apposta**, senza librerie. Regge dispositivi offline a lungo, orologi sbagliati, accessi revocati e server ripristinati da un backup. È spiegata in [Come funziona la sincronizzazione](docs/sync.md).
- **Importi in centesimi interi e giorni senza fuso orario**, per non avere mai errori di arrotondamento o spese che cambiano data.
- **Un solo progetto Nuxt per app e server.** Condividono tipi e controlli, quindi non possono interpretare gli stessi dati in modo diverso.
- **Accessibilità controllata a ogni modifica:** i test passano axe sulle pagine principali, nei due temi e nei tre formati.

Lighthouse, sulla demo compressa e servita in locale:

| | Prestazioni | Accessibilità | Best practice | SEO |
|---|:-:|:-:|:-:|:-:|
| PC | 98–99 | 100 | 100 | 100 |
| Telefono, rete lenta simulata | 80–81 | 100 | 100 | 100 |

Su telefono pesa il primo download di SQLite; nell'app Android è già incluso.

## Provarla

Serve Node 24 o successivo.

```sh
npm install
npm run dev
```

Per la demo con dati inventati, `npm run build:demo`: il risultato è in `.output-demo/public` e basta un hosting statico.

| Comando | |
|---|---|
| `npm run lint` · `npm run typecheck` · `npm test` | Controlli e test unitari |
| `npm run build && npm run build:server`<br>`NUXT_APP_BASE_URL=/ExpenseTracker/ npm run build:demo`<br>`npm run test:e2e` | Test nel browser |
| `npm run android:sync` | Prepara il progetto Android |
| `npm run build:demo && npm run screenshots` | Rifà le immagini di questa pagina |

## Documentazione

- [Installare il server e collegare i dispositivi](docs/server.md)
- [Come funziona la sincronizzazione](docs/sync.md)
- [Pubblicare una versione](docs/release.md)
