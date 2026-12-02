const { AndroidConfig, withAndroidManifest } = require("expo/config-plugins");

/**
 * Config plugin that registers MainActivity as a music app.
 *
 * System surfaces open "the music app" in two ways: the current
 * ACTION_MAIN + CATEGORY_APP_MUSIC selector, and the deprecated
 * ACTION_MUSIC_PLAYER action, which One UI's "Play music" / play-last-song
 * button still uses. Without these filters Substreamer is never offered, and
 * with no other music app enabled the request fails with "None of your apps
 * can perform this action".
 */
const DEFAULT = "android.intent.category.DEFAULT";
const FILTERS = [
  { action: "android.intent.action.MAIN", categories: ["android.intent.category.APP_MUSIC", DEFAULT] },
  { action: "android.intent.action.MUSIC_PLAYER", categories: [DEFAULT] },
];

function withAppMusicCategory(config) {
  return withAndroidManifest(config, (config) => {
    const activity = AndroidConfig.Manifest.getMainActivityOrThrow(config.modResults);
    const filters = (activity["intent-filter"] = activity["intent-filter"] || []);

    for (const { action, categories } of FILTERS) {
      const exists = filters.some(
        (f) =>
          (f.action || []).some((a) => a.$["android:name"] === action) &&
          (f.category || []).some((c) => c.$["android:name"] === categories[0]),
      );
      if (!exists) {
        filters.push({
          action: [{ $: { "android:name": action } }],
          category: categories.map((name) => ({ $: { "android:name": name } })),
        });
      }
    }

    return config;
  });
}

module.exports = withAppMusicCategory;
