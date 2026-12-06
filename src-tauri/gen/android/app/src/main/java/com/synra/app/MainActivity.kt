package com.synra.app

import android.os.Bundle
import android.webkit.WebView
import androidx.activity.enableEdgeToEdge

class MainActivity : TauriActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)
    window.reserveSynraSafeArea()
  }

  override fun onWebViewCreate(webView: WebView) {
    super.onWebViewCreate(webView)
    configureSynraWebView(webView)
  }
}
