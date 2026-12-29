package solutions.dedalo.expensetracker.places

import android.Manifest
import android.annotation.SuppressLint
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import com.google.android.gms.location.Geofence
import com.google.android.gms.location.GeofencingRequest
import com.google.android.gms.location.LocationServices
import com.google.android.gms.tasks.Task
import com.google.android.gms.tasks.Tasks
import java.time.Duration
import java.time.Instant
import java.time.ZoneId
import solutions.dedalo.expensetracker.MainActivity
import solutions.dedalo.expensetracker.R
import solutions.dedalo.expensetracker.localized

/** Sorveglia i luoghi abituali con i geofence di Android, senza tenere acceso il GPS. */
class Reminders(private val context: Context) {
    val store = PlacesStore(context)

    fun canLocate(): Boolean = isGranted(Manifest.permission.ACCESS_FINE_LOCATION)

    fun canWatch(): Boolean = canLocate() &&
        (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q || isGranted(Manifest.permission.ACCESS_BACKGROUND_LOCATION))

    fun canNotify(): Boolean = NotificationManagerCompat.from(context).areNotificationsEnabled()

    private fun isGranted(permission: String) =
        ContextCompat.checkSelfPermission(context, permission) == PackageManager.PERMISSION_GRANTED

    fun setPlaces(places: List<ReminderPlace>, language: String): Task<*> {
        if (places.isEmpty()) {
            val hadPlaces = store.registration != null
            store.places.forEach { cancel(it.id) }
            store.clear()
            return if (hadPlaces) LocationServices.getGeofencingClient(context).removeGeofences(geofenceIntent()) else Tasks.forResult(null)
        }

        store.places = places
        store.language = language
        return register(force = false)
    }

    /** @param force Vero dopo un riavvio, quando Android ha dimenticato tutti i geofence */
    @SuppressLint("MissingPermission")
    fun register(force: Boolean): Task<*> {
        val places = store.places

        if (places.isEmpty() || !canWatch())
            return Tasks.forResult(null)

        val key = places.map { "${it.id}:${it.latitude}:${it.longitude}" }.sorted().joinToString()
        val now = System.currentTimeMillis()
        val isRecent = store.registration?.let { it.first == key && now - it.second in 0..REGISTRATION_LIFETIME.toMillis() } == true

        if (!force && isRecent)
            return Tasks.forResult(null)

        val request = GeofencingRequest.Builder()
            .setInitialTrigger(GeofencingRequest.INITIAL_TRIGGER_ENTER)
            .addGeofences(places.map { place ->
                Geofence.Builder()
                    .setRequestId(place.id)
                    .setCircularRegion(place.latitude, place.longitude, GEOFENCE_RADIUS)
                    .setExpirationDuration(Geofence.NEVER_EXPIRE)
                    .setTransitionTypes(Geofence.GEOFENCE_TRANSITION_ENTER or Geofence.GEOFENCE_TRANSITION_DWELL or Geofence.GEOFENCE_TRANSITION_EXIT)
                    .setLoiteringDelay(ReminderRules.LONG_STAY.toMillis().toInt())
                    .setNotificationResponsiveness(RESPONSIVENESS)
                    .build()
            })
            .build()

        val client = LocationServices.getGeofencingClient(context)
        // Prima si tolgono i vecchi: potrebbero esserci luoghi eliminati o ignorati
        return client.removeGeofences(geofenceIntent())
            .continueWithTask { client.addGeofences(request, geofenceIntent()) }
            .addOnSuccessListener { store.registration = key to now }
    }

    fun onEnter(placeId: String, now: Instant = Instant.now()) {
        if (store.places.any { it.id == placeId })
            store.setVisit(placeId, ReminderRules.enter(store.visit(placeId), now))
    }

    fun onTrigger(placeId: String, trigger: Trigger, now: Instant = Instant.now(), zone: ZoneId = ZoneId.systemDefault()) {
        val place = store.places.find { it.id == placeId } ?: return
        val visit = store.visit(placeId)
        val today = now.atZone(zone).toLocalDate()

        if (canNotify() && ReminderRules.shouldRemind(trigger, visit, store.lastExpenseAt, store.sentOn(today), now, zone)) {
            notify(place, trigger)
            store.countSent(today)
            store.setVisit(placeId, visit?.copy(isReminded = true))
        }

        if (trigger == Trigger.EXIT)
            store.setVisit(placeId, null)
    }

