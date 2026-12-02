/*
 * Ported from Auxio (https://github.com/OxygenCobalt/Auxio), WidgetProvider.kt,
 * WidgetComponent.kt, WidgetUtil.kt and WidgetBitmapTransformation.kt.
 * Copyright (c) 2021 Auxio Project. Adapted for Substreamer.
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with this program.  If not, see <https://www.gnu.org/licenses/>.
 */

package expo.modules.nowplayingwidget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.res.Configuration
import android.content.res.Resources
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.BitmapShader
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Shader
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.util.Log
import android.util.SizeF
import android.view.View
import android.widget.RemoteViews
import kotlin.math.sqrt

/**
 * The "Now playing" widget: the current track with controls, in one of eight layouts picked by
 * the widget's size. Controls are broadcast back here and forwarded to JS, which runs them.
 */
class NowPlayingWidgetProvider : AppWidgetProvider() {
  override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
    render(context)
    // A widget placed during playback has no cover yet: JS only fetches one while widgets exist.
    ExpoNowPlayingWidgetModule.emit(ACTION_UPDATE)
  }

  override fun onAppWidgetOptionsChanged(
    context: Context,
    appWidgetManager: AppWidgetManager,
    appWidgetId: Int,
    newOptions: Bundle?,
  ) {
    super.onAppWidgetOptionsChanged(context, appWidgetManager, appWidgetId, newOptions)
    // API 31+ picks among the sized layouts itself; below that the pick is ours.
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) render(context)
  }

  override fun onReceive(context: Context, intent: Intent) {
    val action = intent.action
    if (action != null && action.startsWith(ACTION_PREFIX)) {
      // A control left on screen by a process that has since died has no player to drive:
      // show the empty state instead.
      if (WidgetStore.liveState(context) == null || !ExpoNowPlayingWidgetModule.emit(action.removePrefix(ACTION_PREFIX))) {
        render(context)
      }
      return
    }
    super.onReceive(context, intent)
  }

  companion object {
    private const val TAG = "NowPlayingWidget"
    private const val ACTION_PREFIX = "expo.modules.nowplayingwidget.action."
    const val ACTION_UPDATE = "update"

    private var cachedCover: Pair<String, Bitmap?>? = null

    fun hasInstances(context: Context): Boolean =
      AppWidgetManager.getInstance(context).getAppWidgetIds(component(context)).isNotEmpty()

    private fun component(context: Context) = ComponentName(context, NowPlayingWidgetProvider::class.java)

    /** Redraw every placed widget from the stored state. */
    fun render(context: Context) {
      if (!hasInstances(context)) {
        cachedCover = null
        return
      }
      val state = WidgetStore.liveState(context)
      if (state == null) {
        reset(context)
        return
      }
      update(context, state, loadCover(context, state.cover))
    }

    private fun update(context: Context, state: PlaybackState, cover: Bitmap?) {
      val awm = AppWidgetManager.getInstance(context)
      val intents = PendingIntents(context)
      // The minimum dimensions that fit each layout's elements, plus some leeway for text.
      val views = linkedMapOf(
        SizeF(180f, 48f) to newThinStickLayout(context, state, intents),
        SizeF(304f, 48f) to newWideStickLayout(context, state, intents),
        SizeF(180f, 80f) to newThinWaferLayout(context, state, cover, intents),
        SizeF(304f, 80f) to newWideWaferLayout(context, state, cover, intents),
        SizeF(180f, 152f) to newThinDockedLayout(context, state, cover, intents),
        SizeF(304f, 152f) to newWideDockedLayout(context, state, cover, intents),
        SizeF(180f, 272f) to newThinPaneLayout(context, state, cover, intents),
        SizeF(304f, 272f) to newWidePaneLayout(context, state, cover, intents),
      )

      // The order cover layouts are stripped of their cover when the update exceeds the
      // maximum bitmap memory, least commonly used first.
      val victims = mutableListOf(
        R.layout.npw_widget_wafer_thin,
        R.layout.npw_widget_wafer_wide,
        R.layout.npw_widget_pane_thin,
        R.layout.npw_widget_pane_wide,
        R.layout.npw_widget_docked_thin,
        R.layout.npw_widget_docked_wide,
      )
      while (true) {
        try {
          awm.updateAppWidgetCompat(context, component(context), views)
          return
        } catch (e: IllegalArgumentException) {
          // Some Android 12-14 devices count a bitmap shared across sized layouts once per layout.
          val msg = e.message ?: ""
          if (!msg.startsWith("RemoteViews for widget update exceeds maximum bitmap memory usage")) {
            Log.w(TAG, "Unable to update widget", e)
            break
          }
          if (victims.isEmpty()) break
          val victim = victims.removeAt(0)
          views.values.find { it.layoutId == victim }?.discardCover(context)
        } catch (e: Exception) {
          Log.w(TAG, "Unable to update widget", e)
          break
        }
      }
      reset(context)
    }

    /** The empty state: nothing is playing. Tapping it opens the app. */
    private fun reset(context: Context) {
      val views = newRemoteViews(context, R.layout.npw_widget_default, PendingIntents(context).main)
        .setupBackground()
      views.setTextViewText(R.id.npw_default_text, WidgetStore.label(context, "nothingPlaying", R.string.npw_nothing_playing))
      AppWidgetManager.getInstance(context).updateAppWidget(component(context), views)
    }

    // --- LAYOUTS ---

    private fun newThinStickLayout(context: Context, state: PlaybackState, intents: PendingIntents) =
      newRemoteViews(context, R.layout.npw_widget_stick_thin, intents.main)
        .setupTimelineControls(context, intents, state)

    private fun newWideStickLayout(context: Context, state: PlaybackState, intents: PendingIntents) =
      newRemoteViews(context, R.layout.npw_widget_stick_wide, intents.main)
        .setupFullControls(context, intents, state)

    private fun newThinWaferLayout(context: Context, state: PlaybackState, cover: Bitmap?, intents: PendingIntents) =
      newRemoteViews(context, R.layout.npw_widget_wafer_thin, intents.main)
        .setupBackground()
        .setupCover(context, state, cover)
        .setupFillingCover()
        .setupTimelineControls(context, intents, state)

    private fun newWideWaferLayout(context: Context, state: PlaybackState, cover: Bitmap?, intents: PendingIntents) =
      newRemoteViews(context, R.layout.npw_widget_wafer_wide, intents.main)
        .setupBackground()
        .setupCover(context, state, cover)
        .setupFillingCover()
        .setupFullControls(context, intents, state)

    private fun newThinDockedLayout(context: Context, state: PlaybackState, cover: Bitmap?, intents: PendingIntents) =
      newRemoteViews(context, R.layout.npw_widget_docked_thin, intents.main)
        .setupBar()
        .setupCover(context, state, cover)
        .setupTimelineControls(context, intents, state)

    private fun newWideDockedLayout(context: Context, state: PlaybackState, cover: Bitmap?, intents: PendingIntents) =
      newRemoteViews(context, R.layout.npw_widget_docked_wide, intents.main)
        .setupBar()
        .setupCover(context, state, cover)
        .setupFullControls(context, intents, state)

    private fun newThinPaneLayout(context: Context, state: PlaybackState, cover: Bitmap?, intents: PendingIntents) =
      newRemoteViews(context, R.layout.npw_widget_pane_thin, intents.main)
        .setupBackground()
        .setupPlaybackState(context, state, cover)
        .setupTimelineControls(context, intents, state)

    private fun newWidePaneLayout(context: Context, state: PlaybackState, cover: Bitmap?, intents: PendingIntents) =
      newRemoteViews(context, R.layout.npw_widget_pane_wide, intents.main)
        .setupBackground()
        .setupPlaybackState(context, state, cover)
        .setupFullControls(context, intents, state)

    /** Rounded on API 31+ to match other widgets, square below (Auxio with round mode off). */
    private fun backgroundRes() =
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) R.drawable.npw_bg_round else R.drawable.npw_bg_sharp

    /** The floating control bar in front of the docked layouts' cover. */
    private fun RemoteViews.setupBar(): RemoteViews {
      setBackgroundResource(R.id.widget_controls, backgroundRes())
      return this
    }

    private fun RemoteViews.setupBackground(): RemoteViews {
      setBackgroundResource(android.R.id.background, backgroundRes())
      return this
    }

    private fun RemoteViews.setupCover(context: Context, state: PlaybackState, cover: Bitmap?): RemoteViews {
      if (cover != null) {
        setImageViewBitmap(R.id.widget_cover, cover)
        setContentDescription(R.id.widget_cover, state.title)
      } else {
        discardCover(context)
      }
      return this
    }

    private fun RemoteViews.discardCover(context: Context) {
      setImageViewResource(R.id.widget_cover, R.drawable.npw_default_cover)
      setContentDescription(R.id.widget_cover, WidgetStore.label(context, "noCover", R.string.npw_no_cover))
    }

    /** The wafer layouts' cover fills its side of the widget, so it takes the widget's corners. */
    private fun RemoteViews.setupFillingCover(): RemoteViews {
      setBackgroundResource(R.id.widget_cover, backgroundRes())
      return this
    }

    private fun RemoteViews.setupPlaybackState(context: Context, state: PlaybackState, cover: Bitmap?): RemoteViews {
      setupCover(context, state, cover)
      setTextViewText(R.id.widget_song, state.title)
      setTextViewText(R.id.widget_artist, state.artist)
      return this
    }

    private fun RemoteViews.setupBasicControls(context: Context, intents: PendingIntents, state: PlaybackState): RemoteViews {
      setOnClickPendingIntent(R.id.widget_play_pause, intents.playPause)
      // Like the Android 13 media controls: a squircle while playing, a circle while paused.
      if (state.isPlaying) {
        setImageViewResource(R.id.widget_play_pause, R.drawable.npw_ic_pause)
        setBackgroundResource(R.id.widget_play_pause, R.drawable.npw_fab_playing)
        setContentDescription(R.id.widget_play_pause, WidgetStore.label(context, "pause", R.string.npw_play))
      } else {
        setImageViewResource(R.id.widget_play_pause, R.drawable.npw_ic_play)
        setBackgroundResource(R.id.widget_play_pause, R.drawable.npw_fab_paused)
        setContentDescription(R.id.widget_play_pause, WidgetStore.label(context, "play", R.string.npw_play))
      }
      return this
    }

    private fun RemoteViews.setupTimelineControls(context: Context, intents: PendingIntents, state: PlaybackState): RemoteViews {
      setupBasicControls(context, intents, state)
      // Timeline controls are always left to right.
      setInt(R.id.widget_controls, "setLayoutDirection", View.LAYOUT_DIRECTION_LTR)
      setOnClickPendingIntent(R.id.widget_skip_prev, intents.skipPrevious)
      setOnClickPendingIntent(R.id.widget_skip_next, intents.skipNext)
      setContentDescription(R.id.widget_skip_prev, WidgetStore.label(context, "previous", R.string.npw_previous))
      setContentDescription(R.id.widget_skip_next, WidgetStore.label(context, "next", R.string.npw_next))
      return this
    }

    private fun RemoteViews.setupFullControls(context: Context, intents: PendingIntents, state: PlaybackState): RemoteViews {
      setupTimelineControls(context, intents, state)
      setOnClickPendingIntent(R.id.widget_repeat, intents.repeat)
      setOnClickPendingIntent(R.id.widget_shuffle, intents.shuffle)
      val (repeatRes, repeatLabel) = when (state.repeatMode) {
        RepeatMode.OFF -> R.drawable.npw_ic_repeat_off to "repeatOff"
        RepeatMode.ALL -> R.drawable.npw_ic_repeat_on to "repeatAll"
        RepeatMode.ONE -> R.drawable.npw_ic_repeat_one to "repeatOne"
      }
      setImageViewResource(R.id.widget_repeat, repeatRes)
      setContentDescription(R.id.widget_repeat, WidgetStore.label(context, repeatLabel, R.string.npw_repeat))
      // Substreamer's shuffle reorders the queue one time; there is no shuffle mode to show.
      setImageViewResource(R.id.widget_shuffle, R.drawable.npw_ic_shuffle_off)
      setContentDescription(R.id.widget_shuffle, WidgetStore.label(context, "shuffle", R.string.npw_shuffle))
      return this
    }

    // --- UTIL ---

    private fun newRemoteViews(context: Context, layoutRes: Int, main: PendingIntent): RemoteViews {
      val views = RemoteViews(context.packageName, layoutRes)
      views.setOnClickPendingIntent(android.R.id.background, main)
      return views
    }

    private fun RemoteViews.setBackgroundResource(viewId: Int, drawableRes: Int) =
      setInt(viewId, "setBackgroundResource", drawableRes)

    private fun AppWidgetManager.updateAppWidgetCompat(
      context: Context,
      component: ComponentName,
      views: Map<SizeF, RemoteViews>,
    ) {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        updateAppWidget(component, RemoteViews(views))
        return
      }
      // Below API 31: pick per widget the largest layout that fits, else the smallest.
      val landscape = context.resources.configuration.orientation == Configuration.ORIENTATION_LANDSCAPE
      for (id in getAppWidgetIds(component)) {
        val options = getAppWidgetOptions(id)
        // The larger extent is MAX_WIDTH in landscape and MAX_HEIGHT in portrait.
        val width = options.getInt(
          if (landscape) AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH else AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH,
        )
        val height = options.getInt(
          if (landscape) AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT else AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT,
        )
        val layout = views.keys
          .filter { it.width <= width && it.height <= height }
          .maxByOrNull { it.height * it.width }
          ?: views.keys.minBy { it.width * it.height }
        updateAppWidget(id, views[layout])
      }
    }

    // --- COVER ---

    /** The cover sized and rounded for the widget, decoded once per file. */
    private fun loadCover(context: Context, cover: String?): Bitmap? {
      if (cover == null) return null
      cachedCover?.let { (key, bitmap) -> if (key == cover) return bitmap }
      val bitmap = runCatching { decodeCover(context, cover) }
        .onFailure { Log.w(TAG, "Unable to load cover", it) }
        .getOrNull()
      cachedCover = cover to bitmap
      return bitmap
    }

    private fun decodeCover(context: Context, cover: String): Bitmap? {
      val path = if (cover.startsWith("file:")) Uri.parse(cover).path ?: return null else cover
      val radius = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        context.resources.getDimensionPixelSize(android.R.dimen.system_app_widget_inner_radius)
      } else {
        0
      }
      // Stay well under the system's bitmap limit for a widget update (about 1.5 screens, per
      // Auxio's reading of AppWidgetServiceImpl); OEM patches vary, so leave a lot of slack.
      // Rounded covers are held to a tighter cap, as in Auxio.
      val metrics = Resources.getSystem().displayMetrics
      val maxArea = (1.5 * metrics.widthPixels * metrics.heightPixels / if (radius > 0) 15f else 3f).toInt()

      val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
      BitmapFactory.decodeFile(path, bounds)
      if (bounds.outWidth <= 0 || bounds.outHeight <= 0) return null
      var sample = 1
      while ((bounds.outWidth / (sample * 2)) * (bounds.outHeight / (sample * 2)) >= maxArea) sample *= 2
      val decoded = BitmapFactory.decodeFile(path, BitmapFactory.Options().apply { inSampleSize = sample })
        ?: return null

      val scale = sqrt(maxArea / (decoded.width * decoded.height).toDouble())
      val scaled = Bitmap.createScaledBitmap(
        decoded,
        (decoded.width * scale).toInt().coerceAtLeast(1),
        (decoded.height * scale).toInt().coerceAtLeast(1),
        true,
      )
      return if (radius > 0) roundCorners(scaled, radius.toFloat()) else scaled
    }

    private fun roundCorners(source: Bitmap, radius: Float): Bitmap {
      val out = Bitmap.createBitmap(source.width, source.height, Bitmap.Config.ARGB_8888)
      val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        shader = BitmapShader(source, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP)
      }
      Canvas(out).drawRoundRect(RectF(0f, 0f, source.width.toFloat(), source.height.toFloat()), radius, radius, paint)
      return out
    }

    // --- INTENTS ---

    private class PendingIntents(context: Context) {
      val main: PendingIntent = PendingIntent.getActivity(
        context,
        0,
        context.packageManager.getLaunchIntentForPackage(context.packageName) ?: Intent(),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
      )
      val playPause = control(context, 1, "playPause")
      val skipPrevious = control(context, 2, "previous")
      val skipNext = control(context, 3, "next")
      val repeat = control(context, 4, "repeat")
      val shuffle = control(context, 5, "shuffle")

      private fun control(context: Context, requestCode: Int, action: String): PendingIntent =
        PendingIntent.getBroadcast(
          context,
          requestCode,
          Intent(ACTION_PREFIX + action).setComponent(component(context)),
          PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
    }
  }
}
