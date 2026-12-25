// Sustituto inerte de los módulos nativos de Expo (file-system, image-picker, sharing, expo, image-manipulator).
// Los clientes REST no los usan en las pruebas de datos; solo deben poder importarse.
export const requireOptionalNativeModule = () => null;
export const documentDirectory = null;
export const cacheDirectory = null;
export const EncodingType = { UTF8: 'utf8', Base64: 'base64' };
export const FileSystemUploadType = { BINARY_CONTENT: 0, MULTIPART: 1 };
const sinSoporte = async () => { throw new Error('Módulo nativo no disponible en las pruebas de datos'); };
export const uploadAsync = sinSoporte;
export const copyAsync = sinSoporte;
export const getInfoAsync = async () => ({ exists: false });
export const readAsStringAsync = sinSoporte;
export const writeAsStringAsync = sinSoporte;
export const deleteAsync = async () => {};
export const makeDirectoryAsync = async () => {};
export const readDirectoryAsync = async () => [];
export const isAvailableAsync = async () => false;
export const shareAsync = sinSoporte;
export const launchImageLibraryAsync = sinSoporte;
export const launchCameraAsync = sinSoporte;
export const requestMediaLibraryPermissionsAsync = sinSoporte;
export const requestCameraPermissionsAsync = sinSoporte;
export const MediaTypeOptions = { Images: 'Images' };
export const manipulateAsync = sinSoporte;
export const SaveFormat = { JPEG: 'jpeg' };
export default {};
