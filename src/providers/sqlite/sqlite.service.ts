import { Injectable } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { CapacitorSQLite, SQLiteConnection, SQLiteDBConnection, CapacitorSQLitePlugin, capSQLiteVersionUpgrade, DBSQLiteValues, capSQLiteChanges} from '@capacitor-community/sqlite';

@Injectable({
  providedIn: 'root'
})
export class SQLiteService {
  public platform!: string;

  private dbConnection!: SQLiteDBConnection;
  private readonly dbName: string = 'expensetracker';
  private readonly dbVersions: capSQLiteVersionUpgrade[] = [{
    statements: [
      `CREATE TABLE settings (
        name VARCHAR(255) PRIMARY KEY,
        value JSON
      );`,
      `CREATE TABLE category (
          id INTEGER PRIMARY KEY,
          name TEXT NOT NULL
      )`,
      `CREATE TABLE expense (
        id INTEGER PRIMARY KEY,
        date DATE NOT NULL,
        price DECIMAL(10,2) NOT NULL,
        notes TEXT NOT NULL,
        categoryId INT NOT NULL,
        FOREIGN KEY (categoryId) REFERENCES category(id) ON DELETE CASCADE
      );`
    ],
    toVersion: 1
  }];

  private native: boolean = false;
  private sqlitePlugin!: CapacitorSQLitePlugin;
  private sqliteConnection!: SQLiteConnection;

  

  constructor() { }


  /**
   * Inizializza la connessione per i database.
   * Da richiamare prima di utilizzare il service.
   */
  public async initialize(): Promise<void> {
    // Ottengo la piattaforma in uso
    this.platform = Capacitor.getPlatform();

    // Imposto native a true se la piattaforma è un telefono
    this.native = this.platform === 'ios' || this.platform === 'android';

    // Inizializzo il plugin e la connessione
    this.sqlitePlugin = CapacitorSQLite;
    this.sqliteConnection = new SQLiteConnection(this.sqlitePlugin);

    // Se sono sulla versione web, inizializzo lo storage
    if(this.platform === 'web')
      await this.sqliteConnection.initWebStore();

    // Inizializzo la connessione al database
    // Dichiaro la versione del database da caricare
    const loadToVersion: number = this.dbVersions[this.dbVersions.length - 1].toVersion;

    // Inserisco le versioni del database
    await this.addUpgradeStatement(this.dbName, this.dbVersions);

    // Creo la connessione al database
    if(this.native && (await this.isInConfigEncryption()) && (await this.isDatabaseEncrypted(this.dbName)))
      this.dbConnection = await this.openConnection(this.dbName, true, "secret", loadToVersion, false);
    else
      this.dbConnection = await this.openConnection(this.dbName, false, "no-encryption", loadToVersion, false);
  }

  
  public async query(statement: string, values?: Array<any>): Promise<DBSQLiteValues> {
    return this.dbConnection.query(statement, values);
  }
  
  public async run(statement: string, values?: Array<any>): Promise<capSQLiteChanges> {
    const result = await this.dbConnection.run(statement, values);
    this.sqliteConnection.saveToStore(this.dbName);
    return result;
  }




  /**
   * Ottiene la connessione ad un database
   * @param dbName Il nome del database
   * @param encrypted Boolean che indica se è crittografato o meno
   * @param mode 
   * @param version 
   * @param readonly Indica se la connessione è in modalità solo lettura o meno
   * @returns La connessione (aperta) al database
   */
  private async openConnection(dbName: string, encrypted: boolean, mode: string, version: number, readonly: boolean): Promise<SQLiteDBConnection> {
    let db: SQLiteDBConnection;
    
    // Controllo che la connessione sia consistente e che esista
    const retCC = (await this.sqliteConnection.checkConnectionsConsistency()).result;
    const isConn = (await this.sqliteConnection.isConnection(dbName, readonly)).result;
    
    // Se la connessione esiste già, ottengo la connessione
    if(retCC && isConn)
      db = await this.sqliteConnection.retrieveConnection(dbName, readonly);
    else
      // Altrimenti creo una connessione da zero
      db = await this.sqliteConnection.createConnection(dbName, encrypted, mode, version, readonly);

    // Apro la connessione e la restituisco
    await db.open();
    return db;
  }
  
  /**
   * Chiude la connessione al database
   * @param dbName Il nome del database
   * @param readonly Indica se la connessione fosse in modalità solo lettura o meno
   */
  private async closeConnection(dbName: string, readonly?: boolean): Promise<void> {
    return await this.sqliteConnection.closeConnection(dbName, (readonly ? readonly : false));
  }

  /**
   * Ottiene la lista di database salvati
   */
  private async getDatabaseList(): Promise<Array<any> | undefined> {
    return (await this.sqliteConnection.getDatabaseList()).values;
  }



  /**
   * Aggiunge una lista di query di aggiornamento con la relativa versione
   * @param dbName Il nome del database
   * @param options L'array di oggetti con le query di aggiornamento e la versione
   */
  private async addUpgradeStatement(dbName: string, options: capSQLiteVersionUpgrade[]): Promise<void> {
    await this.sqlitePlugin.addUpgradeStatement({ database: dbName, upgrade: options });
  }

  private async isInConfigEncryption(): Promise<boolean> {
    return (await this.sqliteConnection.isInConfigEncryption()).result === true ? true : false;
  }

  private async isInConfigBiometricAuth(): Promise<boolean> {
    return (await this.sqliteConnection.isInConfigBiometricAuth()).result === true ? true : false;
  }



  /**
   * Controlla se un database è crittografato
   * @param dbName Il nome del database
   * @returns True se è crittografato, false se non esiste o non è crittografato
   */
  private async isDatabaseEncrypted(dbName: string): Promise<boolean> {
    // Controllo che il database esiste
    const isDB = (await this.sqliteConnection.isDatabase(dbName)).result;

    // Se non esiste, restituisco false
    if(!isDB)
      return false;
    
    // Altrimenti verifico se il database è crittografato
    return (await this.sqliteConnection.isDatabaseEncrypted(dbName)).result === true ? true : false;
  }

  /**
   * Indica se la chiave crittografica è salvata
   */
  private async isSecretStored(): Promise<boolean> {
    return (await this.sqliteConnection.isSecretStored()).result === true ? true : false;
  }

  /**
   * Imposta una chiave crittografica
   * @param passphrase La chiave crittografica
   */
  private async setEncryptionSecret(passphrase: string): Promise<void> {
    return await this.sqliteConnection.setEncryptionSecret(passphrase);
  }

  /**
   * Rimuove la chiave crittografica
   */
  private async clearEncryptionSecret(): Promise<void> {
    return await this.sqliteConnection.clearEncryptionSecret();
  }

  /**
   * Cambia la chiave crittografica
   * @param passphrase La nuova chiave
   * @param oldpassphrase La vecchia chiave
   */
  private async changeEncryptionSecret(passphrase: string, oldpassphrase: string): Promise<void> {
    return await this.sqliteConnection.changeEncryptionSecret(passphrase, oldpassphrase);
  }

  /**
   * 
   * @param passphrase La chiave crittografica
   */
  private async checkEncryptionSecret(passphrase: string): Promise<boolean> {
    return (await this.sqliteConnection.checkEncryptionSecret(passphrase)).result === true ? true : false;
  }
}