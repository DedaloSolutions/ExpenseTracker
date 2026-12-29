package solutions.dedalo.expensetracker.places

import java.time.Duration
import java.time.Instant
import java.time.ZoneId

enum class Trigger { EXIT, LONG_STAY }

/** Permanenza in corso in un luogo. */
data class Visit(val enteredAt: Instant, val isReminded: Boolean = false)

/** Decide se un promemoria è utile. Nel dubbio non disturba. */
object ReminderRules {
    /** Più breve: probabilmente si è solo passati davanti. */
    val MINIMUM_STAY: Duration = Duration.ofMinutes(5)
    /** Più lunga: non è una spesa, è casa o lavoro. */
    val MAXIMUM_STAY: Duration = Duration.ofHours(6)
    val LONG_STAY: Duration = Duration.ofHours(1)
    const val DAILY_LIMIT = 3
    private val ACTIVE_HOURS = 8..21

    fun shouldRemind(
        trigger: Trigger,
        visit: Visit?,
        lastExpenseAt: Instant?,
        sentToday: Int,
        now: Instant,
        zone: ZoneId
    ): Boolean {
        if (visit == null || visit.isReminded || sentToday >= DAILY_LIMIT || now.atZone(zone).hour !in ACTIVE_HOURS)
            return false

        if (lastExpenseAt != null && lastExpenseAt >= visit.enteredAt)
            return false

        val stay = Duration.between(visit.enteredAt, now)
        return stay <= MAXIMUM_STAY && (trigger == Trigger.LONG_STAY || stay >= MINIMUM_STAY)
    }

    /**
     * Android ripete l'ingresso quando i luoghi vengono registrati di nuovo: la visita in corso non riparte da capo.
     * Una visita troppo vecchia è invece un'uscita mai segnalata, ad esempio a telefono spento.
     */
    fun enter(current: Visit?, now: Instant): Visit =
        current?.takeIf { Duration.between(it.enteredAt, now) <= MAXIMUM_STAY } ?: Visit(now)
}
