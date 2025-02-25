import { SQLiteService } from "src/providers";
import Category from "./category.model";

export default class Total {

    constructor(public category: Category, public price: number) { }


    static async getList(sqlite: SQLiteService, year: number, monthIndex: number): Promise<Total[]> {
        const isAnnual = monthIndex === 12;
        const filterValue = isAnnual 
            ? `${year}`
            : `${year}-${((monthIndex + 1) < 10 ? '0' : '') + (monthIndex + 1)}`;
        
        const { values } = await sqlite.query(
            `SELECT 
                c.id,
                c.name,
                SUM(e.price) AS total
            FROM
                expense e
            LEFT JOIN
                category c ON c.id = e.categoryId
            WHERE
                strftime(${isAnnual ? "'%Y'" : "'%Y-%m'"}, e.date) = '${filterValue}'
            GROUP BY
                c.id`,
            [ ]
        );
        
        return (values ?? []).map((value) => new Total(new Category(value.id, value.name), value.total));
    }
}