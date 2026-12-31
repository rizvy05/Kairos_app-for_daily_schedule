import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme, readableOn } from '@/theme';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';

export type ToastTone = 'default' | 'success' | 'error';

export interface ConfirmOptions {
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
}

interface ToastState {
  id: number;
  message: string;
  tone: ToastTone;
}

interface FeedbackContextValue {
  toast: (message: string, tone?: ToastTone) => void;
  confirm: (options: ConfirmOptions) => Promise<boolean>;
}

const FeedbackContext = createContext<FeedbackContextValue | null>(null);

export function FeedbackProvider({ children }: { children: React.ReactNode }) {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const [toastState, setToastState] = useState<ToastState | null>(null);
  const [confirmState, setConfirmState] = useState<ConfirmOptions | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const confirmResolver = useRef<((value: boolean) => void) | null>(null);

  useEffect(
    () => () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    },
    [],
  );

  const toast = useCallback((message: string, tone: ToastTone = 'default') => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToastState({ id: Date.now(), message, tone });
    toastTimer.current = setTimeout(() => {
      setToastState(null);
      toastTimer.current = null;
    }, tone === 'error' ? 3600 : 2600);
  }, []);

  const confirm = useCallback((options: ConfirmOptions): Promise<boolean> => {
    // Resolve a previous unresolved confirmation as cancelled so no promise hangs.
    if (confirmResolver.current) {
      confirmResolver.current(false);
      confirmResolver.current = null;
    }
    setConfirmState(options);
    return new Promise<boolean>((resolve) => {
      confirmResolver.current = resolve;
    });
  }, []);

  const settleConfirm = useCallback((value: boolean) => {
    const resolver = confirmResolver.current;
    confirmResolver.current = null;
    setConfirmState(null);
    if (resolver) resolver(value);
  }, []);

  const value = useMemo<FeedbackContextValue>(() => ({ toast, confirm }), [toast, confirm]);

  const toneIcon: Record<ToastTone, keyof typeof Ionicons.glyphMap> = {
    default: 'information-circle-outline',
    success: 'checkmark-circle-outline',
    error: 'alert-circle-outline',
  };
  const toastBg = theme.colors.text;
  const toastFg = readableOn(toastBg);
  const toneColor = toastState?.tone === 'error' ? theme.colors.danger : toastState?.tone === 'success' ? theme.colors.success : toastFg;

  return (
    <FeedbackContext.Provider value={value}>
      {children}

      {toastState ? (
        <View pointerEvents="none" style={[styles.toastWrap, { top: insets.top + 8 }]}>
          <View
            accessibilityLiveRegion="polite"
            style={[
              styles.toast,
              {
                backgroundColor: toastBg,
                borderRadius: theme.radii.md,
                paddingHorizontal: 14,
                paddingVertical: theme.layout.compact ? 9 : 11,
                shadowColor: theme.colors.shadow,
              },
            ]}>
            <Ionicons name={toneIcon[toastState.tone]} size={18} color={toneColor} />
            <AppText variant="small" style={{ color: toastFg, fontWeight: '600', flexShrink: 1 }}>
              {toastState.message}
            </AppText>
          </View>
        </View>
      ) : null}

      <Modal visible={confirmState !== null} transparent animationType={theme.motion ? 'fade' : 'none'} onRequestClose={() => settleConfirm(false)} statusBarTranslucent>
        <View style={[styles.backdrop, { backgroundColor: theme.colors.overlay }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => settleConfirm(false)} accessibilityLabel="Close dialog" />
          {confirmState ? (
            <View
              style={[
                styles.dialog,
                {
                  backgroundColor: theme.colors.surface,
                  borderRadius: theme.radii.xl,
                  padding: theme.layout.cardPadding + 4,
                  borderColor: theme.colors.border,
                  shadowColor: theme.colors.shadow,
                },
              ]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View
                  style={{
                    width: 38,
                    height: 38,
                    borderRadius: 19,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: confirmState.destructive ? theme.colors.dangerSoft : theme.colors.primarySoft,
                  }}>
                  <Ionicons
                    name={confirmState.destructive ? 'warning-outline' : 'help-circle-outline'}
                    size={20}
                    color={confirmState.destructive ? theme.colors.danger : theme.colors.primary}
                  />
                </View>
                <AppText variant="subheading" style={{ flex: 1 }}>
                  {confirmState.title}
                </AppText>
              </View>
              {confirmState.message ? (
                <AppText variant="body" color="secondary" style={{ marginTop: 12 }}>
                  {confirmState.message}
                </AppText>
              ) : null}
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 20 }}>
                <Button
                  label={confirmState.cancelLabel ?? 'Cancel'}
                  variant="secondary"
                  onPress={() => settleConfirm(false)}
                  style={{ flex: 1 }}
                />
                <Button
                  label={confirmState.confirmLabel ?? 'Confirm'}
                  variant={confirmState.destructive ? 'dangerSolid' : 'primary'}
                  onPress={() => settleConfirm(true)}
                  style={{ flex: 1 }}
                />
              </View>
            </View>
          ) : null}
        </View>
      </Modal>
    </FeedbackContext.Provider>
  );
}

export function useFeedback(): FeedbackContextValue {
  const ctx = useContext(FeedbackContext);
  if (!ctx) throw new Error('useFeedback must be used inside FeedbackProvider');
  return ctx;
}

const styles = StyleSheet.create({
  toastWrap: {
    position: 'absolute',
    left: 16,
    right: 16,
    alignItems: 'center',
    zIndex: 1000,
    elevation: 20,
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    maxWidth: '100%',
    shadowOpacity: 0.18,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  dialog: {
    width: '100%',
    maxWidth: 420,
    borderWidth: 1,
    shadowOpacity: 0.2,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 10 },
    elevation: 12,
  },
});