    fun onExpenseAdded(now: Instant = Instant.now()) {
        store.lastExpenseAt = now
        store.places.forEach { cancel(it.id) }
    }

    fun ignore(placeId: String): Task<*> {
        cancel(placeId)
        store.ignore(placeId)
        return LocationServices.getGeofencingClient(context).removeGeofences(listOf(placeId))
    }

    fun cancel(placeId: String) = NotificationManagerCompat.from(context).cancel(placeId, NOTIFICATION_ID)

    @SuppressLint("MissingPermission")
    private fun notify(place: ReminderPlace, trigger: Trigger) {
        val strings = context.localized(store.language)
        val manager = NotificationManagerCompat.from(context)

        manager.createNotificationChannel(
            NotificationChannel(CHANNEL, strings.getString(R.string.reminder_channel), NotificationManager.IMPORTANCE_DEFAULT)
        )

        val title = when {
            trigger == Trigger.LONG_STAY && place.name.isNotEmpty() -> strings.getString(R.string.reminder_stay_named, place.name)
            trigger == Trigger.LONG_STAY -> strings.getString(R.string.reminder_stay)
            place.name.isNotEmpty() -> strings.getString(R.string.reminder_exit_named, place.name)
            else -> strings.getString(R.string.reminder_exit)
        }
        val text = if (place.categoryName.isEmpty()) strings.getString(R.string.reminder_text)
        else strings.getString(R.string.reminder_text_category, place.categoryName)

        val notification = NotificationCompat.Builder(context, CHANNEL)
            .setSmallIcon(R.drawable.ic_notification)
            .setColor(ContextCompat.getColor(context, R.color.ic_launcher_background))
            .setContentTitle(title)
            .setContentText(text)
            .setCategory(NotificationCompat.CATEGORY_REMINDER)
            // Sulla schermata di blocco il luogo non si legge, se l'utente nasconde i contenuti sensibili
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
            .setAutoCancel(true)
            .setContentIntent(addIntent(place.id))
            .addAction(0, strings.getString(R.string.reminder_add), addIntent(place.id))
            .addAction(0, strings.getString(R.string.reminder_later), actionIntent(PlacesReceiver.ACTION_DISMISS, place.id))
            .addAction(0, strings.getString(R.string.reminder_ignore), actionIntent(PlacesReceiver.ACTION_IGNORE, place.id))
            .build()

        manager.notify(place.id, NOTIFICATION_ID, notification)
    }

    // L'indirizzo nei dati distingue gli intent di luoghi diversi, che altrimenti per Android sarebbero uguali
    private fun addIntent(placeId: String): PendingIntent = PendingIntent.getActivity(
        context,
        0,
        Intent(context, MainActivity::class.java).setAction(ACTION_REMINDER).setData(Uri.fromParts("place", placeId, null))
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
        PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
    )

    private fun actionIntent(action: String, placeId: String): PendingIntent = PendingIntent.getBroadcast(
        context,
        0,
        Intent(context, PlacesReceiver::class.java).setAction(action).setData(Uri.fromParts("place", placeId, null)),
        PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
    )

    /** Modificabile, perché è Google Play Services a inserirvi il luogo e il tipo di evento. */
    private fun geofenceIntent(): PendingIntent = PendingIntent.getBroadcast(
        context,
        0,
        Intent(context, PlacesReceiver::class.java).setAction(PlacesReceiver.ACTION_GEOFENCE),
        PendingIntent.FLAG_UPDATE_CURRENT or if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) PendingIntent.FLAG_MUTABLE else 0
    )

    companion object {
        const val ACTION_REMINDER = "solutions.dedalo.expensetracker.ADD_EXPENSE_AT_PLACE"
        private const val CHANNEL = "reminders"
        private const val NOTIFICATION_ID = 1
        /** Metri: sotto i 150 Android riconosce entrate e uscite in modo poco affidabile. */
        private const val GEOFENCE_RADIUS = 150f
        /** Android può raggruppare gli eventi per consumare meno batteria. */
        private const val RESPONSIVENESS = 60_000
        /** Ogni tanto si registrano di nuovo: Android può scartarli, ad esempio se si spegne la localizzazione. */
        private val REGISTRATION_LIFETIME: Duration = Duration.ofHours(24)
    }
}
