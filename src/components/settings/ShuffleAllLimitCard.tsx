import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useTheme } from '../../hooks/useTheme';
import { settingsStyles } from '../../styles/settingsStyles';
import {
  playbackSettingsStore,
  type ShuffleAllLimit,
} from '../../store/playbackSettingsStore';
import { DropdownRow, type DropdownOption } from './DropdownRow';
import { SettingsSectionTitle } from './SettingsSectionTitle';

const OPTION_KEYS: { value: ShuffleAllLimit; labelKey: string }[] = [
  { value: 100, labelKey: 'shuffleAllLimit100' },
  { value: 250, labelKey: 'shuffleAllLimit250' },
  { value: 500, labelKey: 'shuffleAllLimit500' },
  { value: 1000, labelKey: 'shuffleAllLimit1000' },
  { value: 2500, labelKey: 'shuffleAllLimit2500' },
  { value: null, labelKey: 'shuffleAllLimitNone' },
];

export function ShuffleAllLimitCard() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const value = playbackSettingsStore((s) => s.shuffleAllLimit);
  const setValue = playbackSettingsStore((s) => s.setShuffleAllLimit);

  const options: DropdownOption<ShuffleAllLimit>[] = useMemo(
    () => OPTION_KEYS.map((o) => ({ value: o.value, label: t(o.labelKey) })),
    [t],
  );

  return (
    <View style={settingsStyles.section}>
      <SettingsSectionTitle>{t('shuffleAllLimit')}</SettingsSectionTitle>
      <Text style={[styles.hint, { color: colors.textSecondary }]}>{t('shuffleAllLimitHint')}</Text>
      <View style={[settingsStyles.card, { backgroundColor: colors.card }]}>
        <DropdownRow value={value} options={options} onChange={setValue} isLast />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hint: {
    fontSize: 12,
    marginBottom: 8,
    marginLeft: 4,
  },
});
