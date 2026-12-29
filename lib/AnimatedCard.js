import React, { useRef, useEffect, useCallback } from 'react';
import { Animated, TouchableOpacity, StyleSheet } from 'react-native';

/**
 * Reusable press-scale hook.
 * Use when you want scale animation without the fade-in wrapper
 * (e.g. small buttons, icons).
 */
export function usePressAnimation(toValue = 0.96) {
  const scale = useRef(new Animated.Value(1)).current;

  const onPressIn = useCallback(() => {
    Animated.spring(scale, {
      toValue,
      useNativeDriver: true,
      speed: 40,
      bounciness: 4,
    }).start();
  }, [scale, toValue]);

  const onPressOut = useCallback(() => {
    Animated.spring(scale, {
      toValue: 1,
      useNativeDriver: true,
      speed: 40,
      bounciness: 4,
    }).start();
  }, [scale]);

  return { scale, onPressIn, onPressOut };
}

/**
 * Animated card wrapper:
 *  - Press-scale (0.96) on pressIn / back to 1 on pressOut
 *  - Fade-in on mount with staggerable `delay`
 *  - Automatically lifts an explicit `width` (e.g. '48%' in a grid)
 *    to the outer Animated.View so flexWrap layout stays intact.
 */
export function AnimatedCard({
  style,
  onPress,
  children,
  delay = 0,
  activeOpacity = 0.95,
  disabled = false,
}) {
  const { scale, onPressIn, onPressOut } = usePressAnimation();
  const opacity = useRef(new Animated.Value(0)).current;
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    Animated.timing(opacity, {
      toValue: 1,
      duration: 350,
      delay,
      useNativeDriver: true,
    }).start();
  }, [opacity, delay]);

  // Extract explicit width (if any) and apply it to the wrapper,
  // not the TouchableOpacity — so grid `flexWrap` layout is preserved.
  const flat = StyleSheet.flatten(style || {});
  const explicitWidth = flat?.width;
  const innerStyle =
    explicitWidth !== undefined ? [style, { width: '100%' }] : style;

  return (
    <Animated.View style={[{ width: explicitWidth }, { opacity, transform: [{ scale }] }]}>
      <TouchableOpacity
        style={innerStyle}
        onPress={onPress}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        activeOpacity={activeOpacity}
        disabled={disabled}
      >
        {children}
      </TouchableOpacity>
    </Animated.View>
  );
}