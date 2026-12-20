import React from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type KeyboardTypeOptions,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors } from '../theme/colors';
import { radius, spacing, typography } from '../theme/theme';
import { withAlpha } from '../lib/format';

export interface ScreenHeaderProps {
  readonly title: string;
  readonly onBack?: () => void;
  readonly backLabel?: string;
  readonly right?: React.ReactNode;
  readonly left?: React.ReactNode;
}

export function ScreenHeader({
  title,
  onBack,
  backLabel = '←',
  right,
  left,
}: ScreenHeaderProps) {
  return (
    <View style={styles.header}>
      <View style={styles.headerLeft}>
        {onBack ? (
          <Pressable
            testID="header-back"
            accessibilityRole="button"
            onPress={onBack}
            style={styles.backBtn}
          >
            <Text style={styles.backText}>{backLabel}</Text>
          </Pressable>
        ) : null}
        {left}
        <Text style={styles.headerTitle} numberOfLines={1}>
          {title}
        </Text>
      </View>
      {right ? <View style={styles.headerRight}>{right}</View> : null}
    </View>
  );
}

export function ScreenContainer({
  children,
  style,
}: {
  readonly children: React.ReactNode;
  readonly style?: StyleProp<ViewStyle>;
}) {
  return (
    <SafeAreaView style={[styles.screen, style]} edges={['top']}>
      {children}
    </SafeAreaView>
  );
}

export function Card({
  children,
  style,
  testID,
}: {
  readonly children: React.ReactNode;
  readonly style?: StyleProp<ViewStyle>;
  readonly testID?: string;
}) {
  return (
    <View testID={testID} style={[styles.card, style]}>
      {children}
    </View>
  );
}

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

export interface ButtonProps {
  readonly label: string;
  readonly onPress?: () => void;
  readonly disabled?: boolean;
  readonly variant?: ButtonVariant;
  readonly testID?: string;
  readonly style?: StyleProp<ViewStyle>;
  readonly compact?: boolean;
}

export function Button({
  label,
  onPress,
  disabled = false,
  variant = 'primary',
  testID,
  style,
  compact = false,
}: ButtonProps) {
  const containerStyle = [
    styles.button,
    compact && styles.buttonCompact,
    variant === 'primary' && styles.buttonPrimary,
    variant === 'secondary' && styles.buttonSecondary,
    variant === 'ghost' && styles.buttonGhost,
    variant === 'danger' && styles.buttonDanger,
    disabled && styles.buttonDisabled,
    style,
  ];
  const textStyle = [
    styles.buttonText,
    variant === 'secondary' && styles.buttonTextSecondary,
    variant === 'ghost' && styles.buttonTextGhost,
    variant === 'danger' && styles.buttonTextDanger,
    disabled && styles.buttonTextDisabled,
  ];

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={containerStyle}
    >
      <Text style={textStyle}>{label}</Text>
    </Pressable>
  );
}

export interface ChipProps {
  readonly label: string;
  readonly selected?: boolean;
  readonly onPress?: () => void;
  readonly testID?: string;
  readonly style?: StyleProp<ViewStyle>;
}

