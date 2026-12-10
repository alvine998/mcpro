module.exports = {
  preset: '@react-native/jest-preset',
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?|react-native-blob-util|react-native-safe-area-context|react-native-vector-icons|react-native-webview|@react-native-async-storage/async-storage)/)',
  ],
};
