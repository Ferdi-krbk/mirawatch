import { useEffect, useRef, useState } from "react";
import {
  Check,
  Copy,
  Film,
  Globe,
  Loader2,
  Lock,
  LogOut,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Monitor,
  PanelRightClose,
  PanelRightOpen,
  Play,
  Plus,
  Search,
  Send,
  Trash2,
  Unlock,
  UserX,
  Video,
  VideoOff,
} from "lucide-react";
import { Logo } from "../components/Logo";
import { MediaStage } from "../components/MediaStage";
import { useRoom } from "../hooks/useRoom";
import { STRINGS, type Lang } from "../i18n";
import {
  avatarBgClass,
  STREAM_QUALITY_PRESETS,
  type ChatMessage,
  type StreamQualityId,
} from "../types";
import { parseMediaInput } from "../utils/media";

interface RoomPageProps {
  roomCode: string;
  initialName: string;
  initialAvatar: string;
  initialPassword?: string;
  lang: Lang;
  onToggleLang: () => void;
  onLeave: () => void;
}

const QUICK_EMOJIS = ["❤️", "😂", "🔥", "😮", "👏"];

function CamBubble({ stream, label, muted }: { stream: MediaStream; label: string; muted?: boolean }) {
  const ref = useRef<HTMLVideoElement | null>(null);
  useEffect(() => {
    if (ref.current) {
      ref.current.srcObject = stream;
      ref.current.play().catch(() => {});
    }
  }, [stream]);

  const hasVideo = stream.getVideoTracks().length > 0;
  if (!hasVideo) {
    return <audio ref={ref as unknown as React.RefObject<HTMLAudioElement>} autoPlay muted={muted} />;
  }

  return (
    <div className="relative w-32 h-20 rounded-xl overflow-hidden bg-[#0c0b0a] border border-[#efe9de]/14 animate-msg-in">
      <video ref={ref} autoPlay playsInline muted={muted} className="w-full h-full object-cover" />
      <span className="absolute bottom-1.5 left-1.5 text-[11px] font-medium text-[#efe9de] bg-[#12110f]/80 px-1.5 py-0.5 rounded">
        {label}
      </span>
    </div>
  );
}

