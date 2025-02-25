import { inject, runInInjectionContext } from "@angular/core";
import { SQLiteService } from "src/providers";
import Expense from "./expense.model";

export default class Category {
    
    constructor(public id: number, public name: string) { }


    static async getList(sqlite: SQLiteService): Promise<Category[]> {
        // Ottengo le spese nel database
        const { values } = await sqlite.query(`SELECT category.id, category.name FROM category`);

        // Se non ho trovato alcun risultato, restituisco un'array vuoto
        if(values == undefined)
            return [];

        // Altrimenti restituisco i valori, mappandoli in istanze di Spese
        return values.map((value) => new Category(value.id, value.name));
    }

    static async add(sqlite: SQLiteService, { name }: Omit<Category, 'id'>): Promise<Category> {
        // Eseguo l'inserimento nel database
        const { changes } = await sqlite.run(
            `INSERT INTO category (name) VALUES (?);`,
            [ name ]
        );

        // Se non è stata inserita alcuna riga, restituisco un errore
        if(changes?.lastId == undefined)
            throw new Error('Error while inserting the category');

        // Restituisco l'istanza della spesa appena creata
        return new Category(changes.lastId, name);
    }

    static async edit(sqlite: SQLiteService, id: number, { name }: Partial<Omit<Category, 'id'>>): Promise<Category> {
        // Ottengo la categoria salvata nel database
        const { values } = await sqlite.query(`SELECT 
                                                    category.id,
                                                    category.name
                                                FROM category
                                                WHERE id = ?`,
                                                [ id ]);

        // Verifico di averla trovata
        if(values == undefined || values.length === 0)
            throw new Error('Category not found');

        // Estrapolo la categoria caricata dal database
        const value = values[0];
        const category = new Category(value.id, value.name);


        // Costruisco la query di aggiornamento
        let query: string = 'UPDATE category SET ';
        const params: any[] = [];

        // Data
        if(name != undefined && name !== category.name) {
            query += 'name = ? ';
            params.push(name);

            category.name = name;
        }

        // Se nessun parametro è specificato
        if(params.length === 0)
            // Restituisco la categoria, non modificata
            return category;
        
        // Inserisco la condizione per modificare solo la categoria interessata
        query += 'WHERE id = ?';
        params.push(id);


        // Aggiorno la spesa sul database
        await sqlite.run(query, params);

        // Restituisco la categoria
        return category;
    }

    static async remove(sqlite: SQLiteService, id: number): Promise<void> {
        // Elimino la categoria dal database locale
        await sqlite.run('DELETE FROM category WHERE id = ?', [ id ]);
    }
}