// @vitest-environment node
import { describe, it, expect } from 'vitest';
import sharp from 'sharp';
import { sniffImageType } from '@/lib/image-sniff';
import {
  MAX_FILE_SIZE,
  UPLOAD_BURST_MAX,
  UPLOAD_BURST_WINDOW_MS,
  UPLOAD_COPY,
  UPLOAD_DAILY_MAX,
} from '@/lib/upload-constants';

const ascii = (s: string) => Array.from(s).map((c) => c.charCodeAt(0));
const enc = (s: string) => new TextEncoder().encode(s);

describe('sniffImageType', () => {
  it.each([
    ['jpeg 3 bytes', [0xff, 0xd8, 0xff], 'jpeg'],
    ['jpeg 2 bytes (short)', [0xff, 0xd8], null],
    ['empty', [], null],
    ['png', [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 'png'],
    ['png truncated', [0x89, 0x50, 0x4e, 0x47], null],
    ['gif87a', ascii('GIF87a'), 'gif'],
    ['gif89a', ascii('GIF89a'), 'gif'],
    ['webp', [...ascii('RIFF'), 1, 2, 3, 4, ...ascii('WEBP')], 'webp'],
    ['wave', [...ascii('RIFF'), 1, 2, 3, 4, ...ascii('WAVE')], null],
    ['heic', [0, 0, 0, 0x18, ...ascii('ftyp'), ...ascii('heic')], null],
    ['mif1', [0, 0, 0, 0x18, ...ascii('ftyp'), ...ascii('mif1')], null],
    ['heix', [0, 0, 0, 0x18, ...ascii('ftyp'), ...ascii('heix')], null],
    ['avif', [0, 0, 0, 0x18, ...ascii('ftyp'), ...ascii('avif')], null],
  ] as const)('%s', (_n, bytes, expected) => {
    expect(sniffImageType(new Uint8Array(bytes))).toBe(expected);
  });

  it.each([
    ['svg', '<svg xmlns="http://www.w3.org/2000/svg"></svg>'],
    ['xml', '<?xml version="1.0"?>'],
    ['pdf', '%PDF-1.7'],
    ['js', 'console.log(1)'],
  ])('rejects %s', (_n, text) => {
    expect(sniffImageType(enc(text))).toBeNull();
  });

  it.each(['jpeg', 'png', 'webp', 'gif'] as const)(
    'real sharp %s round trip',
    async (fmt) => {
      const base = sharp({
        create: {
          width: 8,
          height: 8,
          channels: 3,
          background: { r: 200, g: 100, b: 50 },
        },
      });
      const buf = await base[fmt]().toBuffer();
      expect(sniffImageType(new Uint8Array(buf))).toBe(fmt);
    },
  );
});

describe('upload constants', () => {
  it('MAX_FILE_SIZE is 4 MiB', () => {
    expect(MAX_FILE_SIZE).toBe(4194304);
  });
  it('UPLOAD_COPY matches UI-SPEC', () => {
    expect(UPLOAD_COPY).toEqual({
      tooLarge: 'Too large to upload. Try a smaller photo.',
      unreadable:
        "Couldn't read this file. It may be damaged or not a supported photo.",
      heic: "Couldn't read this iPhone photo. Try exporting it as JPEG.",
      dailyLimit: 'Daily upload limit reached (300). Try again tomorrow.',
      burstLimit:
        'Too many uploads at once (30 per minute max). Wait a minute, then retry.',
      burstPause: 'Pausing a minute (30 uploads per minute max)...',
      invalidFields: "Couldn't upload this photo. Check its details, then try again.",
      network: 'Network error. Check your connection and retry.',
      server: 'Server error. Try again in a moment.',
    });
  });
  it('derives the limit numbers in the copy from the enforced constants', () => {
    expect(UPLOAD_COPY.dailyLimit).toContain(`(${UPLOAD_DAILY_MAX})`);
    expect(UPLOAD_COPY.burstLimit).toContain(`(${UPLOAD_BURST_MAX} per minute max)`);
    expect(UPLOAD_COPY.burstPause).toContain(`(${UPLOAD_BURST_MAX} uploads per minute max)`);
    // "per minute" in the copy is only true while the window is one minute.
    expect(UPLOAD_BURST_WINDOW_MS).toBe(60_000);
  });
});