export function RoomPage({
  roomCode,
  initialName,
  initialAvatar,
  initialPassword = "",
  lang,
  onToggleLang,
  onLeave,
}: RoomPageProps) {
  const t = STRINGS[lang];
  const {
    connected,
    peerId,
    snapshot,
    reactions,
    errorMsg,
    roomNotFound,
    passwordRequired,
    passwordError,
    submitPassword,
    kickedReason,
    metrics,
    setMetrics,
    serverNowMs,
    localStream,
    remoteStream,
    activeStreamerId,
    streamStats,
    micOn,
    camOn,
    localCallStream,
    remoteCallPeers,
    toggleMic,
    toggleCam,
    setMedia,
    sendSync,
    sendChat,
    sendReaction,
    addToPlaylist,
    removeFromPlaylist,
    playFromPlaylist,
    setControlMode,
    kickPeer,
    startScreenShare,
    startLocalStreamFromVideo,
    stopP2PStream,
  } = useRoom(roomCode, initialName, initialAvatar, initialPassword);

  const [pwInput, setPwInput] = useState("");
  const [urlInput, setUrlInput] = useState("");
  const [chatInput, setChatInput] = useState("");
  const [fsChatInput, setFsChatInput] = useState("");
  const [tab, setTab] = useState<"chat" | "playlist" | "peers">("chat");
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [qualityId, setQualityId] = useState<StreamQualityId>("source");
  const [copied, setCopied] = useState(false);
  const [toastBubbles, setToastBubbles] = useState<ChatMessage[]>([]);
  const [isTouchDevice] = useState(
    () =>
      typeof window !== "undefined" &&
      (window.matchMedia?.("(hover: none)").matches ||
        window.matchMedia?.("(pointer: coarse)").matches ||
        navigator.maxTouchPoints > 0)
  );

  const stageWrapRef = useRef<HTMLDivElement | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const seenMsgIdsRef = useRef<Set<string>>(new Set());
  const chatHydratedRef = useRef<boolean>(false);

  const smoothLeave = () => {
    setLeaving(true);
    window.setTimeout(() => onLeave(), 180);
  };

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [snapshot?.chat.length]);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  useEffect(() => {
    if (!snapshot) return;
    const msgs = snapshot.chat;

    if (!chatHydratedRef.current) {
      chatHydratedRef.current = true;
      msgs.forEach((m) => seenMsgIdsRef.current.add(m.id));
      return;
    }

    const fresh = msgs.filter((m) => !seenMsgIdsRef.current.has(m.id));
    if (fresh.length === 0) return;
    fresh.forEach((m) => seenMsgIdsRef.current.add(m.id));

    if (isFullscreen || !sidebarOpen) {
      for (const m of fresh) {
        setToastBubbles((prev) => [...prev.slice(-3), m]);
        window.setTimeout(() => {
          setToastBubbles((prev) => prev.filter((b) => b.id !== m.id));
        }, 5200);
      }
    }
  }, [snapshot, isFullscreen, sidebarOpen]);

  const toggleFullscreen = async () => {
    const el = stageWrapRef.current;
    if (!el) return;
    if (isFullscreen) {
      if (document.fullscreenElement) {
        await document.exitFullscreen().catch(() => {});
      }
      setIsFullscreen(false);
      return;
    }
    if (!isTouchDevice && el.requestFullscreen) {
      try {
        await el.requestFullscreen();
        setIsFullscreen(true);
        return;
      } catch {
        // Fallback to CSS cinema fullscreen below
      }
    }
    setIsFullscreen(true);
  };

  const isHost = Boolean(snapshot && peerId && snapshot.host_id === peerId);
  const canControl = Boolean(snapshot && (!snapshot.host_only_control || isHost));
  const isStreamer = Boolean(activeStreamerId && activeStreamerId === peerId);

  const copyInvite = () => {
    const url = `${window.location.origin}/room/${roomCode}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleLoadUrl = (e: React.FormEvent, queueOnly = false) => {
    e.preventDefault();
    const parsed = parseMediaInput(urlInput);
    if (!parsed) return;
    if (queueOnly) {
      addToPlaylist(parsed.kind, parsed.source, parsed.title);
    } else {
      setMedia(parsed.kind, parsed.source, parsed.title);
    }
    setUrlInput("");
  };

  const handleLocalFile = (file: File, streamP2P: boolean, videoEl?: HTMLVideoElement | null) => {
    if (streamP2P && videoEl) {
      startLocalStreamFromVideo(videoEl, file.name);
    } else {
      setMedia("local_file", file.name, file.name);
    }
  };

  const handleChatSubmit = (e: React.FormEvent, fromFullscreen = false) => {
    e.preventDefault();
    const text = fromFullscreen ? fsChatInput : chatInput;
    if (!text.trim()) return;
    sendChat(text);
    if (fromFullscreen) setFsChatInput("");
    else setChatInput("");
  };

  const peerName = (id: string) =>
    snapshot?.peers.find((p) => p.id === id)?.name || t.viewerFallback;

  if (roomNotFound) {
    return (
      <div className="h-[100dvh] w-screen flex items-center justify-center px-6 bg-[#161513] text-[#efe9de]">
        <div className="w-full max-w-sm mw-card rounded-2xl p-6 text-center space-y-5 animate-rise-1">
          <div className="w-10 h-10 mx-auto rounded-lg mw-surface flex items-center justify-center text-[#aaa398]">
            <Search className="w-4 h-4" strokeWidth={1.5} />
          </div>
          <div>
            <h2 className="text-lg font-medium text-[#efe9de]">{t.notFoundTitle}</h2>
            <p className="text-[13px] text-[#aaa398] mt-1.5">{t.notFoundDesc(roomCode)}</p>
          </div>
          <button
            type="button"
            onClick={smoothLeave}
            className="mw-btn-primary mw-press w-full h-10 rounded-lg text-sm font-medium cursor-pointer"
          >
            {t.backHomeBtn}
          </button>
        </div>
      </div>
    );
  }

  if (kickedReason) {
    return (
      <div className="h-[100dvh] w-screen flex items-center justify-center px-6 bg-[#161513] text-[#efe9de]">
        <div className="w-full max-w-sm mw-card rounded-2xl p-6 text-center space-y-5 animate-rise-1">
          <div className="w-10 h-10 mx-auto rounded-lg mw-surface flex items-center justify-center text-[#aaa398]">
            <LogOut className="w-4 h-4" strokeWidth={1.5} />
          </div>
          <div>
            <h2 className="text-lg font-medium text-[#efe9de]">{t.kickedTitle}</h2>
            <p className="text-[13px] text-[#aaa398] mt-1.5">{kickedReason}</p>
          </div>
          <button
            type="button"
            onClick={smoothLeave}
            className="mw-btn-primary mw-press w-full h-10 rounded-lg text-sm font-medium cursor-pointer"
          >
            {t.backHomeBtn}
          </button>
        </div>
      </div>
    );
  }

  if (passwordRequired) {
    return (
      <div className="h-[100dvh] w-screen flex items-center justify-center px-6 bg-[#161513] text-[#efe9de]">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (pwInput.trim()) submitPassword(pwInput.trim());
          }}
          className="w-full max-w-sm mw-card rounded-2xl p-6 text-center space-y-5 animate-rise-1"
        >
          <div className="w-10 h-10 mx-auto rounded-lg mw-surface flex items-center justify-center text-[#aaa398]">
            <Lock className="w-4 h-4" strokeWidth={1.5} />
          </div>
          <div>
            <h2 className="text-lg font-medium text-[#efe9de]">{t.lockedTitle}</h2>
            <p className="text-[13px] text-[#aaa398] mt-1.5">{t.lockedDesc(roomCode)}</p>
          </div>
          <div className="text-left">
            <input
              type="password"
              value={pwInput}
              onChange={(e) => setPwInput(e.target.value)}
              placeholder={t.passwordPlaceholder}
              autoFocus
              maxLength={32}
              className={`mw-input w-full h-10 px-3 rounded-lg text-sm ${
                passwordError ? "!border-[#e5484d] animate-shake" : ""
              }`}
            />
            {passwordError && (
              <p className="mt-1.5 text-xs text-[#e5484d] animate-msg-in">{passwordError}</p>
            )}
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={smoothLeave}
              className="mw-btn-secondary mw-press flex-1 h-10 rounded-lg text-[13px] font-medium cursor-pointer"
            >
              {t.backBtn}
            </button>
            <button
              type="submit"
              disabled={!pwInput.trim()}
              className="mw-btn-primary mw-press flex-[2] h-10 rounded-lg text-[13px] font-medium cursor-pointer disabled:opacity-40"
            >
              {t.enterRoomBtn}
            </button>
          </div>
        </form>
      </div>
    );
  }

  if (!snapshot) {
    return (
      <div className="h-[100dvh] w-screen flex flex-col items-center justify-center gap-4 bg-[#161513] text-[#efe9de] animate-page-in">
        <Logo size="lg" showWordmark={false} />
        <div className="flex items-center gap-2 text-xs text-[#8a847a]">
          <Loader2 className="w-4 h-4 text-[#aaa398] animate-spin" strokeWidth={1.5} />
          <span>{t.connecting}</span>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`h-[100dvh] w-screen overflow-hidden flex flex-col bg-[#161513] text-[#efe9de] animate-page-in transition-opacity duration-150 ${
        leaving ? "opacity-0" : "opacity-100"
      }`}
    >
      {/* Quiet Top Bar */}
      <header className="h-14 mw-bar px-3 sm:px-4 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <button
            onClick={smoothLeave}
            className="mw-btn-ghost mw-press w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer shrink-0"
            title={t.leaveRoom}
          >
            <LogOut className="w-4 h-4" strokeWidth={1.5} />
          </button>
          <Logo size="sm" showWordmark={false} />
          <span className="text-[14px] font-medium text-[#efe9de] truncate">
            {snapshot.title || "MiraWatch"}
          </span>
          <button
            type="button"
            onClick={copyInvite}
            title={t.copyInviteTitle}
            className="mw-press font-mono text-[11px] font-medium tracking-[0.06em] px-2 h-6 rounded-md bg-[#262421] hover:bg-[#2e2c28] text-[#aaa398] hover:text-[#efe9de] border border-[#efe9de]/[0.08] inline-flex items-center gap-1 cursor-pointer tabular-nums shrink-0 transition-colors"
          >
            {snapshot.has_password && <Lock className="w-3 h-3 text-[#ef6f5e]" strokeWidth={1.5} />}
            <span>{roomCode}</span>
          </button>
          <span className="hidden md:inline-flex items-center gap-1.5 text-[12px] font-mono text-[#8a847a] tabular-nums ml-1">
            <span
              className={`w-1.5 h-1.5 rounded-full ${connected ? "bg-[#4cc38a]" : "bg-[#e5484d]"}`}
            />
            <span>{connected ? `${metrics.rttMs} ms` : t.connecting}</span>
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleLang}
            className="mw-btn-secondary mw-press h-8 px-2.5 rounded-lg text-[11px] font-mono inline-flex items-center gap-1.5 cursor-pointer"
            title="TR / EN"
          >
            <Globe className="w-3.5 h-3.5 text-[#aaa398]" strokeWidth={1.5} />
            <span className="hidden sm:inline">{lang.toUpperCase()}</span>
          </button>

          {isHost && (
            <button
              onClick={() => setControlMode(!snapshot.host_only_control)}
              className="mw-btn-secondary mw-press h-8 px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              {snapshot.host_only_control ? (
                <>
                  <Lock className="w-3.5 h-3.5 text-[#ef6f5e]" strokeWidth={1.5} />
                  <span className="hidden sm:inline">{t.hostOnlyShort}</span>
                </>
              ) : (
                <>
                  <Unlock className="w-3.5 h-3.5 text-[#4cc38a]" strokeWidth={1.5} />
                  <span className="hidden sm:inline">{t.everyoneShort}</span>
                </>
              )}
            </button>
          )}
          <button
            onClick={copyInvite}
            className="mw-btn-primary mw-press h-8 px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5" strokeWidth={1.5} />
            ) : (
              <Copy className="w-3.5 h-3.5" strokeWidth={1.5} />
            )}
            <span>{copied ? t.copied : t.invite}</span>
          </button>
          <button
            onClick={() => setSidebarOpen((s) => !s)}
            className="mw-btn-ghost mw-press w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer"
            title={sidebarOpen ? t.hideChat : t.showChat}
          >
            {sidebarOpen ? (
              <PanelRightClose className="w-4 h-4" strokeWidth={1.5} />
            ) : (
              <PanelRightOpen className="w-4 h-4" strokeWidth={1.5} />
            )}
          </button>
        </div>
      </header>

      {errorMsg && (
        <div className="bg-[#e5484d]/12 border-b border-[#e5484d]/25 px-4 py-2 text-xs text-[#efe9de] text-center shrink-0 animate-msg-in">
          {errorMsg}
        </div>
      )}

      {/* Main Split */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        {/* Video Column */}
        <div className="shrink-0 lg:shrink lg:flex-1 min-w-0 lg:min-h-0 p-3 flex flex-col gap-3 relative">
          {/* Source Bar */}
          <form onSubmit={(e) => handleLoadUrl(e, false)} className="flex items-center gap-2 shrink-0">
            <input
              type="text"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder={t.urlPlaceholder}
              className="mw-input flex-1 min-w-0 h-9 px-3 rounded-lg text-[13px]"
            />
            <button
              type="submit"
              disabled={!canControl || !urlInput.trim()}
              className="mw-btn-primary mw-press h-9 px-3.5 rounded-lg disabled:opacity-35 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>{t.openBtn}</span>
            </button>
            <button
              type="button"
              onClick={(e) => handleLoadUrl(e, true)}
              disabled={!urlInput.trim()}
              className="mw-btn-secondary mw-press h-9 px-3 rounded-lg disabled:opacity-35 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer shrink-0"
              title={t.queueTitle}
            >
              <Plus className="w-3.5 h-3.5 text-[#aaa398]" strokeWidth={1.5} />
              <span className="hidden sm:inline">{t.queueBtn}</span>
            </button>

            <select
              value={qualityId}
              onChange={(e) => setQualityId(e.target.value as StreamQualityId)}
              className="hidden md:block mw-input h-9 px-2.5 rounded-lg text-xs font-medium cursor-pointer shrink-0"
              title={t.qualityTitle}
            >
              {STREAM_QUALITY_PRESETS.map((q) => (
                <option key={q.id} value={q.id} className="bg-[#1c1a18]">
                  {t.qualityLabels[q.id]}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => (isStreamer ? stopP2PStream() : startScreenShare(qualityId))}
              disabled={!canControl && !isStreamer}
              className={`hidden sm:inline-flex mw-press h-9 px-3 rounded-lg text-xs font-medium items-center gap-1.5 cursor-pointer border shrink-0 transition-colors ${
                isStreamer
                  ? "bg-[#ef6f5e] hover:bg-[#f38273] border-[#ef6f5e] text-[#12110f]"
                  : "mw-btn-secondary disabled:opacity-35"
              }`}
            >
              <Monitor className="w-3.5 h-3.5" strokeWidth={1.5} />
              <span>{isStreamer ? t.stopBtn : t.screenBtn}</span>
            </button>

            <label className="hidden sm:inline-flex mw-btn-secondary mw-press h-9 px-3 rounded-lg text-xs font-medium items-center gap-1.5 cursor-pointer shrink-0">
              <Film className="w-3.5 h-3.5 text-[#aaa398]" strokeWidth={1.5} />
              <span>{t.filmBtn}</span>
              <input
                type="file"
                accept="video/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleLocalFile(f, false);
                }}
              />
            </label>
          </form>

          {/* Theater Wrapper */}
          <div
            ref={stageWrapRef}
            onDoubleClick={toggleFullscreen}
            className={
              isFullscreen
                ? "fixed inset-0 z-50 w-screen h-[100dvh] flex bg-[#0c0b0a] overflow-hidden group"
                : "relative w-full aspect-video lg:aspect-auto lg:flex-1 lg:min-h-0 flex bg-[#0c0b0a] rounded-xl overflow-hidden group"
            }
          >
            <MediaStage
              media={snapshot.media}
              canControl={canControl}
              serverNowMs={serverNowMs}
              onSync={sendSync}
              onMetricsUpdate={(patch) => setMetrics((m) => ({ ...m, ...patch }))}
              localStream={localStream}
              remoteStream={remoteStream}
              isStreamer={isStreamer}
              qualityId={qualityId}
              onQualityChange={setQualityId}
              onLocalFilePick={handleLocalFile}
              onStartScreenShare={startScreenShare}
              onStopStream={stopP2PStream}
              reactions={reactions}
              lang={lang}
            />

            {isFullscreen && (
              <button
                type="button"
                onClick={toggleFullscreen}
                className={`mw-press absolute top-3 right-3 z-40 h-8 px-3 rounded-lg bg-[#12110f]/85 hover:bg-[#1c1a18] border border-[#efe9de]/14 text-xs font-medium text-[#efe9de] inline-flex items-center gap-1.5 transition-opacity cursor-pointer ${
                  isTouchDevice ? "opacity-100" : "opacity-0 group-hover:opacity-100 focus:opacity-100"
                }`}
              >
                <Minimize2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                <span>{t.exitFullscreen}</span>
              </button>
            )}

            {/* Floating Chat Toasts */}
            {toastBubbles.length > 0 && (
              <div className="pointer-events-none absolute bottom-16 right-3 sm:right-4 z-40 flex flex-col items-end gap-2 max-w-[82vw] sm:max-w-[300px]">
                {toastBubbles.map((b) => (
                  <div
                    key={b.id}
                    className="animate-toast-bubble flex items-center gap-2 bg-[#1c1a18]/95 border border-[#efe9de]/12 rounded-xl px-3 py-2"
                  >
                    <span
                      className={`w-6 h-6 rounded-md border flex items-center justify-center text-xs shrink-0 ${avatarBgClass(b.avatar)}`}
                    >
                      {b.avatar || "🦊"}
                    </span>
                    <div className="min-w-0 text-xs">
                      <span className="font-medium text-[#efe9de] mr-1.5">{b.name}</span>
                      <span className="text-[#aaa398] break-words">{b.text}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Fullscreen Quick-Reply */}
            {isFullscreen && (
              <form
                onSubmit={(e) => handleChatSubmit(e, true)}
                className={`absolute bottom-3 right-3 sm:bottom-4 sm:right-4 z-40 flex items-center gap-2 transition-opacity ${
                  isTouchDevice
                    ? "opacity-100"
                    : "opacity-0 group-hover:opacity-100 focus-within:opacity-100"
                }`}
              >
                <input
                  type="text"
                  value={fsChatInput}
                  onChange={(e) => setFsChatInput(e.target.value)}
                  placeholder={t.chatPlaceholder}
                  className="mw-input w-48 sm:w-56 h-9 px-3 rounded-lg text-xs"
                />
                <button
                  type="submit"
                  className="mw-btn-primary mw-press w-9 h-9 rounded-lg flex items-center justify-center cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" strokeWidth={1.5} />
                </button>
              </form>
            )}

            {/* Floating Mini Camera Bubbles */}
            {(localCallStream || remoteCallPeers.length > 0) && (
              <div className="absolute bottom-3 left-3 z-30 flex items-end gap-2">
                {localCallStream && <CamBubble stream={localCallStream} label={t.youLabel} muted />}
                {remoteCallPeers.map((rp) => (
                  <CamBubble key={rp.peerId} stream={rp.stream} label={peerName(rp.peerId)} />
                ))}
              </div>
            )}
          </div>

          {/* Bottom Control Dock */}
          <div className="h-11 mw-card rounded-xl flex items-center justify-between gap-2 px-2 shrink-0">
            <div className="flex items-center gap-1.5 min-w-0 overflow-x-auto">
              <button
                onClick={toggleMic}
                className={`mw-press h-8 px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer border shrink-0 transition-colors ${
                  micOn
                    ? "bg-[#4cc38a]/15 border-[#4cc38a]/40 text-[#efe9de]"
                    : "bg-[#262421] hover:bg-[#2e2c28] border-[#efe9de]/[0.08] text-[#aaa398] hover:text-[#efe9de]"
                }`}
              >
                {micOn ? (
                  <Mic className="w-3.5 h-3.5 text-[#4cc38a]" strokeWidth={1.5} />
                ) : (
                  <MicOff className="w-3.5 h-3.5" strokeWidth={1.5} />
                )}
                <span className="hidden sm:inline">{micOn ? t.micOn : t.micOff}</span>
              </button>

              <button
                onClick={toggleCam}
                className={`mw-press h-8 px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer border shrink-0 transition-colors ${
                  camOn
                    ? "bg-[#4cc38a]/15 border-[#4cc38a]/40 text-[#efe9de]"
                    : "bg-[#262421] hover:bg-[#2e2c28] border-[#efe9de]/[0.08] text-[#aaa398] hover:text-[#efe9de]"
                }`}
              >
                {camOn ? (
                  <Video className="w-3.5 h-3.5 text-[#4cc38a]" strokeWidth={1.5} />
                ) : (
                  <VideoOff className="w-3.5 h-3.5" strokeWidth={1.5} />
                )}
                <span className="hidden sm:inline">{camOn ? t.camOn : t.camOff}</span>
              </button>

              <button
                onClick={toggleFullscreen}
                className="mw-btn-secondary mw-press h-8 px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                title={t.fullscreen}
              >
                <Maximize2 className="w-3.5 h-3.5 text-[#aaa398]" strokeWidth={1.5} />
                <span className="hidden md:inline">{t.fullscreen}</span>
              </button>

              {streamStats && (
                <span className="h-8 px-2.5 rounded-lg bg-[#12110f] border border-[#efe9de]/[0.08] font-mono text-[11px] text-[#4cc38a] inline-flex items-center gap-1.5 tabular-nums shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#4cc38a]" />
                  <span>{streamStats}</span>
                </span>
              )}
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {QUICK_EMOJIS.map((em) => (
                <button
                  key={em}
                  onClick={() => sendReaction(em)}
                  className="mw-press w-8 h-8 rounded-lg hover:bg-[#262421] text-base cursor-pointer transition-colors"
                >
                  {em}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Collapsible Side Panel */}
        <aside
          className={`border-t lg:border-t-0 lg:border-l border-[#efe9de]/[0.08] bg-[#12110f] flex flex-col transition-opacity duration-150 overflow-hidden ${
            sidebarOpen
              ? "flex-1 min-h-0 w-full lg:flex-none lg:w-80 opacity-100"
              : "hidden"
          }`}
        >
          <div className="grid grid-cols-3 border-b border-[#efe9de]/[0.08] text-xs font-medium shrink-0">
            {[
              { id: "chat" as const, label: t.tabChat, count: snapshot.chat.length },
              { id: "playlist" as const, label: t.tabQueue, count: snapshot.playlist.length },
              { id: "peers" as const, label: t.tabPeers, count: snapshot.peers.length },
            ].map((tb) => (
              <button
                key={tb.id}
                onClick={() => setTab(tb.id)}
                className={`h-11 flex items-center justify-center gap-1.5 cursor-pointer transition-colors border-b-2 ${
                  tab === tb.id
                    ? "border-[#ef6f5e] text-[#efe9de]"
                    : "border-transparent text-[#8a847a] hover:text-[#efe9de]"
                }`}
              >
                <span>{tb.label}</span>
                <span className="font-mono text-[11px] text-[#8a847a] tabular-nums">
                  {tb.count}
                </span>
              </button>
            ))}
          </div>

          {tab === "chat" && (
            <>
              <div className="animate-tab flex-1 min-h-0 overflow-y-auto p-4 space-y-3">
                {!snapshot.chat.length && (
                  <div className="text-[13px] text-[#8a847a] text-center py-12">{t.chatEmpty}</div>
                )}
                {snapshot.chat.map((m) => {
                  const isMine = m.peer_id === peerId;
                  return (
                    <div key={m.id} className="animate-msg-in flex items-start gap-2.5">
                      <div
                        className={`w-7 h-7 rounded-lg border flex items-center justify-center text-sm shrink-0 mt-0.5 ${avatarBgClass(m.avatar)}`}
                      >
                        {m.avatar || "🦊"}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <span
                            className={`text-xs font-medium ${
                              isMine ? "text-[#ef6f5e]" : "text-[#efe9de]"
                            }`}
                          >
                            {m.name}
                          </span>
                          <span className="font-mono text-[11px] text-[#8a847a] tabular-nums">
                            {new Date(m.ts_ms).toLocaleTimeString(lang === "tr" ? "tr-TR" : "en-US", {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </span>
                        </div>
                        <div className="text-[13px] text-[#aaa398] break-words leading-[1.45] mt-0.5">
                          {m.text}
                        </div>
                      </div>
                    </div>
                  );
                })}
                <div ref={chatEndRef} />
              </div>
              <form
                onSubmit={(e) => handleChatSubmit(e, false)}
                className="p-3 border-t border-[#efe9de]/[0.08] flex gap-2 shrink-0"
              >
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder={t.chatPlaceholder}
                  maxLength={500}
                  className="mw-input flex-1 h-9 px-3 rounded-lg text-[13px]"
                />
                <button
                  type="submit"
                  className="mw-btn-primary mw-press w-9 h-9 rounded-lg flex items-center justify-center cursor-pointer shrink-0"
                >
                  <Send className="w-3.5 h-3.5" strokeWidth={1.5} />
                </button>
              </form>
            </>
          )}

          {tab === "playlist" && (
            <div className="animate-tab flex-1 min-h-0 overflow-y-auto p-3 space-y-2">
              {!snapshot.playlist.length && (
                <div className="text-[13px] text-[#8a847a] text-center py-12">{t.queueEmpty}</div>
              )}
              {snapshot.playlist.map((item) => (
                <div
                  key={item.id}
                  className="animate-msg-in p-3 rounded-xl bg-[#1c1a18] border border-[#efe9de]/[0.08] flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-[13px] font-medium text-[#efe9de] truncate">
                      {item.title}
                    </div>
                    <div className="text-xs text-[#8a847a] mt-0.5">{item.added_by}</div>
                  </div>
                  {canControl && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={() => playFromPlaylist(item.id)}
                        className="mw-btn-primary mw-press w-7 h-7 rounded-md flex items-center justify-center cursor-pointer"
                        title={t.playTitle}
                      >
                        <Play className="w-3 h-3 fill-current" />
                      </button>
                      <button
                        onClick={() => removeFromPlaylist(item.id)}
                        className="mw-btn-ghost mw-press w-7 h-7 rounded-md hover:bg-[#e5484d]/15 hover:text-[#e5484d] flex items-center justify-center cursor-pointer"
                        title={t.removeTitle}
                      >
                        <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {tab === "peers" && (
            <div className="animate-tab flex-1 min-h-0 overflow-y-auto p-3 space-y-2">
              {snapshot.peers.map((p) => (
                <div
                  key={p.id}
                  className="px-3 h-12 rounded-xl bg-[#1c1a18] border border-[#efe9de]/[0.08] flex items-center justify-between text-[13px] animate-msg-in"
                >
                  <div className="flex items-center gap-2.5 text-[#efe9de] min-w-0">
                    <div
                      className={`w-7 h-7 rounded-lg border flex items-center justify-center text-sm shrink-0 ${avatarBgClass(p.avatar)}`}
                    >
                      {p.avatar || "🦊"}
                    </div>
                    <span className="font-medium truncate">{p.name}</span>
                    {p.id === peerId && (
                      <span className="text-xs text-[#8a847a]">{t.youTag}</span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {p.is_host && (
                      <span className="text-[11px] font-mono text-[#ef6f5e]">{t.hostTag}</span>
                    )}
                    {isHost && p.id !== peerId && (
                      <button
                        type="button"
                        onClick={() => kickPeer(p.id)}
                        title={t.kickTitle}
                        className="mw-btn-ghost mw-press w-7 h-7 rounded-md hover:bg-[#e5484d]/15 hover:text-[#e5484d] flex items-center justify-center cursor-pointer"
                      >
                        <UserX className="w-3.5 h-3.5" strokeWidth={1.5} />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
