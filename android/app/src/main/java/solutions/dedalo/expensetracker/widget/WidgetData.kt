package solutions.dedalo.expensetracker.widget

import android.content.Context
import androidx.core.content.edit
import java.time.LocalDate
import org.json.JSONObject

/**
 * Riepilogo ricevuto dall'app. Contiene i totali per giorno, non i risultati:
 * così il widget resta giusto anche se cambia il giorno ad app chiusa.
 */
data class WidgetData(
    /** Centesimi spesi per giorno (YYYY-MM-DD), dal mese dell'ultimo aggiornamento in poi. */
    val days: Map<String, Long>,
    val language: String,
    val hideAmounts: Boolean,
    /** Nome dello spazio mostrato, vuoto se ce n'è uno solo. */
    val space: String = ""
) {
    fun todayCents(today: LocalDate): Long = days[today.toString()] ?: 0

    /** Come nell'app, comprende le spese già inserite per i prossimi giorni del mese. */
    fun monthCents(today: LocalDate): Long {
        val month = today.toString().substring(0, 7)
        return days.filterKeys { it.startsWith(month) }.values.sum()
    }

    fun save(context: Context) = preferences(context).edit {
        putString(DAYS, JSONObject(days).toString())
        putString(LANGUAGE, language)
        putBoolean(HIDE_AMOUNTS, hideAmounts)
        putString(SPACE, space)
    }

    companion object {
        private const val DAYS = "days"
        private const val LANGUAGE = "language"
        private const val HIDE_AMOUNTS = "hideAmounts"
        private const val SPACE = "space"

        private fun preferences(context: Context) =
            context.getSharedPreferences("widget", Context.MODE_PRIVATE)

        /** @return Null finché l'app non è stata aperta almeno una volta */
        fun load(context: Context): WidgetData? {
            val preferences = preferences(context)
            val days = preferences.getString(DAYS, null) ?: return null

            return WidgetData(
                parseDays(JSONObject(days)),
                preferences.getString(LANGUAGE, null) ?: "it-IT",
                preferences.getBoolean(HIDE_AMOUNTS, false),
                preferences.getString(SPACE, null).orEmpty()
            )
        }

        fun parseDays(json: JSONObject): Map<String, Long> =
            json.keys().asSequence().associateWith(json::getLong)
    }
}
