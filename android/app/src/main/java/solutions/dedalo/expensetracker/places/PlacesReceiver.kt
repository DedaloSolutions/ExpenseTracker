package solutions.dedalo.expensetracker.places

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import com.google.android.gms.location.Geofence
import com.google.android.gms.location.GeofencingEvent
import com.google.android.gms.tasks.Task

/** Eventi che arrivano ad app chiusa: luoghi, pulsanti della notifica e riavvio del telefono. */
class PlacesReceiver : BroadcastReceiver() {

    override fun onReceive(context: Context, intent: Intent) {
        val reminders = Reminders(context.applicationContext)
        val placeId = intent.data?.schemeSpecificPart

        when (intent.action) {
            ACTION_GEOFENCE -> GeofencingEvent.fromIntent(intent)?.let { handle(reminders, it) }
            ACTION_DISMISS -> placeId?.let(reminders::cancel)
            ACTION_IGNORE -> placeId?.let { finishAfter(reminders.ignore(it)) }
            Intent.ACTION_BOOT_COMPLETED, Intent.ACTION_MY_PACKAGE_REPLACED -> finishAfter(reminders.register(force = true))
        }
    }

    private fun handle(reminders: Reminders, event: GeofencingEvent) {
        // Localizzazione spenta: Android ha tolto i geofence, che si registrano di nuovo alla prossima apertura
        if (event.hasError()) {
            reminders.store.registration = null
            return
        }

        for (geofence in event.triggeringGeofences.orEmpty())
            when (event.geofenceTransition) {
                Geofence.GEOFENCE_TRANSITION_ENTER -> reminders.onEnter(geofence.requestId)
                Geofence.GEOFENCE_TRANSITION_DWELL -> reminders.onTrigger(geofence.requestId, Trigger.LONG_STAY)
                Geofence.GEOFENCE_TRANSITION_EXIT -> reminders.onTrigger(geofence.requestId, Trigger.EXIT)
            }
    }

    /** Tiene vivo il processo finché Google Play Services non ha risposto. */
    private fun finishAfter(task: Task<*>) {
        val result = goAsync()
        task.addOnCompleteListener { result.finish() }
    }

    companion object {
        const val ACTION_GEOFENCE = "solutions.dedalo.expensetracker.GEOFENCE"
        const val ACTION_DISMISS = "solutions.dedalo.expensetracker.DISMISS_REMINDER"
        const val ACTION_IGNORE = "solutions.dedalo.expensetracker.IGNORE_PLACE"
    }
}
