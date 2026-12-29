package solutions.dedalo.expensetracker

import android.Manifest
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.app.NotificationManagerCompat
import com.getcapacitor.JSObject
import com.getcapacitor.PermissionState
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission
import com.getcapacitor.annotation.PermissionCallback

/**
 * Permessi di Android. Dopo un paio di rifiuti il sistema non mostra più la richiesta: lo stato "blocked"
 * permette all'app di accorgersene. L'interfaccia TypeScript è in app/utils/permissions-plugin.ts.
 */
@CapacitorPlugin(
    name = "AppPermissions",
    permissions = [
        Permission(alias = "location", strings = [Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION]),
        Permission(alias = "background", strings = [Manifest.permission.ACCESS_BACKGROUND_LOCATION]),
        Permission(alias = "notifications", strings = [Manifest.permission.POST_NOTIFICATIONS]),
        Permission(alias = "camera", strings = [Manifest.permission.CAMERA])
    ]
)
class PermissionsPlugin : Plugin() {

    /** Le versioni più vecchie di Android non hanno tutti i permessi separati. */
    private fun exists(alias: String) = when (alias) {
        "background" -> Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q
        "notifications" -> Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
        else -> true
    }

    private fun state(alias: String): String {
        val state = when {
            exists(alias) -> getPermissionState(alias)
            alias == "background" -> getPermissionState("location")
            else -> PermissionState.GRANTED
        }

        // Le notifiche si possono spegnere dalle impostazioni anche con il permesso concesso
        if (alias == "notifications" && state == PermissionState.GRANTED && !NotificationManagerCompat.from(context).areNotificationsEnabled())
            return "blocked"

        return when (state) {
            PermissionState.GRANTED -> "granted"
            PermissionState.DENIED -> "blocked"
            else -> "prompt"
        }
    }

    private fun alias(call: PluginCall): String? =
        call.getString("permission")?.takeIf { it in ALIASES }.also { if (it == null) call.reject("Unknown permission") }

    private fun resolve(call: PluginCall, alias: String) = call.resolve(JSObject().put("state", state(alias)))

    @PluginMethod
    fun check(call: PluginCall) {
        resolve(call, alias(call) ?: return)
    }

    @PluginMethod
    fun request(call: PluginCall) {
        val alias = alias(call) ?: return

        if (exists(alias) && state(alias) == "prompt")
            requestPermissionForAlias(alias, call, "onResult")
        else
            resolve(call, alias)
    }

    @PermissionCallback
    fun onResult(call: PluginCall) = resolve(call, call.getString("permission")!!)

    @PluginMethod
    fun openSettings(call: PluginCall) {
        val intent = if (call.getString("permission") == "notifications")
            Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
        else
            Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", context.packageName, null))

        activity.startActivity(intent)
        call.resolve()
    }

    companion object {
        private val ALIASES = setOf("location", "background", "notifications", "camera")
    }
}
