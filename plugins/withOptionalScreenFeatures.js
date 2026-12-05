const { withAndroidManifest } = require('@expo/config-plugins');

// app.json uses orientation "portrait" (and some screens unlock rotation for
// fullscreen video), which makes the generated manifest declare
// android.hardware.screen.portrait as REQUIRED. That hides the app from
// devices that do not report the feature (Play Console pre-launch error).
// Mark those screen-orientation features as optional instead.
const OPTIONAL_FEATURES = [
  'android.hardware.screen.portrait',
  'android.hardware.screen.landscape',
];

module.exports = function withOptionalScreenFeatures(config) {
  return withAndroidManifest(config, (config) => {
    const manifest = config.modResults.manifest;
    const features = manifest['uses-feature'] || [];
    for (const feature of features) {
      const attrs = feature.$ || {};
      if (OPTIONAL_FEATURES.includes(attrs['android:name'])) {
        attrs['android:required'] = 'false';
      }
    }
    // Add the declaration if prebuild did not emit one, so it is explicitly optional.
    for (const name of OPTIONAL_FEATURES) {
      if (!features.some((f) => f.$ && f.$['android:name'] === name)) {
        features.push({ $: { 'android:name': name, 'android:required': 'false' } });
      }
    }
    manifest['uses-feature'] = features;
    return config;
  });
};
