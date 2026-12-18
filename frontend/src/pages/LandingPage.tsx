import { useEffect, useState } from "react";
import { ArrowRight, Dices, Globe, Loader2, Lock, Play, Volume2 } from "lucide-react";
import { Logo } from "../components/Logo";
import { STRINGS, type Lang } from "../i18n";
import { AVATAR_CHOICES, avatarBgClass, randomAvatar } from "../types";

interface LandingPageProps {
  initialAvatar: string;
  lang: Lang;
  onToggleLang: () => void;
  onJoinRoom: (code: string, name: string, avatar: string, password?: string) => void;
}

interface HealthData {
  ok: boolean;
  active_rooms: number;
  total_peers: number;
}

export function LandingPage({
  initialAvatar,
  lang,
  onToggleLang,
  onJoinRoom,
}: LandingPageProps) {
  const t = STRINGS[lang];
  const [mode, setMode] = useState<"create" | "join">("create");
  const [name, setName] = useState(() => localStorage.getItem("mi_watch_name") || "");
  const [avatar, setAvatar] = useState(initialAvatar);
  const [roomTitle, setRoomTitle] = useState("");
  const [roomPassword, setRoomPassword] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [joinPassword, setJoinPassword] = useState("");
  const [joinNeedsPassword, setJoinNeedsPassword] = useState(false);
  const [hostOnly, setHostOnly] = useState(false);
  const [creating, setCreating] = useState(false);
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState("");
  const [health, setHealth] = useState<HealthData | null>(null);

  useEffect(() => {
    fetch("/api/health")
      .then((r) => r.json())
      .then((d) => setHealth(d))
      .catch(() => setHealth(null));
  }, []);

  const persistName = (val: string) => {
    setName(val);
    localStorage.setItem("mi_watch_name", val);
  };

  const pickAvatar = (emoji: string) => {
    setAvatar(emoji);
    localStorage.setItem("mi_watch_avatar", emoji);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const res = await fetch("/api/rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: roomTitle.trim() || undefined,
          host_only_control: hostOnly,
          password: roomPassword.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (data.code) {
        onJoinRoom(data.code, name.trim(), avatar, roomPassword.trim());
      }
    } finally {
      setCreating(false);
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = joinCode.trim().toUpperCase();
    if (!cleaned) return;
    setJoining(true);
    setJoinError("");
    try {
      const res = await fetch(`/api/rooms/${encodeURIComponent(cleaned)}`);
      if (!res.ok) {
        setJoinError(res.status === 404 ? t.roomNotFoundInline : t.roomCheckError);
        return;
      }
      const snap = await res.json();
      if (snap.has_password && !joinPassword.trim()) {
        setJoinNeedsPassword(true);
        return;
      }
      onJoinRoom(cleaned, name.trim(), avatar, joinPassword.trim());
    } catch {
      setJoinError(t.serverUnreachable);
    } finally {
      setJoining(false);
    }
  };

  return (
    <div className="h-[100dvh] w-screen overflow-y-auto flex flex-col bg-[#161513] text-[#efe9de]">
      {/* Quiet Top Bar */}
      <header className="h-14 px-6 sm:px-8 flex items-center justify-between mw-bar shrink-0">
        <Logo size="md" showWordmark />

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 text-xs text-[#8a847a] tabular-nums">
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                health?.ok ? "bg-[#4cc38a]" : "bg-[#8a847a]/50"
              }`}
            />
            <span className="hidden sm:inline font-mono text-[12px]">
              {health?.ok
                ? t.liveStats(health.active_rooms, health.total_peers)
                : t.connecting}
            </span>
          </div>

          <button
            type="button"
            onClick={onToggleLang}
            className="mw-btn-secondary mw-press h-8 px-2.5 rounded-lg inline-flex items-center gap-1.5 text-xs font-medium text-[#efe9de] cursor-pointer"
            title="TR / EN"
          >
            <Globe className="w-3.5 h-3.5 text-[#aaa398]" strokeWidth={1.5} />
            <span className="font-mono text-[11px]">{lang.toUpperCase()}</span>
          </button>
        </div>
      </header>

      {/* Main Screening Split */}
      <main className="flex-1 flex items-center justify-center px-6 sm:px-8 py-8">
        <div className="w-full max-w-[1080px] grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center animate-page-in">
          {/* Left: Editorial Copy + One Screening Preview Moment */}
          <div className="lg:col-span-6 space-y-8 animate-rise-1">
            <div className="space-y-4">
              <p className="text-[13px] text-[#aaa398]">{t.heroEyebrow}</p>
              <h1 className="text-[36px] sm:text-[52px] font-medium tracking-[-0.025em] text-[#efe9de] leading-[1.06]">
                {t.heroTitle1}
                <br />
                <span className="text-[#ef6f5e]">{t.heroTitle2}</span>
              </h1>
              <p className="text-[15px] text-[#aaa398] max-w-[44ch] leading-[1.55]">
                {t.heroDesc}
              </p>
            </div>

            {/* Quiet Screening Booth Preview Card (Single Bright Moment) */}
            <div className="hidden sm:block mw-card rounded-2xl p-4 max-w-[440px]">
              <div className="rounded-xl bg-[#12110f] border border-[#efe9de]/[0.08] p-4 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs text-[#efe9de]">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#ef6f5e]" />
                    <span className="font-medium">{t.ticketRoom}</span>
                    <span className="text-[#8a847a] font-mono">·</span>
                    <span className="text-[#aaa398]">{t.ticketTitle}</span>
                  </div>
                  <span className="text-[11px] font-mono text-[#4cc38a] tabular-nums shrink-0">
                    60 fps · {t.ticketSync}
                  </span>
                </div>

                {/* Minimal Screening Frame */}
                <div className="flex items-center justify-between gap-4 py-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex -space-x-2 shrink-0">
                      <span className="w-8 h-8 rounded-lg bg-[#262421] border border-[#12110f] flex items-center justify-center text-sm">
                        {avatar}
                      </span>
                      <span className="w-8 h-8 rounded-lg bg-[#262421] border border-[#12110f] flex items-center justify-center text-sm">
                        🐱
                      </span>
                    </div>
                    <div className="min-w-0">
                      <div className="text-[13px] font-medium text-[#efe9de] truncate">
                        1080p · H.264
                      </div>
                      <div className="text-xs text-[#8a847a] flex items-center gap-1.5 mt-0.5 tabular-nums">
                        <Volume2 className="w-3.5 h-3.5 text-[#8a847a]" strokeWidth={1.5} />
                        <span className="font-mono text-[11px]">00:42:18 / 01:54:00</span>
                      </div>
                    </div>
                  </div>
                  <div className="w-8 h-8 rounded-lg bg-[#ef6f5e] text-[#12110f] flex items-center justify-center shrink-0">
                    <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                  </div>
                </div>

                {/* Thin Sync Scrubber */}
                <div className="h-1 w-full rounded-sm bg-[#262421] overflow-hidden">
                  <div className="h-full w-[37%] bg-[#ef6f5e] rounded-sm" />
                </div>
              </div>

              {/* Minimal Chat Preview */}
              <div className="mt-3 px-1 space-y-2 text-[13px]">
                <div className="flex items-center gap-2 text-[#aaa398]">
                  <span className="text-[#efe9de] font-medium shrink-0">{name.trim() || t.namePlaceholder}</span>
                  <span className="truncate">{t.ticketChat1}</span>
                </div>
                <div className="flex items-center gap-2 text-[#aaa398]">
                  <span className="text-[#efe9de] font-medium shrink-0">Mina</span>
                  <span className="truncate">{t.ticketChat2}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Right: Room Pass Form */}
          <div className="lg:col-span-6 w-full max-w-[440px] mx-auto lg:ml-auto lg:mr-0 animate-rise-2">
            {/* Segmented Mode Control */}
            <div className="grid grid-cols-2 p-1 rounded-xl bg-[#12110f] border border-[#efe9de]/[0.08] mb-4">
              <button
                type="button"
                onClick={() => {
                  setMode("create");
                  setJoinError("");
                }}
                className={`h-9 rounded-lg text-[13px] font-medium transition-colors cursor-pointer ${
                  mode === "create"
                    ? "bg-[#262421] text-[#efe9de] border border-[#efe9de]/[0.08]"
                    : "text-[#8a847a] hover:text-[#efe9de] border border-transparent"
                }`}
              >
                {t.tabCreate}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("join");
                  setJoinError("");
                }}
                className={`h-9 rounded-lg text-[13px] font-medium transition-colors cursor-pointer ${
                  mode === "join"
                    ? "bg-[#262421] text-[#efe9de] border border-[#efe9de]/[0.08]"
                    : "text-[#8a847a] hover:text-[#efe9de] border border-transparent"
                }`}
              >
                {t.tabJoin}
              </button>
            </div>

            <div className="mw-card rounded-2xl p-6 space-y-5">
              {/* Avatar + Name */}
              <div className="flex items-end gap-3">
                <button
                  type="button"
                  onClick={() => pickAvatar(randomAvatar(avatar))}
                  title={t.randomAvatar}
                  className={`mw-press w-12 h-12 rounded-xl border flex items-center justify-center text-xl shrink-0 cursor-pointer relative hover:border-[#efe9de]/25 transition-colors ${avatarBgClass(avatar)}`}
                >
                  <span>{avatar}</span>
                  <span className="absolute -bottom-1 -right-1 w-5 h-5 rounded-md bg-[#1c1a18] border border-[#efe9de]/14 flex items-center justify-center text-[#aaa398]">
                    <Dices className="w-3 h-3" strokeWidth={1.5} />
                  </span>
                </button>

                <div className="flex-1 min-w-0">
                  <label className="block text-xs text-[#aaa398] mb-1.5">{t.yourName}</label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => persistName(e.target.value)}
                    placeholder={t.namePlaceholder}
                    maxLength={28}
                    className="mw-input w-full h-10 px-3 rounded-lg text-sm"
                  />
                </div>
              </div>

              {/* Avatar Grid */}
              <div className="grid grid-cols-5 sm:grid-cols-10 gap-1">
                {AVATAR_CHOICES.map((item) => {
                  const active = avatar === item.emoji;
                  return (
                    <button
                      key={item.emoji}
                      type="button"
                      onClick={() => pickAvatar(item.emoji)}
                      className={`mw-press h-8 rounded-lg flex items-center justify-center text-base cursor-pointer border transition-colors ${
                        active
                          ? "bg-[#262421] border-[#ef6f5e]/70"
                          : "border-transparent hover:bg-[#262421]/70 opacity-70 hover:opacity-100"
                      }`}
                    >
                      {item.emoji}
                    </button>
                  );
                })}
              </div>

              <div className="h-px bg-[#efe9de]/[0.08]" />

              {mode === "create" ? (
                <form key="create" onSubmit={handleCreate} className="space-y-4 animate-tab">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-[#aaa398] mb-1.5">
                        {t.roomName}{" "}
                        <span className="text-[#8a847a]">· {t.optional}</span>
                      </label>
                      <input
                        type="text"
                        value={roomTitle}
                        onChange={(e) => setRoomTitle(e.target.value)}
                        placeholder={t.roomNamePlaceholder}
                        maxLength={64}
                        className="mw-input w-full h-10 px-3 rounded-lg text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-[#aaa398] mb-1.5">
                        {t.roomPassword}{" "}
                        <span className="text-[#8a847a]">· {t.optional}</span>
                      </label>
                      <div className="relative">
                        <Lock
                          className="w-3.5 h-3.5 text-[#8a847a] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                          strokeWidth={1.5}
                        />
                        <input
                          type="password"
                          value={roomPassword}
                          onChange={(e) => setRoomPassword(e.target.value)}
                          placeholder={t.noPassword}
                          maxLength={32}
                          className="mw-input w-full h-10 pl-8 pr-3 rounded-lg text-sm"
                        />
                      </div>
                    </div>
                  </div>

                  <label className="flex items-center gap-2.5 text-[13px] text-[#aaa398] hover:text-[#efe9de] cursor-pointer select-none transition-colors">
                    <input
                      type="checkbox"
                      checked={hostOnly}
                      onChange={(e) => setHostOnly(e.target.checked)}
                      className="w-4 h-4 rounded accent-[#ef6f5e] cursor-pointer"
                    />
                    <span>{t.hostOnlyLabel}</span>
                  </label>

                  <button
                    type="submit"
                    disabled={creating}
                    className="mw-btn-primary mw-press w-full h-11 rounded-lg text-sm font-medium flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <span>{creating ? t.creatingBtn : t.createBtn}</span>
                    {creating ? (
                      <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.5} />
                    ) : (
                      <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
                    )}
                  </button>
                </form>
              ) : (
                <form key="join" onSubmit={handleJoin} className="space-y-4 animate-tab">
                  <div>
                    <label className="block text-xs text-[#aaa398] mb-1.5">
                      {t.roomCodeLabel}
                    </label>
                    <input
                      type="text"
                      value={joinCode}
                      onChange={(e) => {
                        setJoinCode(e.target.value.toUpperCase());
                        if (joinError) setJoinError("");
                        if (joinNeedsPassword) setJoinNeedsPassword(false);
                      }}
                      placeholder={t.roomCodePlaceholder}
                      maxLength={24}
                      autoFocus
                      className={`mw-input w-full h-11 px-3.5 rounded-lg font-mono text-sm tracking-[0.16em] tabular-nums ${
                        joinError ? "!border-[#e5484d] animate-shake" : ""
                      }`}
                    />
                    {joinError && (
                      <p className="mt-1.5 text-xs text-[#e5484d] animate-msg-in">{joinError}</p>
                    )}
                  </div>

                  {joinNeedsPassword && (
                    <div className="animate-msg-in">
                      <label className="flex items-center gap-1.5 text-xs text-[#aaa398] mb-1.5">
                        <Lock className="w-3.5 h-3.5 text-[#ef6f5e]" strokeWidth={1.5} />
                        <span>{t.passwordPromptInline}</span>
                      </label>
                      <input
                        type="password"
                        value={joinPassword}
                        onChange={(e) => setJoinPassword(e.target.value)}
                        placeholder={t.passwordPlaceholder}
                        maxLength={32}
                        autoFocus
                        className="mw-input w-full h-10 px-3 rounded-lg text-sm"
                      />
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={!joinCode.trim() || joining}
                    className="mw-btn-primary mw-press w-full h-11 rounded-lg text-sm font-medium flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40"
                  >
                    <span>
                      {joining
                        ? t.checkingBtn
                        : joinNeedsPassword
                        ? t.joinWithPwBtn
                        : t.joinBtn}
                    </span>
                    {joining ? (
                      <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.5} />
                    ) : (
                      <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
                    )}
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
