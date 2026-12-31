import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, PanResponder, StyleSheet, View, type GestureResponderEvent, type PanResponderGestureState } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';
import { hapticSuccess } from '@/services/feedback';
import { AppText } from '@/components/AppText';

interface SlideToStartProps {
  label: string;
  onComplete: () => void | Promise<unknown>;
  disabled?: boolean;
  busy?: boolean;
}

const THUMB_SIZE = 54;
const TRACK_PADDING = 5;
const HEIGHT = THUMB_SIZE + TRACK_PADDING * 2;

/**
 * Slide-to-start control. The thumb must be dragged from left to right across the track; releasing
 * past 82% of the travel triggers onComplete. Always springs back so a failed start can be retried.
 * Exposes an accessibility action so it can be activated without a drag.
 */
export function SlideToStart({ label, onComplete, disabled = false, busy = false }: SlideToStartProps) {
  const { theme } = useTheme();
  const { colors } = theme;
  const [trackWidth, setTrackWidth] = useState(0);
  const translateX = useRef(new Animated.Value(0)).current;
  const [sliding, setSliding] = useState(false);

  const maxTravel = Math.max(0, trackWidth - THUMB_SIZE - TRACK_PADDING * 2);
  const locked = disabled || busy || maxTravel <= 0;

  const lockedRef = useRef(locked);
  const maxTravelRef = useRef(maxTravel);
  const onCompleteRef = useRef(onComplete);
  const settleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    lockedRef.current = locked;
    maxTravelRef.current = maxTravel;
    onCompleteRef.current = onComplete;
  }, [locked, maxTravel, onComplete]);

  useEffect(
    () => () => {
      if (settleTimer.current) clearTimeout(settleTimer.current);
    },
    [],
  );

  const springBack = useCallback(() => {
    Animated.spring(translateX, {
      toValue: 0,
      useNativeDriver: true,
      speed: 18,
      bounciness: 5,
    }).start();
  }, [translateX]);

  const trigger = useCallback(() => {
    if (lockedRef.current) return;
    hapticSuccess();
    const travel = maxTravelRef.current;
    Animated.timing(translateX, {
      toValue: travel,
      duration: 140,
      useNativeDriver: true,
    }).start(() => {
      Promise.resolve()
        .then(() => onCompleteRef.current())
        .catch(() => {})
        .finally(() => {
          settleTimer.current = setTimeout(() => {
            springBack();
            setSliding(false);
          }, 220);
        });
    });
  }, [springBack, translateX]);

  const triggerRef = useRef(trigger);
  useEffect(() => {
    triggerRef.current = trigger;
  }, [trigger]);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => !lockedRef.current,
      onMoveShouldSetPanResponder: (_event: GestureResponderEvent, gesture: PanResponderGestureState) =>
        !lockedRef.current && Math.abs(gesture.dx) > 3 && Math.abs(gesture.dx) > Math.abs(gesture.dy),
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        if (lockedRef.current) return;
        setSliding(true);
        translateX.stopAnimation();
      },
      onPanResponderMove: (_event, gesture) => {
        const next = Math.max(0, Math.min(maxTravelRef.current, gesture.dx));
        translateX.setValue(next);
      },
      onPanResponderRelease: (_event, gesture) => {
        const travel = maxTravelRef.current;
        if (travel > 0 && gesture.dx >= travel * 0.82) {
          triggerRef.current();
        } else {
          springBack();
          setSliding(false);
        }
      },
      onPanResponderTerminate: () => {
        springBack();
        setSliding(false);
      },
    }),
  ).current;

  const trackColor = locked ? colors.surfaceSecondary : colors.primary;
  const labelColor = locked ? colors.muted : colors.onPrimary;
  const thumbColor = colors.card;
  const iconColor = locked ? colors.muted : colors.primary;

  return (
    <View
      onLayout={(event) => {
        const width = event.nativeEvent.layout.width;
        if (width > 0 && Math.abs(width - trackWidth) > 1) setTrackWidth(width);
      }}
      accessible
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint="Slide the handle to the right, or activate to start"
      accessibilityState={{ disabled: locked, busy }}
      accessibilityActions={[{ name: 'activate', label }]}
      onAccessibilityAction={(event) => {
        if (event.nativeEvent.actionName === 'activate') triggerRef.current();
      }}
      style={[
        styles.track,
        {
          height: HEIGHT,
          borderRadius: HEIGHT / 2,
          backgroundColor: trackColor,
          borderColor: locked ? colors.border : 'transparent',
          borderWidth: locked ? 1 : 0,
          opacity: busy ? 0.75 : 1,
        },
      ]}>
      <AppText
        variant="button"
        numberOfLines={1}
        style={[styles.label, { color: labelColor, opacity: sliding ? 0.5 : 1 }]}>
        {label}
      </AppText>
      <Animated.View
        {...panResponder.panHandlers}
        style={[
          styles.thumb,
          {
            width: THUMB_SIZE,
            height: THUMB_SIZE,
            borderRadius: THUMB_SIZE / 2,
            backgroundColor: thumbColor,
            shadowColor: colors.shadow,
            transform: [{ translateX }],
          },
        ]}>
        <Ionicons name={busy ? 'hourglass-outline' : 'chevron-forward'} size={24} color={iconColor} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    width: '100%',
    justifyContent: 'center',
    paddingHorizontal: TRACK_PADDING,
  },
  label: {
    textAlign: 'center',
    paddingHorizontal: THUMB_SIZE + 8,
  },
  thumb: {
    position: 'absolute',
    left: TRACK_PADDING,
    top: TRACK_PADDING,
    alignItems: 'center',
    justifyContent: 'center',
    shadowOpacity: 0.12,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
});
