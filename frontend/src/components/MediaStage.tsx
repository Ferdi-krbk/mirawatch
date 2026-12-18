import { useEffect, useRef, useState } from "react";
import { Film, Monitor, Upload, Volume2, VolumeX } from "lucide-react";
import { STRINGS, type Lang } from "../i18n";
import {
  STREAM_QUALITY_PRESETS,
  type FloatingReaction,
  type MediaState,
  type StreamQualityId,
  type SyncMetrics,
} from "../types";

declare global {
  interface Window {
    YT?: {
      Player: new (
        el: HTMLElement | string,
        opts: {
          videoId?: string;
          playerVars?: Record<string, unknown>;
          events?: {
            onReady?: (e: { target: YTPlayer }) => void;
            onStateChange?: (e: { data: number; target: YTPlayer }) => void;
          };
        }
      ) => YTPlayer;
      PlayerState: { PLAYING: number; PAUSED: number; BUFFERING: number };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

interface YTPlayer {
  loadVideoById(videoId: string, startSeconds?: number): void;
  playVideo(): void;
  pauseVideo(): void;
  seekTo(seconds: number, allowSeekAhead?: boolean): void;
  getCurrentTime(): number;
  getPlayerState(): number;
  setPlaybackRate(rate: number): void;
  destroy(): void;
}

interface MediaStageProps {
  media: MediaState;
  canControl: boolean;
  serverNowMs: () => number;
  onSync: (playing: boolean, positionSec: number, rate?: number) => void;
  onMetricsUpdate: (patch: Partial<SyncMetrics>) => void;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  isStreamer: boolean;
  qualityId: StreamQualityId;
  onQualityChange: (q: StreamQualityId) => void;
  onLocalFilePick: (file: File, streamP2P: boolean, videoEl?: HTMLVideoElement | null) => void;
  onStartScreenShare: (qualityId: StreamQualityId) => void;
  onStopStream: () => void;
  reactions: FloatingReaction[];
  lang: Lang;
}

let ytApiPromise: Promise<void> | null = null;
function loadYouTubeApi(): Promise<void> {
  if (window.YT?.Player) return Promise.resolve();
  if (!ytApiPromise) {
    ytApiPromise = new Promise<void>((resolve) => {
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        prev?.();
        resolve();
      };
      const tag = document.createElement("script");
      tag.src = "https://www.youtube.com/iframe_api";
      document.head.appendChild(tag);
    });
  }
  return ytApiPromise;
}

export function MediaStage({
  media,
  canControl,
  serverNowMs,
  onSync,
  onMetricsUpdate,
  localStream,
  remoteStream,
  isStreamer,
  qualityId,
  onQualityChange,
  onLocalFilePick,
  onStartScreenShare,
  onStopStream,
  reactions,
  lang,
}: MediaStageProps) {
  const t = STRINGS[lang];
  const ytContainerRef = useRef<HTMLDivElement | null>(null);
  const ytPlayerRef = useRef<YTPlayer | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const rtcVideoRef = useRef<HTMLVideoElement | null>(null);
  const suppressUntilRef = useRef<number>(0);

  const [localObjectUrl, setLocalObjectUrl] = useState<string>("");
  const [localFileName, setLocalFileName] = useState<string>("");
  const [rtcMuted, setRtcMuted] = useState<boolean>(false);

  const targetPosition = () => {
    if (!media.playing) return Math.max(0, media.position_sec);
    const elapsed = Math.max(0, (serverNowMs() - media.updated_at_ms) / 1000);
    return Math.max(0, media.position_sec + elapsed * (media.playback_rate || 1));
  };

  useEffect(() => {
    const el = rtcVideoRef.current;
    if (!el) return;
    const stream = isStreamer ? localStream : remoteStream;
    el.srcObject = stream || null;
    el.muted = isStreamer || rtcMuted;
    if (stream) {
      el.play().catch(() => {
        // Browser autoplay policy blocked unmuted playback — fall back to muted + visible "Sesi Aç" button
        if (!isStreamer) {
          el.muted = true;
          setRtcMuted(true);
          el.play().catch(() => {});
        }
      });
    }
  }, [localStream, remoteStream, isStreamer, media.kind]);

  useEffect(() => {
    const el = rtcVideoRef.current;
    if (!el) return;
    el.muted = isStreamer || rtcMuted;
    if (!isStreamer && !rtcMuted && el.srcObject) {
      el.play().catch(() => {});
    }
  }, [isStreamer, rtcMuted]);

  useEffect(() => {
    if (media.kind !== "youtube" || !media.source) {
      if (ytPlayerRef.current) {
        ytPlayerRef.current.destroy();
        ytPlayerRef.current = null;
      }
      return;
    }

    let cancelled = false;
    loadYouTubeApi().then(() => {
      if (cancelled || !ytContainerRef.current || !window.YT?.Player) return;
      if (ytPlayerRef.current) {
        suppressUntilRef.current = Date.now() + 900;
        ytPlayerRef.current.loadVideoById(media.source, targetPosition());
        return;
      }
      ytPlayerRef.current = new window.YT.Player(ytContainerRef.current, {
        videoId: media.source,
        playerVars: {
          autoplay: media.playing ? 1 : 0,
          rel: 0,
          modestbranding: 1,
          playsinline: 1,
        },
        events: {
          onReady: (e) => {
            suppressUntilRef.current = Date.now() + 900;
            const pos = targetPosition();
            if (pos > 0.5) e.target.seekTo(pos, true);
            if (media.playing) e.target.playVideo();
            else e.target.pauseVideo();
          },
          onStateChange: (e) => {
            if (!canControl || Date.now() < suppressUntilRef.current) return;
            const state = e.data;
            const cur = e.target.getCurrentTime();
            if (state === window.YT?.PlayerState.PLAYING) {
              onSync(true, cur, 1.0);
            } else if (state === window.YT?.PlayerState.PAUSED) {
              onSync(false, cur, 1.0);
            }
          },
        },
      });
    });

    return () => {
      cancelled = true;
    };
  }, [media.kind, media.source]);

  useEffect(() => {
    const syncOnce = () => {
      if (media.kind === "webrtc_stream" || !media.source) return;
      const expected = targetPosition();

      if (media.kind === "youtube" && ytPlayerRef.current) {
        const p = ytPlayerRef.current;
        const cur = p.getCurrentTime?.() ?? 0;
        const driftSec = expected - cur;
        const driftMs = Math.round(driftSec * 1000);
        const state = p.getPlayerState?.();

        if (media.playing && state !== window.YT?.PlayerState.PLAYING) {
          suppressUntilRef.current = Date.now() + 700;
          p.playVideo();
        } else if (!media.playing && state === window.YT?.PlayerState.PLAYING) {
          suppressUntilRef.current = Date.now() + 700;
          p.pauseVideo();
        }

        if (Math.abs(driftSec) > 0.65) {
          suppressUntilRef.current = Date.now() + 700;
          p.seekTo(expected, true);
          p.setPlaybackRate(1.0);
          onMetricsUpdate({ driftMs, status: "seeking" });
        } else if (Math.abs(driftSec) > 0.14 && media.playing) {
          p.setPlaybackRate(driftSec > 0 ? 1.05 : 0.95);
          onMetricsUpdate({ driftMs, status: "soft_adjust" });
        } else {
          p.setPlaybackRate(1.0);
          onMetricsUpdate({ driftMs, status: "synced" });
        }
      }

      if ((media.kind === "direct_url" || media.kind === "local_file") && videoRef.current) {
        const v = videoRef.current;
        if (v.readyState < 1) return;
        const driftSec = expected - v.currentTime;
        const driftMs = Math.round(driftSec * 1000);

        if (media.playing && v.paused) {
          suppressUntilRef.current = Date.now() + 500;
          v.play().catch(() => {});
        } else if (!media.playing && !v.paused) {
          suppressUntilRef.current = Date.now() + 500;
          v.pause();
        }

        if (Math.abs(driftSec) > 0.5) {
          suppressUntilRef.current = Date.now() + 500;
          v.currentTime = expected;
          v.playbackRate = 1.0;
          onMetricsUpdate({ driftMs, status: "seeking" });
        } else if (Math.abs(driftSec) > 0.1 && media.playing) {
          v.playbackRate = driftSec > 0 ? 1.05 : 0.95;
          onMetricsUpdate({ driftMs, status: "soft_adjust" });
        } else {
          v.playbackRate = 1.0;
          onMetricsUpdate({ driftMs, status: "synced" });
        }
      }
    };

    syncOnce();
    const id = window.setInterval(syncOnce, 1200);
    return () => window.clearInterval(id);
  }, [media.playing, media.position_sec, media.updated_at_ms, media.playback_rate, media.kind, media.source]);

  const handleFileInput = (file: File | undefined, streamP2P: boolean) => {
    if (!file) return;
    if (localObjectUrl) URL.revokeObjectURL(localObjectUrl);
    const url = URL.createObjectURL(file);
    setLocalObjectUrl(url);
    setLocalFileName(file.name);
    onLocalFilePick(file, streamP2P, videoRef.current);
  };

  const hasContent =
    (media.kind === "youtube" && Boolean(media.source)) ||
    (media.kind === "direct_url" && Boolean(media.source)) ||
    (media.kind === "local_file" && Boolean(localObjectUrl)) ||
    media.kind === "webrtc_stream";

  return (
    <div className="relative flex-1 min-h-0 w-full rounded-xl overflow-hidden bg-[#0c0b0a] border border-[#efe9de]/[0.08]">
      {/* Floating Reactions */}
      <div className="pointer-events-none absolute inset-0 z-30 overflow-hidden">
        {reactions.map((r) => (
          <div
            key={r.id}
            style={{ left: `${r.leftPct}%` }}
            className="animate-float-up absolute bottom-6 flex flex-col items-center gap-1"
          >
            <span className="text-2xl">{r.emoji}</span>
            <span className="text-[11px] text-[#efe9de] bg-[#12110f]/85 border border-[#efe9de]/10 px-2 py-0.5 rounded-md">
              {r.name}
            </span>
          </div>
        ))}
      </div>

      {/* YouTube */}
      {media.kind === "youtube" && media.source && (
        <div ref={ytContainerRef} className="w-full h-full" />
      )}

      {/* Direct URL / Local File */}
      {(media.kind === "direct_url" || media.kind === "local_file") &&
        (media.kind === "direct_url" ? media.source : localObjectUrl) && (
          <video
            ref={videoRef}
            src={media.kind === "direct_url" ? media.source : localObjectUrl}
            controls
            controlsList="nofullscreen"
            playsInline
            className="w-full h-full object-contain bg-black"
            onPlay={(e) => {
              if (!canControl || Date.now() < suppressUntilRef.current) return;
              onSync(true, e.currentTarget.currentTime, e.currentTarget.playbackRate);
            }}
            onPause={(e) => {
              if (!canControl || Date.now() < suppressUntilRef.current) return;
              onSync(false, e.currentTarget.currentTime, e.currentTarget.playbackRate);
            }}
            onSeeked={(e) => {
              if (!canControl || Date.now() < suppressUntilRef.current) return;
              onSync(!e.currentTarget.paused, e.currentTarget.currentTime, e.currentTarget.playbackRate);
            }}
          />
        )}

      {/* WebRTC P2P Stream — 100% clean edge-to-edge video, zero distracting overlays */}
      {media.kind === "webrtc_stream" && (
        <div className="relative w-full h-full bg-black flex items-center justify-center">
          <video
            ref={rtcVideoRef}
            autoPlay
            playsInline
            muted={isStreamer || rtcMuted}
            className="w-full h-full object-contain"
          />
          {!isStreamer && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                const nextMuted = !rtcMuted;
                setRtcMuted(nextMuted);
                const el = rtcVideoRef.current;
                if (el) {
                  el.muted = nextMuted;
                  el.play().catch(() => {});
                }
              }}
              className={`mw-press absolute bottom-3 left-3 z-20 h-8 px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-opacity cursor-pointer ${
                rtcMuted
                  ? "bg-[#ef6f5e] hover:bg-[#f38273] border-[#ef6f5e] text-[#12110f] opacity-100"
                  : "bg-[#12110f]/85 hover:bg-[#1c1a18] border-[#efe9de]/14 text-[#efe9de] opacity-90 sm:opacity-75 sm:group-hover:opacity-100"
              }`}
            >
              {rtcMuted ? (
                <VolumeX className="w-3.5 h-3.5" strokeWidth={1.5} />
              ) : (
                <Volume2 className="w-3.5 h-3.5" strokeWidth={1.5} />
              )}
              <span>{rtcMuted ? t.unmuteBtn : t.muteBtn}</span>
            </button>
          )}
        </div>
      )}

      {/* Peer Local File Prompt */}
      {media.kind === "local_file" && !localObjectUrl && (
        <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-[#12110f] animate-page-in">
          <div className="w-11 h-11 rounded-xl mw-surface flex items-center justify-center mb-4">
            <Film className="w-5 h-5 text-[#aaa398]" strokeWidth={1.5} />
          </div>
          <div className="text-[15px] font-medium text-[#efe9de]">{media.title}</div>
          <p className="text-[13px] text-[#aaa398] mt-1.5 max-w-sm leading-relaxed">
            {t.localFilePromptDesc}
          </p>
          <label className="mw-btn-primary mw-press mt-5 inline-flex items-center gap-2 h-9 px-4 rounded-lg text-[13px] font-medium cursor-pointer">
            <Upload className="w-4 h-4" strokeWidth={1.5} />
            <span>{t.pickFileBtn}</span>
            <input
              type="file"
              accept="video/*"
              className="hidden"
              onChange={(e) => handleFileInput(e.target.files?.[0], false)}
            />
          </label>
        </div>
      )}

      {/* Quiet Empty Screening Stage */}
      {!hasContent && media.kind !== "local_file" && (
        <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-[#12110f] animate-page-in">
          <div className="max-w-md w-full flex flex-col items-center animate-rise-1">
            <div className="w-12 h-12 rounded-xl mw-surface flex items-center justify-center mb-4">
              <Monitor className="w-5 h-5 text-[#aaa398]" strokeWidth={1.5} />
            </div>
            <div className="text-lg font-medium text-[#efe9de] tracking-[-0.01em]">
              {t.stageReadyTitle}
            </div>
            <p className="text-[13px] text-[#8a847a] mt-1.5 max-w-[38ch] leading-relaxed">
              {t.stageReadyDesc}
            </p>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
              <select
                value={qualityId}
                onChange={(e) => onQualityChange(e.target.value as StreamQualityId)}
                className="mw-input h-9 px-3 rounded-lg text-xs font-medium cursor-pointer"
              >
                {STREAM_QUALITY_PRESETS.map((q) => (
                  <option key={q.id} value={q.id} className="bg-[#1c1a18]">
                    {t.qualityLabels[q.id]}
                  </option>
                ))}
              </select>
              <button
                onClick={() => onStartScreenShare(qualityId)}
                disabled={!canControl}
                className="mw-btn-primary mw-press inline-flex items-center gap-2 h-9 px-4 rounded-lg disabled:opacity-40 text-[13px] font-medium cursor-pointer"
              >
                <Monitor className="w-4 h-4" strokeWidth={1.5} />
                <span>{t.shareScreenBtn}</span>
              </button>
              <label className="mw-btn-secondary mw-press inline-flex items-center gap-2 h-9 px-4 rounded-lg text-[13px] font-medium cursor-pointer">
                <Film className="w-4 h-4 text-[#aaa398]" strokeWidth={1.5} />
                <span>{t.localVideoBtn}</span>
                <input
                  type="file"
                  accept="video/*"
                  className="hidden"
                  onChange={(e) => handleFileInput(e.target.files?.[0], false)}
                />
              </label>
            </div>
          </div>
        </div>
      )}

      {/* Local file P2P broadcast button */}
      {media.kind === "local_file" && localObjectUrl && localFileName && canControl && (
        <div className="absolute top-3 right-3 z-20 flex items-center gap-2">
          <span className="bg-[#12110f]/90 border border-[#efe9de]/10 px-2.5 h-7 inline-flex items-center rounded-md text-xs font-mono text-[#aaa398]">
            {localFileName}
          </span>
          <button
            onClick={() => {
              if (videoRef.current) {
                onLocalFilePick(new File([], localFileName), true, videoRef.current);
              }
            }}
            className="mw-btn-accent mw-press h-7 px-3 rounded-md text-xs font-medium cursor-pointer"
          >
            {t.broadcastP2PBtn}
          </button>
        </div>
      )}
    </div>
  );
}
