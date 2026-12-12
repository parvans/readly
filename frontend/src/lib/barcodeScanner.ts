import {
  BarcodeFormat,
  BinaryBitmap,
  DecodeHintType,
  GlobalHistogramBinarizer,
  HybridBinarizer,
  MultiFormatOneDReader,
  RGBLuminanceSource,
} from '@zxing/library';

export interface DetectedBarcodeLike {
  rawValue?: string;
}

export interface NativeBarcodeDetectorLike {
  detect: (source: CanvasImageSource | HTMLVideoElement) => Promise<DetectedBarcodeLike[]>;
}

interface BarcodeDetectorStatic {
  new (options?: { formats?: string[] }): NativeBarcodeDetectorLike;
  getSupportedFormats?: () => Promise<string[]>;
}

const TARGET_BARCODE_FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128'];

/** Normalize raw scanned barcode text by trimming dashes and whitespace. */
export function normalizeBarcodeText(raw: string): string {
  return raw.replace(/[-\s]/g, '').toUpperCase();
}

/** Verify an EAN-13 / ISBN-13 check digit. */
export function isValidIsbn13Checksum(code: string): boolean {
  if (!/^\d{13}$/.test(code)) return false;
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    const digit = Number(code[i]);
    sum += i % 2 === 0 ? digit : digit * 3;
  }
  const check = (10 - (sum % 10)) % 10;
  return check === Number(code[12]);
}

/**
 * Extract a normalized 10- or 13-digit ISBN from a decoded barcode string.
 * Handles Bookland EAN-13 barcodes accompanied by a 5-digit price add-on (18 digits).
 */
export function extractIsbnCandidate(raw: string): string | null {
  const code = normalizeBarcodeText(raw);
  if (/^(978|979)\d{10}$/.test(code) || /^\d{9}[\dX]$/.test(code) || /^\d{13}$/.test(code)) {
    return code;
  }
  if (/^(978|979)\d{15}$/.test(code)) {
    const base13 = code.slice(0, 13);
    if (isValidIsbn13Checksum(base13)) {
      return base13;
    }
  }
  return null;
}

/** Create a native BarcodeDetector instance if the browser supports EAN-13 detection. */
export async function createNativeBarcodeDetector(): Promise<NativeBarcodeDetectorLike | null> {
  if (typeof globalThis === 'undefined') return null;
  const DetectorCtor = (globalThis as unknown as { BarcodeDetector?: BarcodeDetectorStatic })
    .BarcodeDetector;
  if (!DetectorCtor) return null;

  try {
    if (typeof DetectorCtor.getSupportedFormats === 'function') {
      const supported = await DetectorCtor.getSupportedFormats();
      const formats = TARGET_BARCODE_FORMATS.filter((fmt) => supported.includes(fmt));
      if (!formats.includes('ean_13')) {
        return null;
      }
      return new DetectorCtor({ formats });
    }
    return new DetectorCtor({ formats: ['ean_13', 'ean_8', 'upc_a'] });
  } catch {
    return null;
  }
}

/** Create a ZXing 1D reader configured for book ISBN barcodes with TRY_HARDER enabled. */
export function createIsbnOneDReader(): {
  reader: MultiFormatOneDReader;
  hints: Map<DecodeHintType, unknown>;
} {
  const hints = new Map<DecodeHintType, unknown>();
  hints.set(DecodeHintType.POSSIBLE_FORMATS, [
    BarcodeFormat.EAN_13,
    BarcodeFormat.EAN_8,
    BarcodeFormat.UPC_A,
    BarcodeFormat.CODE_128,
  ]);
  hints.set(DecodeHintType.TRY_HARDER, true);

  return {
    reader: new MultiFormatOneDReader(hints),
    hints,
  };
}

/** Convert an RGBA pixel buffer to a compact grayscale luminance buffer. */
export function rgbaToGrayscale(
  data: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number
): Uint8ClampedArray {
  const gray = new Uint8ClampedArray(width * height);
  for (let i = 0, j = 0; j < gray.length; i += 4, j++) {
    const alpha = data[i + 3];
    if (alpha === 0) {
      gray[j] = 0xff;
    } else {
      gray[j] = (306 * data[i] + 601 * data[i + 1] + 117 * data[i + 2] + 0x200) >> 10;
    }
  }
  return gray;
}

/** Rotate a grayscale buffer 90 degrees clockwise (resulting dimensions: height x width). */
export function rotateGrayscale90(
  gray: Uint8ClampedArray,
  width: number,
  height: number
): Uint8ClampedArray {
  const rotated = new Uint8ClampedArray(width * height);
  for (let y = 0; y < height; y++) {
    const rowOffset = y * width;
    const dstX = height - 1 - y;
    for (let x = 0; x < width; x++) {
      rotated[x * height + dstX] = gray[rowOffset + x];
    }
  }
  return rotated;
}

