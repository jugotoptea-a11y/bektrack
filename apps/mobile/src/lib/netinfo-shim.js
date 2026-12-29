import * as Network from 'expo-network';

function toNetInfoState(state) {
  const isConnected = Boolean(state && state.isConnected !== false);
  const type = !isConnected
    ? 'none'
    : state && state.type === Network.NetworkStateType.WIFI
      ? 'wifi'
      : state && state.type === Network.NetworkStateType.CELLULAR
        ? 'cellular'
        : 'unknown';

  return {
    type,
    isConnected,
    isInternetReachable: state ? state.isInternetReachable ?? isConnected : true,
  };
}

const NetInfoShim = {
  async fetch() {
    try {
      const state = await Network.getNetworkStateAsync();
      return toNetInfoState(state);
    } catch {
      return { type: 'unknown', isConnected: true, isInternetReachable: true };
    }
  },
  addEventListener(listener) {
    let sub = null;
    try {
      sub = Network.addNetworkStateListener((state) => {
        listener(toNetInfoState(state));
      });
    } catch {
      // Fallback silencioso si el listener no está disponible.
    }
    return () => {
      try {
        if (sub) sub.remove();
      } catch {
        // Ignorar al desmontar.
      }
    };
  },
};

export default NetInfoShim;
