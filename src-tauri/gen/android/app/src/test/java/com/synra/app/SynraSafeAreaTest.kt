package com.synra.app

import androidx.core.graphics.Insets
import org.junit.Assert.assertEquals
import org.junit.Test

class SynraSafeAreaTest {
  @Test fun reservesSystemBarsAndLandscapeCutouts() {
    val system = Insets.of(44, 29, 48, 24)
    assertEquals(system, remainingSafeArea(system, Insets.NONE, Insets.NONE))
  }

  @Test fun doesNotPadContentAlreadyFittedByTheHost() {
    val system = Insets.of(0, 30, 0, 24)
    assertEquals(Insets.NONE, remainingSafeArea(system, system, Insets.NONE))
  }

  @Test fun usesVisibleFrameWhenCompatibilityHostOmitsSomeInsets() {
    val system = Insets.of(0, 30, 0, 0)
    val overlap = Insets.of(0, 30, 0, 28)
    assertEquals(overlap, remainingSafeArea(system, Insets.NONE, overlap))
  }

  @Test fun onlyAddsTheUnfittedPartOfTheKeyboardAndReleasesItWhenHidden() {
    val fitted = Insets.of(0, 30, 0, 120)
    assertEquals(Insets.of(0, 0, 0, 120), remainingSafeArea(Insets.of(0, 30, 0, 240), fitted, Insets.NONE))
    assertEquals(Insets.NONE, remainingSafeArea(Insets.of(0, 30, 0, 28), fitted, Insets.NONE))
  }
}
