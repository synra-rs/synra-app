package com.synra.app

import android.os.Bundle
import android.webkit.WebView
import androidx.activity.enableEdgeToEdge

class MainActivity : TauriActivity() {
  private var shellWebView: WebView? = null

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
    super.onWebViewCreate(webView)
    configureSynraWebView(webView)
    shellWebView = webView
  }
}
