package ro.radiocrestin.churchhub.keyboardinset

import android.app.Activity
import android.view.View
import android.webkit.WebView
import androidx.core.graphics.Insets
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Plugin

/** Ends the app's content above the on-screen keyboard, whatever its height. */
@TauriPlugin
class KeyboardInsetPlugin(private val activity: Activity) : Plugin(activity) {
    override fun load(webView: WebView) {
        super.load(webView)
        val content = activity.findViewById<View>(android.R.id.content)
        ViewCompat.setOnApplyWindowInsetsListener(content) { view, insets ->
            val keyboard = insets.getInsets(WindowInsetsCompat.Type.ime())
            view.setPadding(0, 0, 0, keyboard.bottom)
            // Taken care of here: a WebView that shrinks its page for the
            // keyboard by itself must not do it a second time.
            WindowInsetsCompat.Builder(insets)
                .setInsets(WindowInsetsCompat.Type.ime(), Insets.NONE)
                .build()
        }
        ViewCompat.requestApplyInsets(content)
    }
}
