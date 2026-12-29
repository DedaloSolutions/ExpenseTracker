# Pubblicare una versione

Un tag come `v2.0.0` compila l'APK, lo firma e lo mette in una **bozza** di release su GitHub, da controllare e pubblicare a mano.

## La chiave di firma

Si crea una volta sola, fuori dalla cartella del progetto:

```sh
keytool -genkeypair -keystore ~/expensetracker-release.jks -storetype PKCS12 \
  -alias expensetracker -keyalg RSA -keysize 4096 -validity 10000 -dname "CN=ExpenseTracker"
```

> **Conservane due copie, insieme alla password, in posti diversi dal computer**, ad esempio in un gestore di password. Android accetta un aggiornamento solo se è firmato con la stessa chiave: se si perde, chi usa l'app deve disinstallarla e perde i dati non esportati.

Su GitHub, in **Settings → Secrets and variables → Actions**, vanno aggiunti:

| Secret | Valore |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | Il risultato di `base64 -i ~/expensetracker-release.jks` |
| `ANDROID_KEYSTORE_PASSWORD` | La password scelta |

## Una nuova versione

1. Aggiorna `version` in `package.json` e `versionName` in `android/app/build.gradle`: devono coincidere con il tag, altrimenti la release si ferma.
2. Aumenta di uno `versionCode`, sempre in `build.gradle`.
3. Crea e invia il tag: `git tag v2.0.0 && git push origin v2.0.0`.
4. Scarica l'APK dalla bozza, provalo su un telefono e pubblica.

## Compilare sul proprio computer

Servono JDK 21 e l'SDK di Android. Crea `android/keystore.properties`, che Git ignora:

```properties
storeFile=/percorso/expensetracker-release.jks
storePassword=la-password
```

```sh
npm run android:sync
cd android && ./gradlew assembleRelease
```

## Da una versione di prova

Le versioni di prova hanno una firma diversa, quindi Android non le aggiorna. Prima **esporta un backup** dalle impostazioni e controlla di avere il file fuori dal telefono, poi disinstalla la versione di prova, installa quella firmata e importa il backup. I luoghi salvati non sono compresi.

## La demo

A ogni push su `master` la demo viene pubblicata su GitHub Pages. La prima volta va scelto **GitHub Actions** come origine, in **Settings → Pages**.
