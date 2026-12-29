package solutions.dedalo.expensetracker

import android.content.Context
import android.content.res.Configuration
import java.util.Locale

/** Testi nella lingua scelta nell'app, che può essere diversa da quella del telefono. */
fun Context.localized(language: String): Context =
    createConfigurationContext(Configuration(resources.configuration).apply { setLocale(Locale.forLanguageTag(language)) })
