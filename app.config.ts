
/// <reference types="node" />
import type { ConfigContext, ExpoConfig } from 'expo/config';
import * as fs from 'fs';
import * as path from 'path';

function readGoldenHourColors(): { background: string; accent: string } {
  const tokensPath = path.join(__dirname, 'src', 'theme', 'tokens.ts');
  const source = fs.readFileSync(tokensPath, 'utf8');
  const match = /\/\* THEME_PALETTES_JSON_START \*\/([\s\S]*?)\/\* THEME_PALETTES_JSON_END \*\//.exec(source);

  if (!match) {
    throw new Error('app.config.ts: could not find THEME_PALETTES markers in src/theme/tokens.ts');
  }

  const palettes = JSON.parse(match[1]) as Record<string, Record<string, { background: string; accent: string }>>;
  const light = palettes['golden-hour'].light;

  return { background: light.background, accent: light.accent };
}

const goldenHour = readGoldenHourColors();

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'KAIROS',
  slug: 'kairos',
  scheme: 'kairos',
  version: '1.0.0',
  orientation: 'portrait',
  userInterfaceStyle: 'automatic',

  icon: './assets/images/icon.png',
  backgroundColor: goldenHour.background,
  assetBundlePatterns: ['**/*'],

  android: {
    ...config.android,
    package: 'com.rizvy.kairos',
    versionCode: 1,
    softwareKeyboardLayoutMode: 'resize',
    permissions: [
      'android.permission.POST_NOTIFICATIONS',
      'android.permission.SCHEDULE_EXACT_ALARM',
      'android.permission.VIBRATE',
      'android.permission.FOREGROUND_SERVICE',
      'android.permission.FOREGROUND_SERVICE_SPECIAL_USE',
      'android.permission.SYSTEM_ALERT_WINDOW',
      'android.permission.RECEIVE_BOOT_COMPLETED',
    ],
    adaptiveIcon: {
      foregroundImage: './assets/images/icon.png',
      backgroundColor: '#FFFFFF',
    },
  },

  ios: {
    ...config.ios,
    bundleIdentifier: 'com.rizvy.kairos',
    supportsTablet: true,
    icon: './assets/images/icon.png',
  },

  plugins: [
    'expo-asset',
    'expo-router',
    'expo-font',
    'expo-sqlite',
    'expo-secure-store',
    'expo-sharing',
    'expo-document-picker',
    [
      'expo-notifications',
      {
        color: goldenHour.accent,
        defaultChannel: 'kairos-reminders',
        sounds: [
          './assets/sounds/kairos_chime.wav',
          './assets/sounds/kairos_bell.wav',
          './assets/sounds/kairos_alarm.wav',
          './assets/sounds/kairos_soft.wav',
        ],
      },
    ],
    '@react-native-community/datetimepicker',
    [
      'expo-audio',
      {
        microphonePermission: false,
        recordAudioAndroid: false,
      },
    ],
    [
      'expo-image-picker',
      {
        photosPermission: 'KAIROS uses your photo library only to set a local profile picture.',
        cameraPermission: false,
        microphonePermission: false,
      },
    ],
  ],

  experiments: {
    typedRoutes: true,
  },

  extra: {
    ...config.extra,
    router: {
      ...config.extra?.router,
      asyncRoutes: {
        ...config.extra?.router?.asyncRoutes,
        web: true,
      },
    },
    eas: {
      projectId: '2bf8102a-99d5-4921-8dec-3e916e65a846',
    },
  },
});
