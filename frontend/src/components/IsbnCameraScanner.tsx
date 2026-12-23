'use client';

import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { BrowserCodeReader } from '@zxing/browser';
import { Camera, Flashlight, ImagePlus, X } from 'lucide-react';
import {
  createIsbnOneDReader,
  createNativeBarcodeDetector,
  decodeBarcodeFromImageFile,
  decodeBarcodeTextFromCanvas,
  extractIsbnCandidate,
  type NativeBarcodeDetectorLike,
} from '@/lib/barcodeScanner';

interface IsbnCameraScannerProps {
  onDetected: (isbn: string) => void;
  onClose: () => void;
}

type ExtendedCapabilities = MediaTrackCapabilities & {
  focusMode?: string[];
  torch?: boolean;
};

type ExtendedConstraintSet = MediaTrackConstraintSet & {
  focusMode?: string;
  torch?: boolean;
};

const SCAN_INTERVAL_MS = 120;

export function IsbnCameraScanner({ onDetected, onClose }: IsbnCameraScannerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoTrackRef = useRef<MediaStreamTrack | null>(null);
  const detectedRef = useRef(false);
  const onDetectedRef = useRef(onDetected);
  onDetectedRef.current = onDetected;

  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [requestedDeviceId, setRequestedDeviceId] = useState<string>('');
  const [activeDeviceId, setActiveDeviceId] = useState<string>('');
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [decodingImage, setDecodingImage] = useState(false);
  const [statusMessage, setStatusMessage] = useState('Starting camera...');
  const [cameraError, setCameraError] = useState('');

  useEffect(() => {
    let cancelled = false;
    let activeStream: MediaStream | null = null;
    let trackSupportsTorch = false;
    let scanTimer: ReturnType<typeof setTimeout> | null = null;
    let nativeDetector: NativeBarcodeDetectorLike | null = null;

    const { reader, hints } = createIsbnOneDReader();
    const workCanvas =
      typeof document !== 'undefined' ? document.createElement('canvas') : null;

    const stopMedia = () => {
      if (scanTimer !== null) {
        clearTimeout(scanTimer);
        scanTimer = null;
      }

      if (videoTrackRef.current && trackSupportsTorch) {
        void videoTrackRef.current
          .applyConstraints({
            advanced: [{ torch: false } as ExtendedConstraintSet],
          })
          .catch(() => {});
      }
      videoTrackRef.current = null;

      if (activeStream) {
        for (const track of activeStream.getTracks()) {
          track.stop();
        }
        activeStream = null;
      }

      const videoEl = videoRef.current;
      if (videoEl) {
        const srcStream = videoEl.srcObject as MediaStream | null;
        if (srcStream) {
          for (const track of srcStream.getTracks()) {
            track.stop();
          }
        }
        BrowserCodeReader.cleanVideoSource(videoEl);
      }
    };

    const handleDecodedText = (rawText: string) => {
      const candidate = extractIsbnCandidate(rawText);
      if (!candidate) {
        setStatusMessage('Barcode detected, waiting for a valid 10- or 13-digit ISBN...');
        return false;
      }
      detectedRef.current = true;
      stopMedia();
      onDetectedRef.current(candidate);
      return true;
    };

    const startScanner = async () => {
      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia
      ) {
        setCameraError(
          'Camera access is unavailable in this browser or context. Enter the ISBN manually or upload a barcode photo.'
        );
        return;
      }

      try {
        const videoConstraints: MediaTrackConstraints = requestedDeviceId
          ? {
              deviceId: { exact: requestedDeviceId },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            }
          : {
              facingMode: { ideal: 'environment' },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            };

        const [stream, detector] = await Promise.all([
          navigator.mediaDevices.getUserMedia({ video: videoConstraints }),
          createNativeBarcodeDetector(),
        ]);

        if (cancelled) {
          for (const track of stream.getTracks()) {
            track.stop();
          }
          return;
        }

        activeStream = stream;
        nativeDetector = detector;

        const videoTrack = stream.getVideoTracks()[0] ?? null;
        videoTrackRef.current = videoTrack;

        if (videoTrack) {
          const trackDeviceId = videoTrack.getSettings().deviceId ?? '';
          if (trackDeviceId) {
            setActiveDeviceId(trackDeviceId);
          }

          if (typeof videoTrack.getCapabilities === 'function') {
            try {
              const caps = videoTrack.getCapabilities() as ExtendedCapabilities;
              trackSupportsTorch = Boolean(caps.torch);
              setTorchSupported(trackSupportsTorch);
              setTorchOn(false);
              if (Array.isArray(caps.focusMode) && caps.focusMode.includes('continuous')) {
                void videoTrack
                  .applyConstraints({
                    advanced: [{ focusMode: 'continuous' } as ExtendedConstraintSet],
                  })
                  .catch(() => {});
              }
            } catch {
              // Ignore unsupported capability inspection
            }
          }
        }

        const videoDevices = await BrowserCodeReader.listVideoInputDevices();
        if (cancelled) {
          stopMedia();
          return;
        }
        setDevices(videoDevices);

        const videoEl = videoRef.current;
        if (!videoEl) {
          stopMedia();
          return;
        }

        videoEl.srcObject = stream;
        if (videoEl.paused) {
          await videoEl.play();
        }

        if (cancelled) {
          stopMedia();
          return;
        }

        setStatusMessage('Align the ISBN barcode inside the box (keep steady for focus)');
        setCameraError('');

        let tick = 0;

        const runScanLoop = async () => {
          if (cancelled || detectedRef.current) return;

          const currentVideo = videoRef.current;
          if (
            currentVideo &&
            currentVideo.readyState >= 2 &&
            currentVideo.videoWidth > 0 &&
            currentVideo.videoHeight > 0
          ) {
            // 1. Prefer native BarcodeDetector when available (handles any angle/tilt rapidly)
            if (nativeDetector) {
              try {
                const detections = await nativeDetector.detect(currentVideo);
                if (cancelled || detectedRef.current) return;
                for (const item of detections) {
                  if (item.rawValue && handleDecodedText(item.rawValue)) {
                    return;
                  }
                }
              } catch {
                // Fall back to ZXing canvas decoding below
              }
            }

            // 2. Multi-pass ZXing canvas decoder (center crop + full frame + 90-deg + mirror fallback)
            if (workCanvas) {
              const ctx =
                workCanvas.getContext('2d', { willReadFrequently: true }) ??
                workCanvas.getContext('2d');

              if (ctx) {
                const vw = currentVideo.videoWidth;
                const vh = currentVideo.videoHeight;

                // Center ROI strip matching the viewfinder guide box
                const sx = Math.round(vw * 0.12);
                const sy = Math.round(vh * 0.2);
                const sw = Math.max(1, Math.round(vw * 0.76));
                const sh = Math.max(1, Math.round(vh * 0.6));
                const roiScale = Math.min(1, 960 / Math.max(sw, sh));
                workCanvas.width = Math.max(1, Math.round(sw * roiScale));
                workCanvas.height = Math.max(1, Math.round(sh * roiScale));
                ctx.drawImage(
                  currentVideo,
                  sx,
                  sy,
                  sw,
                  sh,
                  0,
                  0,
                  workCanvas.width,
                  workCanvas.height
                );

                const roiHit = decodeBarcodeTextFromCanvas(workCanvas, reader, hints, {
                  tryGlobalHistogram: true,
                  tryRotate90: tick % 2 === 0,
                  tryMirrored: tick % 4 === 3,
                });
                if (roiHit && handleDecodedText(roiHit)) {
                  return;
                }

                // Every 2nd tick also inspect the full uncropped frame
                if (tick % 2 === 1) {
                  const fullScale = Math.min(1, 960 / Math.max(vw, vh));
                  workCanvas.width = Math.max(1, Math.round(vw * fullScale));
                  workCanvas.height = Math.max(1, Math.round(vh * fullScale));
                  ctx.drawImage(currentVideo, 0, 0, vw, vh, 0, 0, workCanvas.width, workCanvas.height);

                  const fullHit = decodeBarcodeTextFromCanvas(workCanvas, reader, hints, {
                    tryGlobalHistogram: true,
                    tryRotate90: tick % 4 === 1,
                    tryMirrored: false,
                  });
                  if (fullHit && handleDecodedText(fullHit)) {
                    return;
                  }
                }
              }
            }

            tick += 1;
          }

          if (!cancelled && !detectedRef.current) {
            scanTimer = setTimeout(() => {
              void runScanLoop();
            }, SCAN_INTERVAL_MS);
          }
        };

        scanTimer = setTimeout(() => {
          void runScanLoop();
        }, SCAN_INTERVAL_MS);
      } catch (err) {
        if (cancelled) return;
        stopMedia();
        const message =
          err instanceof Error && /permission|denied|notallowed/i.test(err.message)
            ? 'Camera permission was denied. Allow camera access, upload a photo, or type the ISBN manually.'
            : 'Could not start camera scanner. Ensure a camera is connected, upload a photo, or enter the ISBN manually.';
        setCameraError(message);
      }
    };

    void startScanner();

    return () => {
      cancelled = true;
      stopMedia();
    };
  }, [requestedDeviceId]);

  const handleToggleTorch = async () => {
    const track = videoTrackRef.current;
    if (!track || !torchSupported) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as ExtendedConstraintSet],
      });
      setTorchOn(next);
    } catch {
      // Ignore if device rejects torch toggle
    }
  };

  const handleImageUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setDecodingImage(true);
    setCameraError('');
    setStatusMessage('Reading barcode from image...');

    try {
      const raw = await decodeBarcodeFromImageFile(file);
      if (!raw) {
        setStatusMessage('No barcode found in that image. Try a clearer, well-lit photo.');
        return;
      }
      const candidate = extractIsbnCandidate(raw);
      if (!candidate) {
        setStatusMessage('Detected a barcode, but it does not look like a 10- or 13-digit ISBN.');
        return;
      }
      detectedRef.current = true;
      onDetectedRef.current(candidate);
    } catch {
      setStatusMessage('Could not read that image. Try another photo or enter the ISBN manually.');
    } finally {
      setDecodingImage(false);
    }
  };

  return (
    <div className="rounded-xl border border-[var(--paper-border)] bg-[var(--paper-bg)] p-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--ink-primary)]">
          <Camera className="h-3.5 w-3.5 text-[var(--accent)]" />
          <span>ISBN Barcode Scanner</span>
        </div>

        <div className="flex items-center gap-1.5">
          {torchSupported && (
            <button
              type="button"
              onClick={() => void handleToggleTorch()}
              aria-label={torchOn ? 'Turn off flashlight' : 'Turn on flashlight'}
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition ${
                torchOn
                  ? 'border-[var(--accent)] bg-[var(--accent)] text-[#FCFBF7] dark:text-[#121519]'
                  : 'border-[var(--paper-border)] bg-[var(--paper-surface)] text-[var(--ink-primary)]'
              }`}
            >
              <Flashlight className="h-3 w-3" />
              <span>Flash</span>
            </button>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={(e) => void handleImageUpload(e)}
            className="hidden"
          />
          <button
            type="button"
            disabled={decodingImage}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1 rounded-md border border-[var(--paper-border)] bg-[var(--paper-surface)] px-2 py-1 text-[11px] font-medium text-[var(--ink-primary)] transition hover:border-[var(--accent)] disabled:opacity-60"
          >
            <ImagePlus className="h-3 w-3 text-[var(--accent)]" />
            <span>{decodingImage ? 'Reading...' : 'Photo'}</span>
          </button>

          {devices.length > 1 && (
            <select
              aria-label="Select camera"
              value={requestedDeviceId || activeDeviceId}
              onChange={(e) => {
                detectedRef.current = false;
                setRequestedDeviceId(e.target.value);
              }}
              className="max-w-[140px] rounded-md border border-[var(--paper-border)] bg-[var(--paper-surface)] px-2 py-1 text-[11px] text-[var(--ink-primary)] outline-none"
            >
              {devices.map((device, idx) => (
                <option key={device.deviceId || idx} value={device.deviceId}>
                  {device.label || `Camera ${idx + 1}`}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label="Close scanner"
            className="rounded-md p-1 text-[var(--ink-secondary)] hover:bg-[var(--paper-muted)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {cameraError ? (
        <div className="rounded-lg border border-[var(--danger)]/30 bg-[var(--danger-soft)] px-3 py-3 text-xs font-medium text-[var(--danger)]">
          {cameraError}
        </div>
      ) : (
        <div className="relative overflow-hidden rounded-lg border border-[var(--paper-border)] bg-black">
          <video
            ref={videoRef}
            muted
            playsInline
            className="h-60 w-full object-cover"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 flex items-center justify-center"
          >
            <div className="h-24 w-64 rounded-lg border-2 border-[var(--accent)]/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.32)]" />
          </div>
          <p className="bg-black/75 px-3 py-1.5 text-center text-[11px] text-white">
            {statusMessage}
          </p>
        </div>
      )}
    </div>
  );
}
