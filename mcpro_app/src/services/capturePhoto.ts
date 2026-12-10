import { PermissionsAndroid, Platform } from 'react-native';

export async function capturePhoto() {
  if (Platform.OS === 'android') {
    const permission = PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION;
    const grants = await PermissionsAndroid.requestMultiple([
      permission,
      PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION,
    ]);
    if (grants[permission] !== PermissionsAndroid.RESULTS.GRANTED) {
      throw new Error('Izinkan lokasi presisi untuk mengambil foto bergeotag.');
    }
  }
  const { launchCamera } = await import('react-native-image-picker');
  const photo = await launchCamera({
    mediaType: 'photo',
    maxWidth: 1920,
    maxHeight: 1920,
    quality: 0.8,
  });
  if (photo.didCancel) return null;
  const image = photo.assets?.[0];
  if (!image?.uri) throw new Error('Kamera tidak dapat mengambil foto.');
  const takenAt = new Date().toISOString();
  const { default: Geolocation } = await import(
    '@react-native-community/geolocation'
  );
  const coordinate = await new Promise<{
    latitude: number;
    longitude: number;
    addressLabel: string;
  }>((resolve, reject) => {
    Geolocation.getCurrentPosition(
      ({ coords }) =>
        resolve({
          latitude: coords.latitude,
          longitude: coords.longitude,
          addressLabel: '',
        }),
      () =>
        reject(
          new Error(
            'Lokasi GPS tidak tersedia. Aktifkan layanan lokasi dan coba lagi.',
          ),
        ),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  });
  return {
    imageUrl: image.uri,
    fileType: image.type,
    fileName: image.fileName,
    takenAt,
    coordinate,
  };
}
