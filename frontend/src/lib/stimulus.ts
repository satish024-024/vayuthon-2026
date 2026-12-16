import type { StimulusKind } from "./types";

export const VIDEO_EXTENSIONS = [
  ".mp4",
  ".mov",
  ".mkv",
  ".webm",
  ".avi",
  ".m4v",
] as const;

export const AUDIO_EXTENSIONS = [
  ".mp3",
  ".wav",
  ".m4a",
  ".aac",
  ".ogg",
  ".flac",
] as const;

export const IMAGE_EXTENSIONS = [
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
] as const;

export const ALL_STIMULUS_EXTENSIONS = [
  ...VIDEO_EXTENSIONS,
  ...AUDIO_EXTENSIONS,
  ...IMAGE_EXTENSIONS,
] as const;

export const MAX_STIMULUS_BYTES = 200 * 1024 * 1024; // 200 MB

export const STIMULUS_LANES: Array<{
  kind: StimulusKind;
  title: string;
  extensions: readonly string[];
  processingNote: string;
}> = [
  {
    kind: "video",
    title: "Video",
    extensions: VIDEO_EXTENSIONS,
    processingNote: "Full pipeline: shots, timeline, neural import",
  },
  {
    kind: "audio",
    title: "Audio",
    extensions: AUDIO_EXTENSIONS,
    processingNote: "Waveform preview · neural unavailable for audio-only",
  },
  {
    kind: "image",
    title: "Image",
    extensions: IMAGE_EXTENSIONS,
    processingNote: "Converted via ffmpeg to a 2s silent still stimulus",
  },
];

export function classifyStimulusFilename(filename: string): StimulusKind | null {
  const lower = filename.trim().toLowerCase();
  if (VIDEO_EXTENSIONS.some((ext) => lower.endsWith(ext))) return "video";
  if (AUDIO_EXTENSIONS.some((ext) => lower.endsWith(ext))) return "audio";
  if (IMAGE_EXTENSIONS.some((ext) => lower.endsWith(ext))) return "image";
  return null;
}

export function validateStimulusFile(file: {
  name: string;
  size: number;
}): { kind: StimulusKind | null; error: string | null } {
  const kind = classifyStimulusFilename(file.name);
  if (!kind) {
    return {
      kind: null,
      error: `Unsupported extension for "${file.name}". Allowed: ${ALL_STIMULUS_EXTENSIONS.join(", ")}.`,
    };
  }
  if (file.size <= 0) {
    return { kind, error: `File "${file.name}" is empty (0 bytes).` };
  }
  if (file.size > MAX_STIMULUS_BYTES) {
    const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
    return {
      kind,
      error: `File "${file.name}" is ${sizeMb} MB, exceeding the 200 MB limit.`,
    };
  }
  return { kind, error: null };
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "0 B";
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatEtaSeconds(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds) || seconds < 0) {
    return "--";
  }
  if (seconds < 1) return "<1s left";
  const rounded = Math.ceil(seconds);
  if (rounded < 60) return `${rounded}s left`;
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  return `${mins}m ${secs}s left`;
}

export function extractVideoFirstFrame(file: File): Promise<string | null> {
  return new Promise((resolve) => {
    if (typeof document === "undefined" || typeof URL === "undefined") {
      resolve(null);
      return;
    }
    const objectUrl = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.preload = "metadata";
    video.src = objectUrl;

    let settled = false;
    const finish = (result: string | null) => {
      if (settled) return;
      settled = true;
      URL.revokeObjectURL(objectUrl);
      video.removeAttribute("src");
      video.load();
      resolve(result);
    };

    const timer = window.setTimeout(() => finish(null), 4000);

    video.addEventListener("loadeddata", () => {
      try {
        video.currentTime = Math.min(0.15, Math.max(0, (video.duration || 1) * 0.05));
      } catch {
        window.clearTimeout(timer);
        finish(null);
      }
    });

    video.addEventListener("seeked", () => {
      window.clearTimeout(timer);
      try {
        const w = Math.max(64, Math.min(160, video.videoWidth || 128));
        const h = Math.max(36, Math.round((w * (video.videoHeight || 72)) / (video.videoWidth || 128)));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          finish(null);
          return;
        }
        ctx.drawImage(video, 0, 0, w, h);
        finish(canvas.toDataURL("image/jpeg", 0.75));
      } catch {
        finish(null);
      }
    });

    video.addEventListener("error", () => {
      window.clearTimeout(timer);
      finish(null);
    });
  });
}

export async function decodeAudioWaveformBars(
  file: File,
  barCount = 24
): Promise<{ bars: number[]; durationS: number | null }> {
  const fallbackBars = Array.from({ length: barCount }, (_, idx) => {
    const phase = (idx / Math.max(1, barCount - 1)) * Math.PI * 3.1;
    return Number((0.24 + 0.62 * Math.abs(Math.sin(phase))).toFixed(2));
  });

  if (typeof window === "undefined") {
    return { bars: fallbackBars, durationS: null };
  }

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) {
    return { bars: fallbackBars, durationS: null };
  }

  let ctx: AudioContext | null = null;
  try {
    const buffer = await file.arrayBuffer();
    ctx = new AudioCtx();
    const audioBuffer = await ctx.decodeAudioData(buffer.slice(0));
    const channel = audioBuffer.getChannelData(0);
    const step = Math.max(1, Math.floor(channel.length / barCount));
    const bars: number[] = [];
    let peak = 0.001;
    for (let i = 0; i < barCount; i++) {
      const start = i * step;
      const end = Math.min(channel.length, start + step);
      let sumSq = 0;
      for (let j = start; j < end; j++) {
        const sample = channel[j];
        sumSq += sample * sample;
      }
      const rms = Math.sqrt(sumSq / Math.max(1, end - start));
      if (rms > peak) peak = rms;
      bars.push(rms);
    }
    const normalized = bars.map((v) =>
      Number(Math.max(0.14, Math.min(1, v / peak)).toFixed(2))
    );
    return { bars: normalized, durationS: audioBuffer.duration };
  } catch {
    return { bars: fallbackBars, durationS: null };
  } finally {
    if (ctx) {
      await ctx.close().catch(() => undefined);
    }
  }
}
