package solutions.dedalo.expensetracker.places

import android.content.Context
import androidx.core.content.edit
import java.time.Instant
import java.time.LocalDate
import org.json.JSONArray
import org.json.JSONObject

data class ReminderPlace(
    val id: String,
    val name: String,
    val latitude: Double,
    val longitude: Double,
    val categoryName: String
) {
    fun toJson(): JSONObject = JSONObject()
        .put("id", id).put("name", name).put("latitude", latitude).put("longitude", longitude).put("categoryName", categoryName)

    companion object {
        fun fromJson(json: JSONObject) = ReminderPlace(
            json.getString("id"), json.getString("name"), json.getDouble("latitude"), json.getDouble("longitude"), json.getString("categoryName")
        )

        fun listFromJson(json: JSONArray): List<ReminderPlace> = List(json.length()) { fromJson(json.getJSONObject(it)) }
    }
}

/** Ciò che serve ai promemoria quando l'app è chiusa. Solo i luoghi sorvegliati, in uno spazio privato. */
class PlacesStore(context: Context) {
    private val preferences = context.getSharedPreferences("places", Context.MODE_PRIVATE)

    var places: List<ReminderPlace>
        get() = ReminderPlace.listFromJson(JSONArray(preferences.getString("places", "[]")))
        set(value) = preferences.edit { putString("places", JSONArray(value.map(ReminderPlace::toJson)).toString()) }

    var language: String
        get() = preferences.getString("language", null) ?: "it-IT"
        set(value) = preferences.edit { putString("language", value) }

    /** Coordinate registrate l'ultima volta con successo e quando: evita di rifarlo a ogni modifica. */
    var registration: Pair<String, Long>?
        get() = preferences.getString("registered", null)?.let { it to preferences.getLong("registeredAt", 0) }
        set(value) = preferences.edit {
            putString("registered", value?.first)
            putLong("registeredAt", value?.second ?: 0)
        }

    var lastExpenseAt: Instant?
        get() = preferences.getLong("lastExpenseAt", 0).takeIf { it > 0 }?.let(Instant::ofEpochMilli)
        set(value) = preferences.edit { putLong("lastExpenseAt", value?.toEpochMilli() ?: 0) }

    fun visit(placeId: String): Visit? {
        val enteredAt = preferences.getLong("visit.$placeId", 0)
        return if (enteredAt == 0L) null else Visit(Instant.ofEpochMilli(enteredAt), preferences.getBoolean("reminded.$placeId", false))
    }

    fun setVisit(placeId: String, visit: Visit?) = preferences.edit {
        if (visit == null) {
            remove("visit.$placeId")
            remove("reminded.$placeId")
        } else {
            putLong("visit.$placeId", visit.enteredAt.toEpochMilli())
            putBoolean("reminded.$placeId", visit.isReminded)
        }
    }

    fun sentOn(day: LocalDate): Int =
        if (preferences.getString("sentDay", null) == day.toString()) preferences.getInt("sentCount", 0) else 0

    fun countSent(day: LocalDate) {
        val count = sentOn(day) + 1
        preferences.edit {
            putString("sentDay", day.toString())
            putInt("sentCount", count)
        }
    }

    fun ignore(placeId: String) {
        places = places.filter { it.id != placeId }
        setVisit(placeId, null)
        preferences.edit { putStringSet("ignored", preferences.getStringSet("ignored", emptySet())!! + placeId) }
    }

    /** Da riportare nell'app, che è l'unica a scrivere nel database. */
    fun takeIgnored(): Set<String> {
        val ignored = preferences.getStringSet("ignored", emptySet())!!.toSet()
        preferences.edit { remove("ignored") }
        return ignored
    }

    /** Promemoria spenti: non deve restare traccia delle posizioni. I luoghi da ignorare non ancora letti sì. */
    fun clear() {
        val ignored = preferences.getStringSet("ignored", emptySet())!!.toSet()
        preferences.edit {
            clear()
            putStringSet("ignored", ignored)
        }
    }
}
