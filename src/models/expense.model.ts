import Category from "./category.model";
import { SQLiteService } from "src/providers";

export default class Expense {
    
    constructor(public id: number,
                public date: Date,
                public price: number,
                public note: string,
                public categoryId: number) { }
    
    
    static async getList(sqlite: SQLiteService, filters?: { start: Date, end: Date }): Promise<Expense[]> {
        // Ottengo le spese nel database
        const { values } = await sqlite.query(`SELECT 
                                                    expense.id,
                                                    expense.date,
                                                    expense.price,
                                                    notes,
                                                    expense.categoryId
                                                FROM expense
                                                ${filters == undefined ? '' : 'WHERE expense.date BETWEEN ? AND ?'};`,
                                                (filters == undefined) ? [] : [filters.start.toISOString(), filters.end.toISOString()]
                                            );

        // Se non ho trovato alcun risultato, restituisco un'array vuoto
        if(values == undefined)
            return [];

        // Altrimenti restituisco i valori, mappandoli in istanze di Spese
        return values.map(
            (value) => new Expense(
                value.id,
                new Date(value.date),
                value.price,
                value.notes,
                value.categoryId
            )
        )
    }

    static async add(sqlite: SQLiteService, { date, price, note, categoryId }: Omit<Expense, 'id'>): Promise<Expense> {
        // Eseguo l'inserimento nel database
        const { changes } = await sqlite.run(
            `INSERT INTO expense (date, price, notes, categoryId) VALUES (?, ?, ?, ?);`,
            [ date.toISOString(), price, note, categoryId ]
        );

        // Se non è stata inserita alcuna riga, restituisco un errore
        if(changes?.lastId == undefined)
            throw new Error('Error while inserting the expense');

        // Restituisco l'istanza della spesa appena creata
        return new Expense(changes.lastId, date, price, note, categoryId);
    }

    static async edit(sqlite: SQLiteService, id: number, { date, price, note, categoryId }: Partial<Omit<Expense, 'id'>>): Promise<Expense> {
        // Ottengo la spesa salvata nel database
        const { values } = await sqlite.query(`SELECT 
                                                    expense.id,
                                                    expense.date,
                                                    expense.price,
                                                    notes,
                                                    expense.categoryId
                                                FROM expense
                                                WHERE id = ?`,
                                                [ id ]);

        // Verifico di averla trovata
        if(values == undefined || values.length === 0)
            throw new Error('Expense not found');

        // Estrapolo la spesa caricata dal database
        const value = values[0];
        const expense = new Expense(value.id, new Date(value.date), value.price, value.note, value.categoryId);


        // Costruisco la query di aggiornamento
        let query: string = 'UPDATE expense SET ';
        const params: any[] = [];

        // Data
        if(date != undefined && date.getTime() !== expense.date.getTime()) {
            query += 'date = ? ';
            params.push(date);

            expense.date = date;
        }

        // Prezzo
        if(price != undefined && price !== expense.price) {
            // Aggiorno la query
            query += 'price = ? '
            params.push(price);

            // Imposto il nuovo prezzo nell'istanza
            expense.price = price;
        }

        // Note
        if(note != undefined && note !== expense.note) {
            // Aggiorno la query
            query += 'notes = ? ';
            params.push(note);

            // Imposto il nuovo prezzo nell'istanza
            expense.note = note;
        }

        // Categoria
        if(categoryId != undefined && categoryId !== expense.categoryId) {
            // Aggiorno la query
            query += 'categoryId = ? ';
            params.push(categoryId);

            // Imposto la nuova categoria nell'istanza
            expense.categoryId = categoryId;
        }

        // Se nessun parametro è specificato
        if(params.length === 0)
            // Restituisco la spesa, non modificata
            return expense;
        
        // Inserisco la condizione per modificare solo la spesa interessata
        query += 'WHERE id = ?';
        params.push(id);


        // Aggiorno la spesa sul database
        await sqlite.run(query, params);

        // Restituisco la spesa
        return expense;
    }

    static async remove(sqlite: SQLiteService, id: number): Promise<void> {
        // Elimino la spesa dal database locale
        await sqlite.run('DELETE FROM expense WHERE id = ?', [ id ]);
    }
}