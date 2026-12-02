package expo.modules.nowplayingwidget

import android.content.Context
import androidx.core.os.bundleOf
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class ExpoNowPlayingWidgetModule : Module() {
  private val context: Context
    get() = appContext.reactContext?.applicationContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("ExpoNowPlayingWidget")

    Events("onAction")

    OnCreate { instance = this@ExpoNowPlayingWidgetModule }

    OnDestroy { if (instance === this@ExpoNowPlayingWidgetModule) instance = null }

    Function("setState") { json: String? ->
      WidgetStore.setState(context, json)
      NowPlayingWidgetProvider.render(context)
    }

    Function("setLabels") { json: String ->
      WidgetStore.setLabels(context, json)
      NowPlayingWidgetProvider.render(context)
    }

    Function("hasWidgets") { NowPlayingWidgetProvider.hasInstances(context) }
  }

  companion object {
    @Volatile private var instance: ExpoNowPlayingWidgetModule? = null

    /** Send a widget action to JS. False when no JS runtime is listening. */
    fun emit(action: String): Boolean {
      val module = instance ?: return false
      module.sendEvent("onAction", bundleOf("action" to action))
      return true
    }
  }
}
