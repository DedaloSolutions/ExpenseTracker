package solutions.dedalo.expensetracker

import android.app.NotificationManager
import android.content.Context
import java.time.Instant
import java.time.ZoneId
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import solutions.dedalo.expensetracker.places.PlacesStore
import solutions.dedalo.expensetracker.places.ReminderPlace
import solutions.dedalo.expensetracker.places.ReminderRules
import solutions.dedalo.expensetracker.places.Reminders
import solutions.dedalo.expensetracker.places.Trigger
import solutions.dedalo.expensetracker.places.Visit

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class RemindersTest {
    private val context: Context = RuntimeEnvironment.getApplication()
    private val zone = ZoneId.of("Europe/Rome")
    private val reminders = Reminders(context)
    private val market = ReminderPlace("a", "Esselunga", 45.0, 9.0, "Spesa")
    private val bar = ReminderPlace("b", "", 45.1, 9.1, "")

    private fun at(time: String): Instant = Instant.parse("2026-12-28T$time:00+01:00")
    private fun notifications() = context.getSystemService(NotificationManager::class.java).activeNotifications

    @Before
    fun setUp() {
        reminders.store.places = listOf(market, bar)
    }

    private fun remind(trigger: Trigger = Trigger.EXIT, entered: String = "10:00", now: String = "10:30", expense: String? = null, sent: Int = 0, reminded: Boolean = false) =
        ReminderRules.shouldRemind(trigger, Visit(at(entered), reminded), expense?.let(::at), sent, at(now), zone)

    @Test
    fun `avvisa solo quando serve`() {
        assertTrue(remind())
        assertTrue(remind(expense = "09:59"))
        assertFalse("spesa già inserita", remind(expense = "10:20"))
        assertFalse("solo di passaggio", remind(now = "10:04"))
        assertFalse("casa o lavoro", remind(entered = "09:00", now = "17:30"))
        assertFalse("già avvisato", remind(reminded = true))
        assertFalse("limite giornaliero", remind(sent = 3))
        assertFalse("notte", remind(entered = "21:30", now = "22:05"))
        assertTrue(remind(Trigger.LONG_STAY, now = "11:00"))
        assertFalse("ingresso mai visto", ReminderRules.shouldRemind(Trigger.EXIT, null, null, 0, at("10:00"), zone))
    }

    @Test
    fun `una nuova registrazione non fa ripartire la visita`() {
        val visit = Visit(at("10:00"), true)
        assertEquals(visit, ReminderRules.enter(visit, at("10:40")))
        assertEquals(Visit(at("20:00")), ReminderRules.enter(visit, at("20:00")))
    }

    @Test
    fun `manda un solo promemoria per visita, con luogo, categoria e tre azioni`() {
        reminders.onEnter("a", at("10:00"))
        reminders.onTrigger("a", Trigger.LONG_STAY, at("11:00"), zone)
        reminders.onTrigger("a", Trigger.EXIT, at("11:20"), zone)

        val notification = notifications().single().notification
        assertEquals("Hai una spesa da inserire per Esselunga?", notification.extras.getString("android.title"))
        assertEquals("Tocca per aggiungerla. Ultima categoria: Spesa.", notification.extras.getString("android.text"))
        assertEquals(listOf("Aggiungi", "Non ora", "Ignora questo luogo"), notification.actions.map { it.title.toString() })
        assertEquals(1, reminders.store.sentOn(at("11:00").atZone(zone).toLocalDate()))

        // Una visita successiva può avvisare di nuovo
        assertNull(reminders.store.visit("a"))
    }

    @Test
    fun `inserire la spesa toglie il promemoria e ne evita altri`() {
        reminders.onEnter("a", at("10:00"))
        reminders.onTrigger("a", Trigger.EXIT, at("10:30"), zone)
        assertEquals(1, notifications().size)

        reminders.onEnter("b", at("10:40"))
        reminders.onExpenseAdded(at("10:50"))
        assertEquals(0, notifications().size)
        reminders.onTrigger("b", Trigger.EXIT, at("11:00"), zone)
        assertEquals(0, notifications().size)
    }

    @Test
    fun `un luogo ignorato non avvisa più e viene riferito all'app una volta sola`() {
        reminders.store.ignore("a")
        reminders.onEnter("a", at("10:00"))
        reminders.onTrigger("a", Trigger.EXIT, at("10:30"), zone)

        assertEquals(0, notifications().size)
        assertEquals(listOf(bar), reminders.store.places)
        assertEquals(setOf("a"), reminders.store.takeIgnored())
        assertEquals(emptySet<String>(), reminders.store.takeIgnored())
    }

    @Test
    fun `disattivando i promemoria non restano posizioni salvate`() {
        reminders.onEnter("a", at("10:00"))
        reminders.setPlaces(emptyList(), "it-IT")
        assertEquals(emptyList<ReminderPlace>(), PlacesStore(context).places)
        assertNull(PlacesStore(context).visit("a"))
    }
}
