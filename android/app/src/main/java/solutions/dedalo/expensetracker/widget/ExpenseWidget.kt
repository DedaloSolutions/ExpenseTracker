package solutions.dedalo.expensetracker.widget

import android.app.AlarmManager
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.util.SizeF
import android.widget.RemoteViews
import java.text.NumberFormat
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Currency
import java.util.Locale
import solutions.dedalo.expensetracker.MainActivity
import solutions.dedalo.expensetracker.R
import solutions.dedalo.expensetracker.localized

/** Totale del mese, spesa di oggi e pulsante per aggiungerne una. */
class ExpenseWidget : AppWidgetProvider() {

    override fun onReceive(context: Context, intent: Intent) {
        when (intent.action) {
            ACTION_REFRESH, Intent.ACTION_TIME_CHANGED, Intent.ACTION_TIMEZONE_CHANGED -> refresh(context)
            else -> super.onReceive(context, intent)
        }
    }

    // Richiamata anche dopo il riavvio del telefono e l'aggiornamento dell'app
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
        ids.forEach { manager.updateAppWidget(it, render(context, manager.getAppWidgetOptions(it))) }
        scheduleMidnight(context)
    }

    override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, options: Bundle) {
        manager.updateAppWidget(id, render(context, options))
    }

    override fun onDisabled(context: Context) {
        context.getSystemService(AlarmManager::class.java).cancel(refreshIntent(context))
    }

    companion object {
        const val ACTION_ADD = "solutions.dedalo.expensetracker.ADD_EXPENSE"
        private const val ACTION_REFRESH = "solutions.dedalo.expensetracker.REFRESH_WIDGET"

        private val COMPACT = SizeF(140f, 40f)
        private val FULL = SizeF(150f, 110f)

        fun component(context: Context) = ComponentName(context, ExpenseWidget::class.java)

        fun refresh(context: Context) {
            val manager = AppWidgetManager.getInstance(context)
            val ids = manager.getAppWidgetIds(component(context))

            if (ids.isNotEmpty())
                ExpenseWidget().onUpdate(context, manager, ids)
        }

        /** A mezzanotte "oggi" riparte da zero. Non serve essere precisi, né svegliare il telefono. */
        private fun scheduleMidnight(context: Context) {
            val midnight = LocalDate.now().plusDays(1).atStartOfDay(ZoneId.systemDefault()).toInstant().toEpochMilli()
            context.getSystemService(AlarmManager::class.java).set(AlarmManager.RTC, midnight + 1000, refreshIntent(context))
        }

        private fun refreshIntent(context: Context) = PendingIntent.getBroadcast(
            context, 0, Intent(context, ExpenseWidget::class.java).setAction(ACTION_REFRESH), PENDING_INTENT_FLAGS
        )

        private fun openIntent(context: Context, action: String) = PendingIntent.getActivity(
            context,
            0,
            Intent(context, MainActivity::class.java).setAction(action).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
            PENDING_INTENT_FLAGS
        )

        private const val PENDING_INTENT_FLAGS = PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT

        private fun render(context: Context, options: Bundle): RemoteViews {
            // Da Android 12 è il launcher a scegliere la versione adatta, anche mentre si ridimensiona
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S)
                return RemoteViews(mapOf(
                    COMPACT to render(context, R.layout.widget_compact),
                    FULL to render(context, R.layout.widget_full)
                ))

            // In verticale il widget misura larghezza minima × altezza massima
            val isFull = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH) >= FULL.width &&
                options.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT) >= FULL.height

            return render(context, if (isFull) R.layout.widget_full else R.layout.widget_compact)
        }

        internal fun render(context: Context, layout: Int, today: LocalDate = LocalDate.now()): RemoteViews {
            val data = WidgetData.load(context)
            val locale = Locale.forLanguageTag(data?.language ?: "it-IT")
            val strings = context.localized(locale.toLanguageTag())
            val month = today.format(DateTimeFormatter.ofPattern("LLLL", locale)).replaceFirstChar { it.titlecase(locale) }

            val money = NumberFormat.getCurrencyInstance(locale).apply { currency = Currency.getInstance("EUR") }

            fun RemoteViews.setAmount(view: Int, cents: Long?) {
                val isHidden = data?.hideAmounts == true
                setTextViewText(view, if (cents == null) "–" else if (isHidden) "•••" else money.format(cents / 100.0))
                setContentDescription(view, if (isHidden) strings.getString(R.string.widget_hidden) else null)
            }

            return RemoteViews(context.packageName, layout).apply {
                setTextViewText(R.id.widget_month_label, listOf(month, data?.space.orEmpty()).filter { it.isNotEmpty() }.joinToString(" · "))
                setAmount(R.id.widget_month, data?.monthCents(today))

                if (layout == R.layout.widget_full) {
                    setTextViewText(R.id.widget_today_label, strings.getString(R.string.widget_today))
                    setAmount(R.id.widget_today, data?.todayCents(today))
                }

                setContentDescription(R.id.widget_add, strings.getString(R.string.widget_add))
                setOnClickPendingIntent(R.id.widget_add, openIntent(context, ACTION_ADD))
                setOnClickPendingIntent(R.id.widget_root, openIntent(context, Intent.ACTION_MAIN))
            }
        }
    }
}
