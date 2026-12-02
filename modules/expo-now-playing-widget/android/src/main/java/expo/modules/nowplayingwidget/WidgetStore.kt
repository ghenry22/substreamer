package expo.modules.nowplayingwidget

import android.content.Context
import android.os.Process
import org.json.JSONObject

enum class RepeatMode { OFF, ALL, ONE }

/** What the widget shows. `cover` is a local file URI or path, or null. */
data class PlaybackState(
  val title: String,
  val artist: String,
  val cover: String?,
  val isPlaying: Boolean,
  val repeatMode: RepeatMode,
)

/**
 * The widget's copy of the playback state and its labels, written by JS through
 * [ExpoNowPlayingWidgetModule].
 *
 * The state is stamped with the writing process's pid. A different pid at read time means that
 * process is gone, and with it the player, so there is nothing playing to show.
 */
object WidgetStore {
  private const val PREFS = "substreamer_now_playing_widget"
  private const val KEY_STATE = "state"
  private const val KEY_LABELS = "labels"

  private fun prefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  /** `json` is the JS snapshot, or null when nothing is loaded. */
  fun setState(context: Context, json: String?) {
    val edit = prefs(context).edit()
    val obj = json?.let(::parse)
    if (obj == null) edit.remove(KEY_STATE) else edit.putString(KEY_STATE, obj.put("pid", Process.myPid()).toString())
    edit.apply()
  }

  /** The state written by this process, or null when nothing is loaded. */
  fun liveState(context: Context): PlaybackState? {
    val obj = parse(prefs(context).getString(KEY_STATE, null)) ?: return null
    if (obj.optInt("pid") != Process.myPid()) return null
    return PlaybackState(
      title = obj.optString("title"),
      artist = obj.optString("artist"),
      cover = obj.optString("cover").ifEmpty { null },
      isPlaying = obj.optBoolean("playing"),
      repeatMode = when (obj.optString("repeat")) {
        "all" -> RepeatMode.ALL
        "one" -> RepeatMode.ONE
        else -> RepeatMode.OFF
      },
    )
  }

  fun setLabels(context: Context, json: String) =
    prefs(context).edit().putString(KEY_LABELS, json).apply()

  /** A translated label pushed by JS, or the string resource until the app has run. */
  fun label(context: Context, key: String, fallbackRes: Int): String =
    parse(prefs(context).getString(KEY_LABELS, null))?.optString(key)?.ifEmpty { null }
      ?: context.getString(fallbackRes)

  private fun parse(json: String?): JSONObject? =
    json?.let { runCatching { JSONObject(it) }.getOrNull() }
}
