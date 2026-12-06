package com.synra.app

import android.webkit.WebView
import kotlin.math.roundToInt

internal fun configureSynraWebView(webView: WebView) {
  val fontScale = webView.resources.configuration.fontScale
  webView.settings.apply {
    // Text follows system accessibility settings while gestures remain available to the page.
    textZoom = (fontScale * 100).roundToInt()
    setSupportZoom(false)
    builtInZoomControls = false
    displayZoomControls = false
    useWideViewPort = true
    loadWithOverviewMode = false
  }
}
