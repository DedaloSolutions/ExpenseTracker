package solutions.dedalo.expensetracker

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.view.View
import android.widget.FrameLayout
import android.widget.TextView
import java.io.File
import java.time.LocalDate
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import solutions.dedalo.expensetracker.widget.ExpenseWidget
import solutions.dedalo.expensetracker.widget.WidgetData

@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [35], qualifiers = "xxhdpi")
class WidgetTest {

    private val context: Context = RuntimeEnvironment.getApplication()
    private val today = LocalDate.of(2026, 12, 28)
    private val days = mapOf("2026-12-01" to 122_020L, "2026-12-28" to 1_250L, "2026-12-31" to 1_150L, "2027-01-02" to 500L)

    private fun save(language: String = "it-IT", hideAmounts: Boolean = false) =
        WidgetData(days, language, hideAmounts).save(context)

    /** Disegna il widget alla dimensione indicata, in dp, e ne salva l'immagine per controllarla a occhio. */
    private fun draw(layout: Int, width: Int, height: Int, name: String, day: LocalDate = today): View {
        val scale = context.resources.displayMetrics.density
        val view = ExpenseWidget.render(context, layout, day).apply(context, FrameLayout(context))
        val (w, h) = (width * scale).toInt() to (height * scale).toInt()
        view.measure(View.MeasureSpec.makeMeasureSpec(w, View.MeasureSpec.EXACTLY), View.MeasureSpec.makeMeasureSpec(h, View.MeasureSpec.EXACTLY))
        view.layout(0, 0, w, h)

        val bitmap = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888).also { view.draw(Canvas(it)) }
        val folder = File("build/widget").apply { mkdirs() }
        File(folder, "$name.png").outputStream().use { bitmap.compress(Bitmap.CompressFormat.PNG, 100, it) }
        return view
    }

    private fun View.text(id: Int) = findViewById<TextView>(id).text.toString().replace('\u00a0', ' ')

    @Test
    fun `calcola oggi e il mese anche se l'app resta chiusa`() {
        val data = WidgetData(days, "it-IT", false)
        assertEquals(124_420, data.monthCents(today))
        assertEquals(1_250, data.todayCents(today))
        assertEquals(0, data.todayCents(today.plusDays(1)))
        assertEquals(500, data.monthCents(LocalDate.of(2027, 1, 1)))
    }

    @Test
    fun `i dati salvati restano uguali`() {
        save("en-GB", hideAmounts = true)
        assertEquals(WidgetData(days, "en-GB", true), WidgetData.load(context))
    }

    @Test
    fun `mostra mese, totale e spesa di oggi`() {
        save()
        val view = draw(R.layout.widget_full, 200, 130, "full-light")
        assertEquals("Dicembre", view.text(R.id.widget_month_label))
        assertTrue(view.text(R.id.widget_month), Regex("""1\.?244,20 €""").matches(view.text(R.id.widget_month)))
        assertEquals("12,50 €", view.text(R.id.widget_today))
    }

    @Test
    fun `con più spazi indica quale sta mostrando`() {
        WidgetData(days, "it-IT", false, "Casa").save(context)
        assertEquals("Casa", WidgetData.load(context)?.space)
        assertEquals("Dicembre · Casa", draw(R.layout.widget_compact, 180, 56, "compact-space").text(R.id.widget_month_label))
    }

    @Test
    fun `un importo non viene mai tagliato`() {
        save()
        listOf(
            draw(R.layout.widget_full, 150, 110, "full-smallest"),
            draw(R.layout.widget_compact, 180, 56, "compact-light"),
            draw(R.layout.widget_compact, 140, 56, "compact-smallest")
        ).forEach {
            val amount = it.findViewById<TextView>(R.id.widget_month)
            assertTrue("larghezza", amount.layout.getLineWidth(0) <= amount.width)
            assertTrue("altezza", amount.layout.getLineBottom(0) <= amount.height)
        }
    }

    @Test
    @Config(qualifiers = "night-xxhdpi")
    fun `tema scuro, in inglese e con importi nascosti`() {
        save("en-GB", hideAmounts = true)
        val view = draw(R.layout.widget_full, 200, 130, "full-dark-hidden")
        assertEquals("December", view.text(R.id.widget_month_label))
        assertEquals("Today", view.text(R.id.widget_today_label))
        assertEquals("•••", view.text(R.id.widget_month))
        assertEquals("•••", view.text(R.id.widget_today))
        save()
        draw(R.layout.widget_full, 200, 130, "full-dark")
    }

    @Test
    fun `prima di aprire l'app non mostra un totale falso`() {
        val view = draw(R.layout.widget_full, 200, 130, "full-empty")
        assertEquals("–", view.text(R.id.widget_month))
    }
}
