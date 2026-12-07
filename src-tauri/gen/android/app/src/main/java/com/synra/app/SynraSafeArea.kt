package com.synra.app

import android.graphics.Rect
import android.os.Build
import android.view.View
import androidx.appcompat.app.AppCompatActivity
import androidx.core.graphics.Insets
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.doOnAttach
import androidx.core.view.doOnPreDraw

/** Fit the Activity's content frame so Wry's WebView and native plugin controls share its bounds. */
internal fun AppCompatActivity.reserveSynraSafeArea(onKeyboardVisibilityChanged: (Boolean) -> Unit = {}) {
  // Use the Activity lookup so AppCompat installs its content frame before we attach the listener.
  val content = findViewById<View>(android.R.id.content)
  val bars = WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()
  val keyboard = WindowInsetsCompat.Type.ime()
  val bottomGestures = WindowInsetsCompat.Type.mandatorySystemGestures()
  var latest: WindowInsetsCompat? = null
  var keyboardVisible = false

  fun updatePadding() {
    if (content.width == 0 || content.height == 0) return

    val bounds = content.screenBounds()
    val windowBounds = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
      windowManager.currentWindowMetrics.bounds
    } else {
      window.decorView.screenBounds()
    }
    val visibleFrame = Rect()
    content.getWindowVisibleDisplayFrame(visibleFrame)
    val system = ViewCompat.getRootWindowInsets(content) ?: latest
    val stableBars = system?.getInsetsIgnoringVisibility(bars) ?: Insets.NONE
    val ime = system?.getInsets(keyboard) ?: Insets.NONE
    val hasDockedKeyboard = ime.bottom > 0
    if (keyboardVisible != hasDockedKeyboard) {
      keyboardVisible = hasDockedKeyboard
      if (hasDockedKeyboard) {
        onKeyboardVisibilityChanged(true)
      } else {
        // Restore navigation after the WebView has its full layout again.
        content.doOnPreDraw { if (!keyboardVisible) onKeyboardVisibilityChanged(false) }
      }
    }
    val gestureBottom = system?.getInsets(bottomGestures)?.bottom ?: 0
    val reported = Insets.max(stableBars, Insets.max(ime, Insets.of(0, 0, 0, gestureBottom)))
    val padding = remainingSafeArea(reported, windowBounds.outside(bounds), bounds.outside(visibleFrame))

    if (content.paddingLeft != padding.left || content.paddingTop != padding.top ||
        content.paddingRight != padding.right || content.paddingBottom != padding.bottom) {
      content.setPadding(padding.left, padding.top, padding.right, padding.bottom)
    }
  }

  ViewCompat.setOnApplyWindowInsetsListener(content) { _, insets ->
    latest = insets
    updatePadding()
    // Forward layout updates, including the keyboard closing, with only the handled types zeroed.
    WindowInsetsCompat.Builder(insets)
      .setInsets(bars or keyboard, Insets.NONE)
      .setInsetsIgnoringVisibility(bars, Insets.NONE)
      .build()
  }
  // Some compatibility windows update their visible frame without dispatching new inset types.
  content.viewTreeObserver.addOnGlobalLayoutListener(::updatePadding)
  content.doOnAttach { ViewCompat.requestApplyInsets(it) }
}

internal fun remainingSafeArea(reported: Insets, alreadyFitted: Insets, visibleOverlap: Insets): Insets =
  Insets.max(Insets.subtract(reported, alreadyFitted), visibleOverlap)

private fun View.screenBounds(): Rect {
  val position = IntArray(2)
  getLocationOnScreen(position)
  return Rect(position[0], position[1], position[0] + width, position[1] + height)
}

/** The part of this rectangle covered by edges outside the supplied safe rectangle. */
private fun Rect.outside(safe: Rect): Insets {
  if (!Rect.intersects(this, safe)) return Insets.NONE
  return Insets.of(
    (safe.left - left).coerceAtLeast(0),
    (safe.top - top).coerceAtLeast(0),
    (right - safe.right).coerceAtLeast(0),
    (bottom - safe.bottom).coerceAtLeast(0),
  )
}