export function Chip({
  label,
  selected = false,
  onPress,
  testID,
  style,
}: ChipProps) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[
        styles.chip,
        selected ? styles.chipSelected : styles.chipUnselected,
        style,
      ]}
    >
      <Text
        style={[
          styles.chipText,
          selected ? styles.chipTextSelected : styles.chipTextUnselected,
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export interface StatusPillProps {
  readonly label: string;
  readonly color: string;
  readonly testID?: string;
  readonly style?: StyleProp<ViewStyle>;
}

export function StatusPill({ label, color, testID, style }: StatusPillProps) {
  return (
    <View
      testID={testID}
      style={[
        styles.statusPill,
        {
          borderColor: color,
          backgroundColor: withAlpha(color, 0.2),
        },
        style,
      ]}
    >
      <Text style={styles.statusPillText}>{label}</Text>
    </View>
  );
}

export interface TextFieldProps {
  readonly label?: string;
  readonly value: string;
  readonly onChangeText: (text: string) => void;
  readonly placeholder?: string;
  readonly suffix?: string;
  readonly helperText?: string;
  readonly errorText?: string | null;
  readonly keyboardType?: KeyboardTypeOptions;
  readonly multiline?: boolean;
  readonly secureTextEntry?: boolean;
  readonly autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
  readonly autoCorrect?: boolean;
  readonly testID?: string;
  readonly style?: StyleProp<ViewStyle>;
}

export function TextField({
  label,
  value,
  onChangeText,
  placeholder,
  suffix,
  helperText,
  errorText,
  keyboardType,
  multiline = false,
  secureTextEntry = false,
  autoCapitalize,
  autoCorrect,
  testID,
  style,
}: TextFieldProps) {
  return (
    <View style={[styles.fieldWrap, style]}>
      {label ? <Text style={styles.fieldLabel}>{label}</Text> : null}
      <View
        style={[
          styles.inputRow,
          errorText ? styles.inputRowError : undefined,
        ]}
      >
        <TextInput
          testID={testID}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={colors.creamMuted}
          keyboardType={keyboardType}
          multiline={multiline}
          secureTextEntry={secureTextEntry}
          autoCapitalize={autoCapitalize}
          autoCorrect={autoCorrect}
          style={[styles.input, multiline && styles.inputMultiline]}
        />
        {suffix ? <Text style={styles.suffix}>{suffix}</Text> : null}
      </View>
      {errorText ? (
        <Text style={styles.errorText}>{errorText}</Text>
      ) : helperText ? (
        <Text style={styles.helperText}>{helperText}</Text>
      ) : null}
    </View>
  );
}

export interface ConfirmModalProps {
  readonly visible: boolean;
  readonly title: string;
  readonly message: string;
  readonly cancelLabel: string;
  readonly confirmLabel: string;
  readonly confirmTestID?: string;
  readonly confirmVariant?: ButtonVariant;
  readonly onCancel: () => void;
  readonly onConfirm: () => void;
}

export function ConfirmModal({
  visible,
  title,
  message,
  cancelLabel,
  confirmLabel,
  confirmTestID = 'confirm-delete',
  confirmVariant = 'danger',
  onCancel,
  onConfirm,
}: ConfirmModalProps) {
  if (!visible) return null;
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.modalBackdrop}>
        <View style={styles.modalCard}>
          <Text style={typography.heading}>{title}</Text>
          <Text style={styles.modalMessage}>{message}</Text>
          <View style={styles.modalActions}>
            <Button
              label={cancelLabel}
              variant="ghost"
              onPress={onCancel}
              testID="cancel-modal"
            />
            <Button
              label={confirmLabel}
              variant={confirmVariant}
              onPress={onConfirm}
              testID={confirmTestID}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

export interface BottomSheetModalProps {
  readonly visible: boolean;
  readonly title: string;
  readonly onClose: () => void;
  readonly closeLabel: string;
  readonly children: React.ReactNode;
}

export function BottomSheetModal({
  visible,
  title,
  onClose,
  closeLabel,
  children,
}: BottomSheetModalProps) {
  if (!visible) return null;
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.sheetBackdrop}>
        <View style={styles.sheetCard}>
          <View style={styles.sheetHeader}>
            <Text style={typography.heading}>{title}</Text>
            <Button
              label={closeLabel}
              variant="ghost"
              compact
              onPress={onClose}
              testID="close-sheet"
            />
          </View>
          <ScrollView style={styles.sheetBody}>{children}</ScrollView>
        </View>
      </View>
    </Modal>
  );
}

export function ErrorBanner({
  message,
  testID,
}: {
  readonly message: string;
  readonly testID?: string;
}) {
  return (
    <View testID={testID} style={styles.errorBanner}>
      <Text style={styles.errorBannerText}>{message}</Text>
    </View>
  );
}

export function NoticeBanner({
  message,
  testID,
  tone = 'warning',
}: {
  readonly message: string;
  readonly testID?: string;
  readonly tone?: 'warning' | 'success';
}) {
  const accent = tone === 'success' ? colors.blossom : colors.warning;
  return (
    <View
      testID={testID}
      style={[
        styles.noticeBanner,
        {
          borderColor: accent,
          backgroundColor: withAlpha(accent, 0.14),
        },
      ]}
    >
      <Text style={[styles.noticeText, { color: accent }]}>{message}</Text>
    </View>
  );
}