/** Flip a grayscale buffer horizontally to handle mirrored camera streams. */
export function flipGrayscaleHorizontal(
  gray: Uint8ClampedArray,
  width: number,
  height: number
): Uint8ClampedArray {
  const flipped = new Uint8ClampedArray(width * height);
  for (let y = 0; y < height; y++) {
    const rowOffset = y * width;
    for (let x = 0; x < width; x++) {
      flipped[rowOffset + (width - 1 - x)] = gray[rowOffset + x];
    }
  }
  return flipped;
}

function decodeGrayscaleSingleOrientation(
  gray: Uint8ClampedArray,
  width: number,
  height: number,
  reader: MultiFormatOneDReader,
  hints: Map<DecodeHintType, unknown>,
  tryGlobalHistogram: boolean
): string | null {
  const source = new RGBLuminanceSource(gray, width, height);

  try {
    const hybridResult = reader.decode(new BinaryBitmap(new HybridBinarizer(source)), hints);
    return hybridResult.getText();
  } catch {
    // Fall through to GlobalHistogramBinarizer for glossy/uneven lighting
  }

  if (tryGlobalHistogram) {
    try {
      const globalResult = reader.decode(
        new BinaryBitmap(new GlobalHistogramBinarizer(source)),
        hints
      );
      return globalResult.getText();
    } catch {
      // No barcode found in this pass
    }
  }

  return null;
}

export interface DecodePassOptions {
  tryGlobalHistogram?: boolean;
  tryRotate90?: boolean;
  tryMirrored?: boolean;
}

/**
 * Attempt to decode a 1D barcode from a grayscale frame using multiple binarizers
 * and optional 90-degree / mirrored passes.
 */
export function decodeBarcodeTextFromGrayscale(
  gray: Uint8ClampedArray,
  width: number,
  height: number,
  reader: MultiFormatOneDReader,
  hints: Map<DecodeHintType, unknown>,
  options: DecodePassOptions = {}
): string | null {
  const { tryGlobalHistogram = true, tryRotate90 = true, tryMirrored = false } = options;

  const upright = decodeGrayscaleSingleOrientation(
    gray,
    width,
    height,
    reader,
    hints,
    tryGlobalHistogram
  );
  if (upright) return upright;

  if (tryRotate90) {
    const rotated = rotateGrayscale90(gray, width, height);
    const rotatedHit = decodeGrayscaleSingleOrientation(
      rotated,
      height,
      width,
      reader,
      hints,
      false
    );
    if (rotatedHit) return rotatedHit;
  }

  if (tryMirrored) {
    const mirrored = flipGrayscaleHorizontal(gray, width, height);
    const mirroredHit = decodeGrayscaleSingleOrientation(
      mirrored,
      width,
      height,
      reader,
      hints,
      false
    );
    if (mirroredHit) return mirroredHit;
  }

  return null;
}

/** Decode a 1D barcode from a 2D canvas element using ZXing MultiFormatOneDReader. */
export function decodeBarcodeTextFromCanvas(
  canvas: HTMLCanvasElement,
  reader: MultiFormatOneDReader,
  hints: Map<DecodeHintType, unknown>,
  options: DecodePassOptions = {}
): string | null {
  if (canvas.width === 0 || canvas.height === 0) return null;
  const ctx = canvas.getContext('2d', { willReadFrequently: true }) ?? canvas.getContext('2d');
  if (!ctx) return null;
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const gray = rgbaToGrayscale(imageData.data, canvas.width, canvas.height);
  return decodeBarcodeTextFromGrayscale(gray, canvas.width, canvas.height, reader, hints, options);
}

/** Decode a barcode directly from a user-selected image file (fallback for fixed-focus webcams). */
export async function decodeBarcodeFromImageFile(file: File): Promise<string | null> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not load selected image'));
      el.src = url;
    });

    const maxDim = 1600;
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const width = Math.max(1, Math.round((img.naturalWidth || img.width) * scale));
    const height = Math.max(1, Math.round((img.naturalHeight || img.height) * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true }) ?? canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, width, height);

    const nativeDetector = await createNativeBarcodeDetector();
    if (nativeDetector) {
      try {
        const detections = await nativeDetector.detect(canvas);
        for (const item of detections) {
          if (item.rawValue) return item.rawValue;
        }
      } catch {
        // Fallback to ZXing below
      }
    }

    const { reader, hints } = createIsbnOneDReader();
    return decodeBarcodeTextFromCanvas(canvas, reader, hints, {
      tryGlobalHistogram: true,
      tryRotate90: true,
      tryMirrored: true,
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}
