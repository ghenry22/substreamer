import Ionicons from '@react-native-vector-icons/ionicons/static';
import { memo, useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet } from 'react-native';
import Animated, { ZoomIn, ZoomOut } from 'react-native-reanimated';

import { useTheme } from '../hooks/useTheme';
import { ALPHABET_SCROLLER_EDGE } from './AlphabetScroller';
import { shuffleAll, type ShuffleAllFilters } from '../services/shuffleAllService';

/**
 * The Library's floating shuffle-all button, after Auxio's: a Material 3 FAB in the
 * bottom-end corner, filled with the theme's accent colour. It sits clear of the A-Z
 * scroller, which Auxio's lists do not have.
 */
export const ShuffleAllButton = memo(function ShuffleAllButton({
  downloadedOnly,
  favoritesOnly,
}: ShuffleAllFilters) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [busy, setBusy] = useState(false);

  const handlePress = useCallback(async () => {
    // Picking a large library takes a moment; a second tap must not start another queue.
    setBusy(true);
    try {
      await shuffleAll({ downloadedOnly, favoritesOnly });
    } finally {
      setBusy(false);
    }
  }, [downloadedOnly, favoritesOnly]);

  // Scales in and out like a Material FAB as the Library shows and hides it.
  return (
    <Animated.View
      style={styles.position}
      entering={ZoomIn.duration(150)}
      exiting={ZoomOut.duration(150)}
    >
      <Pressable
        onPress={handlePress}
        disabled={busy}
        accessibilityRole="button"
        accessibilityLabel={t('shuffleAll')}
        style={({ pressed }) => [
          styles.fab,
          { backgroundColor: colors.primary },
          (pressed || busy) && styles.pressed,
        ]}
      >
        <Ionicons name="shuffle" size={24} color="#fff" />
      </Pressable>
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  position: {
    position: 'absolute',
    right: ALPHABET_SCROLLER_EDGE + 8,
    bottom: 16,
  },
  fab: {
    width: 56,
    height: 56,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
  },
  pressed: {
    opacity: 0.7,
  },
});
