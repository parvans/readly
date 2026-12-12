'use client';

import { useEffect, useRef, useState } from 'react';
import {
  BrowserCodeReader,
  BrowserMultiFormatOneDReader,
  type IScannerControls,
} from '@zxing/browser';
import { BarcodeFormat, DecodeHintType } from '@zxing/library';
import { Camera, X } from 'lucide-react';

interface IsbnCameraScannerProps {
  onDetected: (isbn: string) => void;
  onClose: () => void;
}

function normalizeCandidate(raw: string): string {
  return raw.replace(/[-\s]/g, '').toUpperCase();
}

function looksLikeIsbnBarcode(code: string): boolean {
  return /^(978|979)\d{10}$/.test(code) || /^\d{9}[\dX]$/.test(code) || /^\d{13}$/.test(code);
}

export function IsbnCameraScanner({ onDetected, onClose }: IsbnCameraScannerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const controlsRef = useRef<IScannerControls | null>(null);
  const detectedRef = useRef(false);
  const onDetectedRef = useRef(onDetected);
  onDetectedRef.current = onDetected;

  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [requestedDeviceId, setRequestedDeviceId] = useState<string>('');
  const [activeDeviceId, setActiveDeviceId] = useState<string>('');
  const [statusMessage, setStatusMessage] = useState('Starting camera...');
  const [cameraError, setCameraError] = useState('');

  useEffect(() => {
    let cancelled = false;
    let activeStream: MediaStream | null = null;

    const hints = new Map();
    hints.set(DecodeHintType.POSSIBLE_FORMATS, [
      BarcodeFormat.EAN_13,
      BarcodeFormat.EAN_8,
      BarcodeFormat.UPC_A,
    ]);
    const reader = new BrowserMultiFormatOneDReader(hints);

    const stopMedia = () => {
      controlsRef.current?.stop();
      controlsRef.current = null;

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

    const startScanner = async () => {
      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia
      ) {
        setCameraError(
          'Camera access is unavailable in this browser or context. Enter the ISBN manually below.'
        );
        return;
      }

      try {
        const videoConstraints: MediaTrackConstraints = requestedDeviceId
          ? { deviceId: { exact: requestedDeviceId } }
          : { facingMode: 'environment' };

        const stream = await navigator.mediaDevices.getUserMedia({ video: videoConstraints });
        if (cancelled) {
          for (const track of stream.getTracks()) {
            track.stop();
          }
          return;
        }
        activeStream = stream;

        const trackDeviceId = stream.getVideoTracks()[0]?.getSettings().deviceId ?? '';
        if (trackDeviceId) {
          setActiveDeviceId(trackDeviceId);
        }

        // Enumerate devices after permission is granted so labels are populated
        const videoDevices = await BrowserCodeReader.listVideoInputDevices();
        if (cancelled) {
          stopMedia();
          return;
        }
        setDevices(videoDevices);

        if (!videoRef.current) {
          stopMedia();
          return;
        }

        setStatusMessage('Point your camera at the book’s ISBN barcode');
        setCameraError('');

        const controls = await reader.decodeFromStream(stream, videoRef.current, (result) => {
          if (cancelled || detectedRef.current || !result) return;
          const candidate = normalizeCandidate(result.getText());
          if (!looksLikeIsbnBarcode(candidate)) {
            setStatusMessage('Barcode detected, waiting for a valid 10- or 13-digit ISBN...');
            return;
          }
          detectedRef.current = true;
          stopMedia();
          onDetectedRef.current(candidate);
        });

        if (cancelled) {
          controls.stop();
          stopMedia();
          return;
        }
        controlsRef.current = controls;
      } catch (err) {
        if (cancelled) return;
        stopMedia();
        const message =
          err instanceof Error && /permission|denied|notallowed/i.test(err.message)
            ? 'Camera permission was denied. Allow camera access or type the ISBN manually.'
            : 'Could not start camera scanner. Ensure a camera is connected or enter the ISBN manually.';
        setCameraError(message);
      }
    };

    void startScanner();

    return () => {
      cancelled = true;
      stopMedia();
    };
  }, [requestedDeviceId]);

  return (
    <div className="rounded-xl border border-[var(--paper-border)] bg-[var(--paper-bg)] p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--ink-primary)]">
          <Camera className="h-3.5 w-3.5 text-[var(--accent)]" />
          <span>ISBN Barcode Scanner</span>
        </div>

        <div className="flex items-center gap-2">
          {devices.length > 1 && (
            <select
              aria-label="Select camera"
              value={requestedDeviceId || activeDeviceId}
              onChange={(e) => {
                detectedRef.current = false;
                setRequestedDeviceId(e.target.value);
              }}
              className="max-w-[160px] rounded-md border border-[var(--paper-border)] bg-[var(--paper-surface)] px-2 py-1 text-[11px] text-[var(--ink-primary)] outline-none"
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
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-3 text-xs text-red-700 dark:text-red-300">
          {cameraError}
        </div>
      ) : (
        <div className="relative overflow-hidden rounded-lg border border-[var(--paper-border)] bg-black">
          <video
            ref={videoRef}
            muted
            playsInline
            className="h-48 w-full object-cover"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 flex items-center justify-center"
          >
            <div className="h-20 w-56 rounded-lg border-2 border-[var(--accent)]/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.32)]" />
          </div>
          <p className="bg-black/70 px-3 py-1.5 text-center text-[11px] text-white">
            {statusMessage}
          </p>
        </div>
      )}
    </div>
  );
}
