package solutions.dedalo.expensetracker.places

import android.annotation.SuppressLint
import android.content.Intent
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.google.android.gms.location.CurrentLocationRequest
import com.google.android.gms.location.LocationServices
import com.google.android.gms.location.Priority

/** Collega l'app web a posizione e promemoria. L'interfaccia TypeScript è in app/utils/places-plugin.ts. */
@CapacitorPlugin(name = "Places")
class PlacesPlugin : Plugin() {
    private val reminders by lazy { Reminders(context.applicationContext) }

    @SuppressLint("MissingPermission")
    @PluginMethod
    fun position(call: PluginCall) {
        if (!reminders.canLocate()) {
            call.resolve()
            return
        }

        val request = CurrentLocationRequest.Builder()
            .setPriority(Priority.PRIORITY_HIGH_ACCURACY)
            .setMaxUpdateAgeMillis(60_000)
            .setDurationMillis(15_000)
            .build()

        LocationServices.getFusedLocationProviderClient(context).getCurrentLocation(request, null)
            .addOnSuccessListener { location ->
                if (location == null || !location.hasAccuracy())
                    call.resolve()
                else
                    call.resolve(
                        JSObject().put("latitude", location.latitude).put("longitude", location.longitude).put("accuracy", location.accuracy.toDouble())
                    )
            }
            .addOnFailureListener { call.reject(it.message ?: "Position unavailable") }
    }

    @PluginMethod
    fun setReminders(call: PluginCall) {
        val places = ReminderPlace.listFromJson(call.getArray("places", JSArray())!!)

        reminders.setPlaces(places, call.getString("language") ?: "it-IT")
            .addOnSuccessListener { call.resolve() }
            .addOnFailureListener { call.reject(it.message ?: "Geofencing unavailable") }
    }

    @PluginMethod
    fun expenseAdded(call: PluginCall) {
        reminders.onExpenseAdded()
        call.resolve()
    }

    @PluginMethod
    fun takeIgnored(call: PluginCall) = call.resolve(JSObject().put("ids", JSArray(reminders.store.takeIgnored())))

    /** Richiamato da Capacitor sia all'avvio sia quando l'app è già aperta. */
    override fun handleOnNewIntent(intent: Intent) {
        val placeId = intent.data?.schemeSpecificPart
        val isRepeated = intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY != 0

        if (intent.action == Reminders.ACTION_REMINDER && placeId != null && !isRepeated) {
            // I pulsanti della notifica non la chiudono da soli
            reminders.cancel(placeId)
            notifyListeners("openReminder", JSObject().put("placeId", placeId), true)
        }
    }
}
