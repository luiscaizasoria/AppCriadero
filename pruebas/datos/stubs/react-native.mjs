// Sustituto inerte de react-native para empaquetar los clientes REST en Node.
export const Platform = { OS: 'android', select: (o) => (o && (o.android ?? o.default)) };
export const Alert = { alert() {} };
export const Image = { getSize() {}, prefetch: async () => true };
export const AppState = { currentState: 'active', addEventListener: () => ({ remove() {} }) };
export const Linking = { openURL: async () => {}, canOpenURL: async () => false };
export const NativeModules = {};
export const Dimensions = { get: () => ({ width: 360, height: 640, scale: 1, fontScale: 1 }) };
export default { Platform, Alert, Image, AppState, Linking, NativeModules, Dimensions };
