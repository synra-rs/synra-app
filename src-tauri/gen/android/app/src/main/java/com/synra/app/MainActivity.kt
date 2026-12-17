package com.synra.app

import android.os.Bundle
import android.webkit.WebView
import androidx.activity.enableEdgeToEdge

class MainActivity : TauriActivity() {
  private var shellWebView: WebView? = null
  private val created = android.os.SystemClock.elapsedRealtime()
  private var viewCreated = 0L

  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)
    reserveSynraSafeArea { keyboardVisible ->
      shellWebView?.evaluateJavascript(
        "document.documentElement?.toggleAttribute('data-synra-ime-visible', $keyboardVisible)",
        null,
      )
    }
  }

  override fun onWebViewCreate(webView: WebView) {
    viewCreated = android.os.SystemClock.elapsedRealtime() - created
    super.onWebViewCreate(webView)
    configureSynraWebView(webView)
    shellWebView = webView
  }

  // Read only numeric timings after the normal fully drawn signal. No URL or document data is logged.
  override fun reportFullyDrawn() {
    super.reportFullyDrawn()
    if (!intent.getBooleanExtra("synraStartupTrace", false)) return
    val total = android.os.SystemClock.elapsedRealtime() - created
    shellWebView?.evaluateJavascript(
      """
      (() => {
        const nav = performance.getEntriesByType('navigation')[0]
        const loaded = performance.getEntriesByType('resource')
        const end = kind => Math.max(0, ...loaded.filter(r => r.name.endsWith(kind)).map(r => r.responseEnd))
        return [performance.now(), nav.responseEnd, end('.js'), end('.css'),
          nav.domContentLoadedEventEnd, nav.loadEventEnd,
          performance.getEntriesByName('first-contentful-paint')[0]?.startTime || 0].map(Math.round)
      })()
      """.trimIndent()
    ) { stats ->
      if (stats.matches(Regex("""\[\d+(,\d+){6}\]"""))) {
        android.util.Log.i("SynraStartup", "activity=$total view=$viewCreated web=$stats")
      }
    }
  }
}
