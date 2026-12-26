import { useCallback, useEffect, useRef, useState } from 'react';
import { FilesetResolver, HandLandmarker, type NormalizedLandmark } from '@mediapipe/tasks-vision';
import type { GestureConfig, GestureId } from '../types/jarvis';

export const GESTURE_LABELS: Record<GestureId, { label: string; description: string }> = {
  open_palm: { label: 'Mano abierta', description: 'Abrir panel principal' },
  closed_fist: { label: 'Puño cerrado', description: 'Pausar una acción' },
  thumbs_up: { label: 'Pulgar arriba', description: 'Confirmar una acción' },
  peace: { label: 'Dos dedos', description: 'Cambiar de herramienta' },
  pointing: { label: 'Dedo índice', description: 'Seleccionar elemento' },
  wave: { label: 'Saludo con la mano', description: 'Mostrar mensaje de bienvenida' },
};

const HAND_CONNECTIONS: Array<[number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

function dist(a: NormalizedLandmark, b: NormalizedLandmark): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function classifyGesture(
  landmarks: NormalizedLandmark[],
  wristHistory: Array<{ x: number; t: number }>
): GestureId | null {
  if (landmarks.length < 21) return null;

  const wrist = landmarks[0];
  const palmScale = dist(wrist, landmarks[9]) || 0.001;

  const indexExt = dist(landmarks[8], wrist) > dist(landmarks[6], wrist) * 1.12;
  const middleExt = dist(landmarks[12], wrist) > dist(landmarks[10], wrist) * 1.12;
  const ringExt = dist(landmarks[16], wrist) > dist(landmarks[14], wrist) * 1.12;
  const pinkyExt = dist(landmarks[20], wrist) > dist(landmarks[18], wrist) * 1.12;

  const thumbExt = dist(landmarks[4], landmarks[17]) > dist(landmarks[3], landmarks[17]) * 1.08;
  const thumbUp =
    landmarks[4].y < landmarks[3].y &&
    landmarks[4].y < landmarks[5].y - palmScale * 0.25 &&
    thumbExt;

  const allFourExt = indexExt && middleExt && ringExt && pinkyExt;
  const allFourCurled = !indexExt && !middleExt && !ringExt && !pinkyExt;

  // Check wave oscillation when open palm is shown
  if (allFourExt && thumbExt) {
    const now = performance.now();
    const recent = wristHistory.filter((p) => now - p.t < 1100);
    if (recent.length >= 6) {
      let minX = 1;
      let maxX = 0;
      let reversals = 0;
      let lastDir = 0;
      for (let i = 1; i < recent.length; i++) {
        const dx = recent[i].x - recent[i - 1].x;
        minX = Math.min(minX, recent[i].x);
        maxX = Math.max(maxX, recent[i].x);
        if (Math.abs(dx) > 0.015) {
          const dir = dx > 0 ? 1 : -1;
          if (lastDir !== 0 && dir !== lastDir) reversals++;
          lastDir = dir;
        }
      }
      if (maxX - minX > 0.14 && reversals >= 2) {
        return 'wave';
      }
    }
    return 'open_palm';
  }

  if (thumbUp && allFourCurled) return 'thumbs_up';
  if (allFourCurled && !thumbUp) return 'closed_fist';
  if (indexExt && middleExt && !ringExt && !pinkyExt) return 'peace';
  if (indexExt && !middleExt && !ringExt && !pinkyExt) return 'pointing';

  return null;
}

export type CameraStatus = 'idle' | 'loading' | 'active' | 'error';

export function useHandGestures(
  config: GestureConfig,
  onGestureTriggered: (gesture: GestureId) => void
) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const landmarkerRef = useRef<HandLandmarker | null>(null);
  const rafRef = useRef<number>(0);
  const wristHistoryRef = useRef<Array<{ x: number; t: number }>>([]);
  const lastTriggerRef = useRef<{ gesture: GestureId | null; time: number }>({
    gesture: null,
    time: 0,
  });

  const [cameraStatus, setCameraStatus] = useState<CameraStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [detectedGesture, setDetectedGesture] = useState<GestureId | null>(null);
  const [handsCount, setHandsCount] = useState(0);
  const [lastTriggered, setLastTriggered] = useState<{ gesture: GestureId; at: number } | null>(
    null
  );

  const configRef = useRef(config);
  const onTriggerRef = useRef(onGestureTriggered);
  configRef.current = config;
  onTriggerRef.current = onGestureTriggered;

  const stopCamera = useCallback(() => {
    if (rafRef.current) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }
    wristHistoryRef.current = [];
    setDetectedGesture(null);
    setHandsCount(0);
    setCameraStatus('idle');
  }, []);

  const ensureLandmarker = useCallback(async () => {
    if (landmarkerRef.current) return landmarkerRef.current;
    const vision = await FilesetResolver.forVisionTasks(
      'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm'
    );
    const landmarker = await HandLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath:
          'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
        delegate: 'GPU',
      },
      runningMode: 'VIDEO',
      numHands: 1,
      minHandDetectionConfidence: 0.55,
      minHandPresenceConfidence: 0.55,
      minTrackingConfidence: 0.5,
    });
    landmarkerRef.current = landmarker;
    return landmarker;
  }, []);

  const startCamera = useCallback(async () => {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Este navegador no permite acceso a la cámara.');
      setCameraStatus('error');
      return;
    }

    setCameraStatus('loading');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 640 },
          height: { ideal: 480 },
        },
        audio: false,
      });
      streamRef.current = stream;

      const video = videoRef.current;
      if (!video) {
        stopCamera();
        return;
      }

      video.srcObject = stream;
      await video.play();

      const landmarker = await ensureLandmarker();
      setCameraStatus('active');

      let lastVideoTime = -1;
      const detect = () => {
        const currentVideo = videoRef.current;
        const canvas = canvasRef.current;
        if (!currentVideo || !streamRef.current) return;

        if (currentVideo.readyState >= 2 && currentVideo.currentTime !== lastVideoTime) {
          lastVideoTime = currentVideo.currentTime;
          const result = landmarker.detectForVideo(currentVideo, performance.now());

          if (canvas) {
            const w = currentVideo.videoWidth || 640;
            const h = currentVideo.videoHeight || 480;
            if (canvas.width !== w || canvas.height !== h) {
              canvas.width = w;
              canvas.height = h;
            }
            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.clearRect(0, 0, w, h);

              if (result.landmarks && result.landmarks.length > 0) {
                const lms = result.landmarks[0];
                // Draw glowing cyan skeleton
                ctx.strokeStyle = 'rgba(34, 211, 238, 0.85)';
                ctx.lineWidth = 2.5;
                for (const [a, b] of HAND_CONNECTIONS) {
                  const p1 = lms[a];
                  const p2 = lms[b];
                  ctx.beginPath();
                  ctx.moveTo(p1.x * w, p1.y * h);
                  ctx.lineTo(p2.x * w, p2.y * h);
                  ctx.stroke();
                }
                for (const lm of lms) {
                  ctx.fillStyle = '#e0f2fe';
                  ctx.beginPath();
                  ctx.arc(lm.x * w, lm.y * h, 4, 0, Math.PI * 2);
                  ctx.fill();
                  ctx.strokeStyle = '#0ea5e9';
                  ctx.lineWidth = 1.5;
                  ctx.stroke();
                }
              }
            }
          }

          if (result.landmarks && result.landmarks.length > 0) {
            const lms = result.landmarks[0];
            setHandsCount(result.landmarks.length);
            const now = performance.now();
            wristHistoryRef.current.push({ x: lms[0].x, t: now });
            wristHistoryRef.current = wristHistoryRef.current.filter((p) => now - p.t < 1200);

            const gesture = classifyGesture(lms, wristHistoryRef.current);
            setDetectedGesture(gesture);

            if (gesture) {
              const elapsed = Date.now() - lastTriggerRef.current.time;
              if (elapsed >= configRef.current.cooldownMs) {
                lastTriggerRef.current = { gesture, time: Date.now() };
                setLastTriggered({ gesture, at: Date.now() });
                onTriggerRef.current(gesture);
              }
            }
          } else {
            setHandsCount(0);
            setDetectedGesture(null);
          }
        }

        rafRef.current = window.requestAnimationFrame(detect);
      };

      rafRef.current = window.requestAnimationFrame(detect);
    } catch (err) {
      stopCamera();
      const raw = err instanceof Error ? err.message : String(err);
      if (raw.toLowerCase().includes('denied') || raw.toLowerCase().includes('notallowed')) {
        setError(
          'Permiso de cámara denegado. Habilita el acceso a la cámara en tu navegador para activar MediaPipe Hands.'
        );
      } else if (raw.toLowerCase().includes('notfound') || raw.toLowerCase().includes('device')) {
        setError('No se encontró una cámara disponible en este dispositivo.');
      } else {
        setError(
          `No se pudo iniciar el reconocimiento de manos con MediaPipe: ${raw.slice(0, 180)}`
        );
      }
      setCameraStatus('error');
    }
  }, [ensureLandmarker, stopCamera]);

  useEffect(() => {
    return () => {
      stopCamera();
      if (landmarkerRef.current) {
        landmarkerRef.current.close();
        landmarkerRef.current = null;
      }
    };
  }, [stopCamera]);

  return {
    videoRef,
    canvasRef,
    cameraStatus,
    error,
    clearError: () => setError(null),
    detectedGesture,
    handsCount,
    lastTriggered,
    startCamera,
    stopCamera,
  };
}
