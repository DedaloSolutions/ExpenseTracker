import { SQLiteService } from "src/providers";

export default class Setting<T = any> {
    protected _name: string;
    protected _value: T;

    constructor(name: string, value: T) {
        this._name = name;
        this._value = value;
    }

    get name(): string {
        return this._name;
    }

    get value(): T {
        return this._value;
    }



    static async get<T = any>(sqlite: SQLiteService, name: string, strict: 'always'): Promise<Setting<T>>
    static async get<T = any>(sqlite: SQLiteService, name: string, strict?: 'cast'): Promise<Setting<T | null>>
    static async get<T = any>(sqlite: SQLiteService, name: string, strict: 'never'): Promise<Setting<T> | null>
    static async get<T = any>(sqlite: SQLiteService, name: string, strict?: 'always' | 'cast' | 'never'): Promise<Setting<T | null> | null> {
        // Cerco l'impostazione nel database
        const { values } = await sqlite.query('SELECT value FROM settings WHERE name = ?', [ name ]);

        // Se non l'ho trovata
        if(values == undefined || values.length === 0) {
            if(strict === 'always')
                throw new Error('Setting not found');

            if(strict === undefined || strict === 'cast')
                return new Setting(name, null);

            // Altrimenti restituisco null
            return null;
        }

        // Restituisco l'impostazione
        return new Setting(name, values[0].value);
    }

    async set(sqlite: SQLiteService, value?: T): Promise<void> {
        await sqlite.run('REPLACE INTO settings (name, value) VALUES (?, ?)', [ this._name, value || this._value ]);
        this._value = (value || this._value);
    }
}