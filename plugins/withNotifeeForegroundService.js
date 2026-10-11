const { AndroidConfig, withAndroidManifest } = require('expo/config-plugins');

/**
 * Notifee mendeklarasikan ForegroundService-nya sebagai "shortService", yang di
 * Android 14+ dihentikan sistem setelah sekitar 3 menit. Alarm sewa butuh proses
 * JS tetap hidup berjam-jam, jadi tipenya ditimpa menjadi "specialUse".
 * dataSync tidak dipakai karena Android 15 membatasinya 6 jam per hari.
 */
const SERVICE_NAME = 'app.notifee.core.ForegroundService';

module.exports = function withNotifeeForegroundService(config) {
  return withAndroidManifest(config, (config) => {
    const manifest = config.modResults.manifest;
    manifest.$ = manifest.$ ?? {};
    manifest.$['xmlns:tools'] = manifest.$['xmlns:tools'] ?? 'http://schemas.android.com/tools';

    const application = AndroidConfig.Manifest.getMainApplicationOrThrow(config.modResults);
    application.service = (application.service ?? []).filter((s) => s.$?.['android:name'] !== SERVICE_NAME);
    application.service.push({
      $: {
        'android:name': SERVICE_NAME,
        'android:exported': 'false',
        'android:foregroundServiceType': 'specialUse',
        'tools:replace': 'android:foregroundServiceType',
      },
      property: [
        {
          $: {
            'android:name': 'android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE',
            'android:value': 'Menjaga alarm hitung mundur sewa perangkat tetap berjalan',
          },
        },
      ],
    });
    return config;
  });
};
