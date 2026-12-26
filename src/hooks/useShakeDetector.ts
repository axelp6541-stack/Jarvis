import { useCallback, useEffect, useRef, useState } from 'react';
import type { ShakeSettings } from '../types/jarvis';

export type SensorStatus =
  | 'unsupported'
  | 'inactive'
  | 'permission_required'
  | 'denied'
  | 'active'
  | 'no_signal';

export interface MotionReading {
  x: number;
  y: number;
  z: number;
  magnitude: number;
  delta: number;
}

interface DeviceMotionEventWithPerm {
  requestPermission?: () => Promise<'granted' | 'denied'>;
}

export function useShakeDetector(
  settings: ShakeSettings,
  onShake: (peakDelta: number) => void
) {
  const isSupported =
    typeof window !== 'undefined' && 'DeviceMotionEvent' in window;

  const needsPermission =
    isSupported &&
    typeof (window.DeviceMotionEvent as unknown as DeviceMotionEventWithPerm)
      .requestPermission === 'function';

  const [status, setStatus] = useState<SensorStatus>(() => {
    if (!isSupported) return 'unsupported';
    if (!settings.enabled) return 'inactive';
    if (needsPermission) return 'permission_required';
    return 'active';
  });

  const [permissionGranted, setPermissionGranted] = useState(!needsPermission);
  const [reading, setReading] = useState<MotionReading>({
    x: 0,
    y: 0,
    z: 0,
    magnitude: 0,
    delta: 0,
  });
  const [lastPeak, setLastPeak] = useState(0);
  const [lastTriggerAt, setLastTriggerAt] = useState<number | null>(null);
  const [signalReceived, setSignalReceived] = useState(false);

  const prevMagRef = useRef<number | null>(null);
  const lastTriggerRef = useRef(0);
  const onShakeRef = useRef(onShake);
  const settingsRef = useRef(settings);

  onShakeRef.current = onShake;
  settingsRef.current = settings;

  const requestPermission = useCallback(async (): Promise<boolean> => {
    if (!isSupported) {
      setStatus('unsupported');
      return false;
    }
    const ctor = window.DeviceMotionEvent as unknown as DeviceMotionEventWithPerm;
    if (typeof ctor.requestPermission === 'function') {
      try {
        const result = await ctor.requestPermission();
        if (result === 'granted') {
          setPermissionGranted(true);
          setStatus(settingsRef.current.enabled ? 'active' : 'inactive');
          return true;
        }
        setPermissionGranted(false);
        setStatus('denied');
        return false;
      } catch {
        setStatus('denied');
        return false;
      }
    }
    setPermissionGranted(true);
    setStatus(settingsRef.current.enabled ? 'active' : 'inactive');
    return true;
  }, [isSupported]);

  useEffect(() => {
    if (!isSupported) {
      setStatus('unsupported');
      return;
    }
    if (!settings.enabled) {
      setStatus('inactive');
      return;
    }
    if (needsPermission && !permissionGranted) {
      setStatus('permission_required');
      return;
    }

    setStatus('active');
    setSignalReceived(false);
    let gotAny = false;
    let lastUiUpdate = 0;

    const noSignalTimer = window.setTimeout(() => {
      if (!gotAny) {
        setStatus('no_signal');
      }
    }, 3500);

    const handleMotion = (event: DeviceMotionEvent) => {
      const acc = event.accelerationIncludingGravity ?? event.acceleration;
      if (!acc) return;

      const x = Number(acc.x ?? 0);
      const y = Number(acc.y ?? 0);
      const z = Number(acc.z ?? 0);
      if (Number.isNaN(x) || Number.isNaN(y) || Number.isNaN(z)) return;

      if (!gotAny) {
        gotAny = true;
        setSignalReceived(true);
        setStatus('active');
      }

      const magnitude = Math.sqrt(x * x + y * y + z * z);
      const delta = prevMagRef.current === null ? 0 : Math.abs(magnitude - prevMagRef.current);
      prevMagRef.current = magnitude;

      const now = Date.now();
      // Throttle UI readout updates for smooth performance
      if (now - lastUiUpdate > 85) {
        lastUiUpdate = now;
        setReading({ x, y, z, magnitude, delta });
      }

      const { threshold, cooldownMs } = settingsRef.current;
      if (delta >= threshold && now - lastTriggerRef.current >= cooldownMs) {
        lastTriggerRef.current = now;
        setLastPeak(delta);
        setLastTriggerAt(now);
        onShakeRef.current(delta);
      }
    };

    window.addEventListener('devicemotion', handleMotion);
    return () => {
      window.clearTimeout(noSignalTimer);
      window.removeEventListener('devicemotion', handleMotion);
    };
  }, [isSupported, needsPermission, permissionGranted, settings.enabled]);

  return {
    isSupported,
    needsPermission,
    permissionGranted,
    status,
    reading,
    lastPeak,
    lastTriggerAt,
    signalReceived,
    requestPermission,
  };
}
