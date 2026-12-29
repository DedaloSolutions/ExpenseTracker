package solutions.dedalo.expensetracker

import android.os.Bundle
import androidx.activity.enableEdgeToEdge
import com.getcapacitor.BridgeActivity
import solutions.dedalo.expensetracker.places.PlacesPlugin
import solutions.dedalo.expensetracker.widget.WidgetPlugin

class MainActivity : BridgeActivity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        registerPlugin(WidgetPlugin::class.java)
        registerPlugin(PermissionsPlugin::class.java)
        registerPlugin(PlacesPlugin::class.java)
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
    }
}
