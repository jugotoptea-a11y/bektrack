const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);

// `pusher-js/dist/react-native/pusher.js` requiere `@react-native-community/netinfo`
// (módulo nativo no instalado). Lo redirigimos a un shim liviano respaldado por `expo-network`
// para mantener el bundle nativo de Pusher sin necesidad de recompilar el APK.
const netInfoShim = path.join(__dirname, 'src/lib/netinfo-shim.js');

const defaultResolveRequest = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName === '@react-native-community/netinfo') {
    return { type: 'sourceFile', filePath: netInfoShim };
  }
  if (defaultResolveRequest) {
    return defaultResolveRequest(context, moduleName, platform);
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
