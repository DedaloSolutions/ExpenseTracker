package solutions.dedalo.expensetracker.widget

import android.appwidget.AppWidgetManager
import android.content.Intent
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

/** Collega l'app web al widget. L'interfaccia TypeScript è in app/utils/widget.ts. */
@CapacitorPlugin(name = "Widget")
class WidgetPlugin : Plugin() {

    @PluginMethod
    fun update(call: PluginCall) {
        val days = call.getObject("days")
        val language = call.getString("language")

        if (days == null || language == null) {
            call.reject("days and language are required")
            return
        }

        WidgetData(
            WidgetData.parseDays(days),
            language,
            call.getBoolean("hideAmounts") == true,
            call.getString("space").orEmpty()
        ).save(context)
        ExpenseWidget.refresh(context)
        call.resolve()
    }

    @PluginMethod
    fun canPin(call: PluginCall) {
        call.resolve(JSObject().put("value", AppWidgetManager.getInstance(context).isRequestPinAppWidgetSupported))
    }

    /** Chiede ad Android di aggiungere il widget: l'utente conferma nella finestra di sistema. */
    @PluginMethod
    fun pin(call: PluginCall) {
        AppWidgetManager.getInstance(context).requestPinAppWidget(ExpenseWidget.component(context), null, null)
        call.resolve()
    }

    /** Richiamato da Capacitor sia all'avvio sia quando l'app è già aperta. */
    override fun handleOnNewIntent(intent: Intent) {
        // Riaprendo l'app dalle recenti Android ripete l'ultimo intent: non è un nuovo tocco sul widget
        val isRepeated = intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY != 0

        if (intent.action == ExpenseWidget.ACTION_ADD && !isRepeated)
            // Conservato finché l'app web non è pronta a riceverlo
            notifyListeners("addExpense", JSObject(), true)
    }
}