export function EmptyState({
  title,
  body,
  testID,
  textStyle,
}: {
  readonly title: string;
  readonly body?: string;
  readonly testID?: string;
  readonly textStyle?: StyleProp<TextStyle>;
}) {
  return (
    <View testID={testID} style={styles.emptyState}>
      <Text style={[typography.heading, styles.emptyTitle, textStyle]}>
        {title}
      </Text>
      {body ? <Text style={styles.emptyBody}>{body}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.ink,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.outline,
    backgroundColor: colors.ink,
    gap: spacing.sm,
  },
  headerLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  headerTitle: {
    ...typography.title,
    flexShrink: 1,
  },
  backBtn: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceRaised,
  },
  backText: {
    color: colors.cream,
    fontSize: 16,
    fontWeight: '600',
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.outline,
    padding: spacing.lg,
  },
  button: {
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonCompact: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  buttonPrimary: {
    backgroundColor: colors.inkRed,
  },
  buttonSecondary: {
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderColor: colors.outline,
  },
  buttonGhost: {
    backgroundColor: 'transparent',
  },
  buttonDanger: {
    backgroundColor: withAlpha(colors.error, 0.16),
    borderWidth: 1,
    borderColor: colors.error,
  },
  buttonDisabled: {
    opacity: 0.45,
  },
  buttonText: {
    color: colors.cream,
    fontSize: 14,
    fontWeight: '600',
  },
  buttonTextSecondary: {
    color: colors.cream,
  },
  buttonTextGhost: {
    color: colors.creamMuted,
  },
  buttonTextDanger: {
    color: colors.error,
  },
  buttonTextDisabled: {
    color: colors.creamMuted,
  },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  chipSelected: {
    backgroundColor: withAlpha(colors.inkRed, 0.28),
    borderColor: colors.inkRed,
  },
  chipUnselected: {
    backgroundColor: colors.surface,
    borderColor: colors.outline,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '600',
  },
  chipTextSelected: {
    color: colors.cream,
  },
  chipTextUnselected: {
    color: colors.creamMuted,
  },
  statusPill: {
    alignSelf: 'flex-start',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
    borderWidth: 1.5,
  },
  statusPillText: {
    color: colors.cream,
    fontSize: 12,
    fontWeight: '600',
  },
  fieldWrap: {
    gap: spacing.xs,
  },
  fieldLabel: {
    ...typography.caption,
    color: colors.creamMuted,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderColor: colors.outline,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
  },
  inputRowError: {
    borderColor: colors.error,
  },
  input: {
    flex: 1,
    color: colors.cream,
    fontSize: 15,
    paddingVertical: spacing.sm + 2,
  },
  inputMultiline: {
    minHeight: 72,
    textAlignVertical: 'top',
  },
  suffix: {
    color: colors.creamMuted,
    fontSize: 14,
    marginLeft: spacing.sm,
  },
  helperText: {
    ...typography.caption,
    color: colors.creamMuted,
  },
  errorText: {
    ...typography.caption,
    color: colors.error,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: withAlpha(colors.ink, 0.78),
    justifyContent: 'center',
    padding: spacing.xl,
  },
  modalCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.outline,
    padding: spacing.xl,
    gap: spacing.md,
  },
  modalMessage: {
    ...typography.body,
    color: colors.creamMuted,
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: withAlpha(colors.ink, 0.72),
    justifyContent: 'flex-end',
  },
  sheetCard: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.outline,
    maxHeight: '82%',
    padding: spacing.lg,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  sheetBody: {
    flexGrow: 0,
  },
  errorBanner: {
    backgroundColor: withAlpha(colors.error, 0.16),
    borderWidth: 1,
    borderColor: colors.error,
    borderRadius: radius.sm,
    padding: spacing.md,
  },
  errorBannerText: {
    color: colors.error,
    fontSize: 13,
  },
  noticeBanner: {
    borderWidth: 1,
    borderRadius: radius.sm,
    padding: spacing.md,
  },
  noticeText: {
    fontSize: 13,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xxl,
    gap: spacing.sm,
  },
  emptyTitle: {
    textAlign: 'center',
  },
  emptyBody: {
    ...typography.body,
    color: colors.creamMuted,
    textAlign: 'center',
  },
});
