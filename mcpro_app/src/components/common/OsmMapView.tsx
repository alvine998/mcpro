import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { colors, radius, spacing, typography } from '../../theme/tokens';
import { GeoCoordinate } from '../../types/models';
import { moderateScale, verticalScale } from '../../utils/responsive';
import { AppIcon } from './AppIcon';

interface OsmMapViewProps {
  coordinate: GeoCoordinate;
  markerTitle: string;
  height?: number;
  zoom?: number;
}

/**
 * Interactive OpenStreetMap viewer using Leaflet + OpenStreetMap standard tiles.
 * Includes graceful offline/error fallback showing exact GPS coordinates.
 */
export const OsmMapView: React.FC<OsmMapViewProps> = ({
  coordinate,
  markerTitle,
  height = 190,
  zoom = 16,
}) => {
  const [hasError, setHasError] = useState(false);
  const hasCoordinates =
    coordinate.latitude !== null && coordinate.longitude !== null;

  const leafletHtml = useMemo(() => {
    const popup = JSON.stringify([
      markerTitle,
      coordinate.addressLabel,
    ]).replace(/</g, '\\u003c');
    return `<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <style>
    html, body, #map { margin: 0; padding: 0; width: 100%; height: 100%; background: #E3ECF6; }
    .leaflet-control-attribution { font-size: 9px !important; background: rgba(255,255,255,0.85) !important; color: #334155 !important; }
    .leaflet-control-attribution a { color: #B8862D !important; }
  </style>
</head>
<body>
  <div id="map"></div>
  <script>
    var map = L.map('map', { zoomControl: true }).setView([${coordinate.latitude}, ${coordinate.longitude}], ${zoom});
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap'
    }).addTo(map);
    var marker = L.marker([${coordinate.latitude}, ${coordinate.longitude}]).addTo(map);
    var labels = ${popup};
    var content = document.createElement('div');
    var title = document.createElement('strong');
    title.textContent = labels[0];
    content.append(title, document.createElement('br'), document.createTextNode(labels[1]));
    marker.bindPopup(content).openPopup();
  </script>
</body>
</html>`;
  }, [
    coordinate.latitude,
    coordinate.longitude,
    coordinate.addressLabel,
    markerTitle,
    zoom,
  ]);

  return (
    <View style={styles.wrapper}>
      <View style={[styles.mapFrame, { height: verticalScale(height) }]}>
        {hasError || !hasCoordinates ? (
          <View style={styles.fallbackBox}>
            <AppIcon
              name="map-marker-radius"
              size={30}
              color={colors.brandGold}
            />
            <Text style={styles.fallbackTitle}>{markerTitle}</Text>
            <Text style={styles.fallbackCoords}>
              {hasCoordinates
                ? `${coordinate.latitude?.toFixed(
                    6,
                  )}, ${coordinate.longitude?.toFixed(6)}`
                : 'Koordinat belum tersedia'}
            </Text>
            <Text style={styles.fallbackSub}>
              {hasCoordinates
                ? 'Peta OpenStreetMap membutuhkan koneksi internet.'
                : 'Tambahkan koordinat unit dari dashboard.'}
            </Text>
          </View>
        ) : (
          <WebView
            originWhitelist={['*']}
            source={{ html: leafletHtml }}
            style={styles.webview}
            scrollEnabled={false}
            javaScriptEnabled
            onError={() => setHasError(true)}
          />
        )}
      </View>

      <View style={styles.coordBar}>
        <AppIcon name="crosshairs-gps" size={14} color={colors.brandTeal} />
        <Text style={styles.coordText} numberOfLines={1}>
          OSM GPS:{' '}
          {hasCoordinates
            ? `${coordinate.latitude?.toFixed(
                5,
              )}, ${coordinate.longitude?.toFixed(5)}`
            : '—'}{' '}
          · {coordinate.addressLabel}
        </Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    borderRadius: radius.md,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.canvasSecondary,
  },
  mapFrame: {
    width: '100%',
    overflow: 'hidden',
  },
  webview: {
    flex: 1,
    backgroundColor: colors.canvasSecondary,
  },
  fallbackBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.md,
    backgroundColor: '#E3ECF6',
  },
  fallbackTitle: {
    ...typography.h3,
    color: colors.textPrimary,
    marginTop: spacing.xs,
  },
  fallbackCoords: {
    ...typography.caption,
    color: colors.brandTeal,
    marginTop: 4,
  },
  fallbackSub: {
    ...typography.micro,
    color: colors.textMuted,
    textAlign: 'center',
    marginTop: 6,
  },
  coordBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    backgroundColor: 'rgba(255, 255, 255, 0.86)',
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  coordText: {
    flex: 1,
    fontSize: moderateScale(11),
    color: colors.textSecondary,
  },
});
