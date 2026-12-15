import { useEffect, useState } from "react";
import { Button } from "./components/ui/button";
import { Input } from "./components/ui/input";
import { Label } from "./components/ui/label";
import { SongList } from "./components/SongList";
import { Alert, AlertDescription } from "./components/ui/alert";
import {
  Music,
  Loader2,
  AlertCircle,
  Youtube,
  Copy,
  CircleUserRound,
} from "lucide-react";
import { LoginButton } from "./components/LoginButton";
import { projectId, publicAnonKey } from "./utils/supabase/info";
import { ProgressDisplay } from "./components/ProgressDisplay";

interface Song {
  title: string;
  artist: string;
  album?: string;
  albumImage?: string;
  youtubeUrl?: string;
}

interface UserProfile {
  name: string;
  email?: string;
  picture?: string;
}

type ProgressStatus = "parsing" | "creating" | "adding" | "completed" | "error";

const getDefaultPlaylistTitle = (count: number) => {
  const date = new Date().toLocaleDateString("ko-KR");
  return `음원 플레이리스트 ${count > 0 ? `(${count}곡, ${date})` : ""}`.trim();
};

const extractVideoId = (url: string): string | null => {
  try {
    const parsed = new URL(url);
    return (
      parsed.searchParams.get("v") ||
      parsed.pathname.split("/").filter(Boolean).pop() ||
      null
    );
  } catch {
    return null;
  }
};

export default function App() {
  const [genieUrl, setGenieUrl] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [songs, setSongs] = useState<Song[]>([]);
  const [error, setError] = useState("");
  const [accessToken, setAccessToken] = useState("");
  const [playlistTitle, setPlaylistTitle] = useState("");
  const [isCustomPlaylistTitle, setIsCustomPlaylistTitle] = useState(false);
  const [isCreatingPlaylist, setIsCreatingPlaylist] = useState(false);
  const [playlistProgress, setPlaylistProgress] = useState<{
    current: number;
    total: number;
    currentSong?: string;
    currentAlbumImage?: string;
    status: ProgressStatus;
  }>({
    current: 0,
    total: 0,
    currentSong: "",
    currentAlbumImage: "",
    status: "creating",
  });
  const [showPlaylistProgress, setShowPlaylistProgress] = useState(false);
  const [playlistError, setPlaylistError] = useState("");
  const [playlistResult, setPlaylistResult] = useState<{
    title: string;
    url: string;
  } | null>(null);
  const [isLinkCopied, setIsLinkCopied] = useState(false);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [isPlaylistResultCollapsed, setPlaylistResultCollapsed] = useState(false);
  const [manualQueries, setManualQueries] = useState<Record<number, string>>({});
  const [manualMatchStatus, setManualMatchStatus] = useState<
    Record<number, string>
  >({});
  const [manualLoading, setManualLoading] = useState<Record<number, boolean>>(
    {}
  );
  const supabaseFunctionBase =
    (import.meta.env.VITE_SUPABASE_FUNCTIONS_BASE_URL as string | undefined)
      ?.replace(/\/$/, "") ??
    `https://${projectId}.supabase.co/functions/v1`;
  const cloudflareWorkerBase = (
    import.meta.env.VITE_CLOUDFLARE_WORKER_BASE_URL as string | undefined
  )
    ?.replace(/\/$/, "")
    // If a worker base URL is not provided, fall back to Supabase functions
    ?? null;
  const apiBase = cloudflareWorkerBase ?? supabaseFunctionBase;
  const parseEndpoint = `${apiBase}/make-server-d14c6ebd/parse-genie`;
  const parseMelonEndpoint = `${apiBase}/make-server-d14c6ebd/parse-melon`;
  const searchEndpoint = `${apiBase}/make-server-d14c6ebd/search-youtube`;
  const createPlaylistEndpoint = `${apiBase}/make-server-d14c6ebd/create-youtube-playlist`;
  const addToPlaylistEndpoint = `${apiBase}/make-server-d14c6ebd/add-to-youtube`;

  const validateUrl = (url: string): boolean => {
    return url.includes("genie.co.kr") || url.includes("melon.com");
  };

  const handleCrawl = async () => {
    setError("");
    setSongs([]);
    setPlaylistResult(null);
    setPlaylistError("");
    setShowPlaylistProgress(false);
    setPlaylistResultCollapsed(false);
    setPlaylistTitle("");
    setIsCustomPlaylistTitle(false);
    setManualQueries({});
    setManualMatchStatus({});
    setManualLoading({});

    if (!genieUrl) {
      setError("음원 사이트 URL을 입력해주세요.");
      return;
    }

    if (!validateUrl(genieUrl)) {
      setError("지니뮤직 또는 멜론의 공개 URL을 입력해주세요.");
      return;
    }

    const isMelon = genieUrl.includes("melon.com");
    const endpoint = isMelon ? parseMelonEndpoint : parseEndpoint;

    setIsLoading(true);

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${publicAnonKey}`,
        },
        body: JSON.stringify({ url: genieUrl }),
      });

      if (!response.ok) {
        let errorMessage = "크롤링에 실패했습니다.";
        try {
          const errorData = await response.json();
          errorMessage = errorData.error ?? errorMessage;
        } catch {
          // Ignore non-JSON responses
        }
        throw new Error(errorMessage);
      }

          const { songs: crawledSongs, title: parsedTitle } = await response.json();
          setSongs(crawledSongs);
          setPlaylistTitle(
            (parsedTitle as string | undefined)?.trim() ||
              getDefaultPlaylistTitle(crawledSongs.length)
          );
          setIsCustomPlaylistTitle(false);
          setPlaylistResult(null);

      // Fetch YouTube links for each song if API key is provided
      if (accessToken) {
        void fetchYouTubeLinks(crawledSongs, accessToken);
      }
    } catch (err) {
      console.error("Crawling error:", err);
      if (err instanceof TypeError) {
        setError(
          "백엔드 함수(Supabase/Cloudflare)에 연결할 수 없습니다. 네트워크 상태나 VITE_CLOUDFLARE_WORKER_BASE_URL, VITE_SUPABASE_FUNCTIONS_BASE_URL 설정을 확인해주세요."
        );
      } else {
        setError(
          err instanceof Error ? err.message : "알 수 없는 오류가 발생했습니다."
        );
      }
    } finally {
      setIsLoading(false);
    }
  };

  const fetchYouTubeLinks = async (
    songsToProcess: Song[],
    token: string
  ) => {
    if (!token) {
      return;
    }

    const updatedSongs = [...songsToProcess];

    for (let i = 0; i < updatedSongs.length; i++) {
      const song = updatedSongs[i];
      const searchQuery = `${song.title} ${song.artist}`;

      try {
        const response = await fetch(searchEndpoint, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${publicAnonKey}`,
          },
          body: JSON.stringify({ query: searchQuery, accessToken: token }),
        });

        if (response.ok) {
          const data = await response.json();
          if (data.videoId) {
            updatedSongs[i] = {
              ...song,
              youtubeUrl: `https://www.youtube.com/watch?v=${data.videoId}`,
            };

            // Update state incrementally so users see results as they come in
            setSongs([...updatedSongs]);
          }
        }
      } catch (err) {
        console.error(`Failed to fetch YouTube link for ${song.title}:`, err);
      }

      // Add a small delay to avoid rate limiting
      if (i < updatedSongs.length - 1) {
        await new Promise((resolve) => setTimeout(resolve, 300));
      }
    }
  };

  const updateSongAt = (index: number, patch: Partial<Song>) => {
    setSongs((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], ...patch };
      return next;
    });
  };

  const handleManualQueryChange = (songIndex: number, value: string) => {
    setManualQueries((prev) => ({ ...prev, [songIndex]: value }));
    setManualMatchStatus((prev) => ({ ...prev, [songIndex]: "" }));
  };

  const handleManualMatch = async (songIndex: number) => {
    const song = songs[songIndex];
    if (!song) {
      return;
    }

    const query =
      manualQueries[songIndex]?.trim() ||
      `${song.title} ${song.artist}`.trim();

    if (!query) {
      setManualMatchStatus((prev) => ({
        ...prev,
        [songIndex]: "검색어나 링크를 입력해주세요.",
      }));
      return;
    }

    // Allow direct YouTube URL paste without calling search API
    if (query.includes("youtube.com") || query.includes("youtu.be")) {
      updateSongAt(songIndex, { youtubeUrl: query });
      setManualMatchStatus((prev) => ({
        ...prev,
        [songIndex]: "직접 지정된 링크로 매칭되었습니다.",
      }));
      return;
    }

    if (!accessToken) {
      setManualMatchStatus((prev) => ({
        ...prev,
        [songIndex]: "Google 로그인 후 검색을 실행해주세요.",
      }));
      return;
    }

    setManualLoading((prev) => ({ ...prev, [songIndex]: true }));
    setManualMatchStatus((prev) => ({ ...prev, [songIndex]: "" }));

    try {
      const response = await fetch(searchEndpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${publicAnonKey}`,
        },
        body: JSON.stringify({ query, accessToken }),
      });

      if (!response.ok) {
        let errorMessage = "검색에 실패했습니다.";
        try {
          const data = await response.json();
          errorMessage = data.error ?? errorMessage;
        } catch {
          // ignore
        }
        throw new Error(errorMessage);
      }

      const data = await response.json();
      if (data.videoId) {
        updateSongAt(songIndex, {
          youtubeUrl: `https://www.youtube.com/watch?v=${data.videoId}`,
        });
        setManualMatchStatus((prev) => ({
          ...prev,
          [songIndex]: "검색 결과로 매칭되었습니다.",
        }));
      } else {
        setManualMatchStatus((prev) => ({
          ...prev,
          [songIndex]: "검색 결과가 없습니다. 직접 링크를 붙여넣어주세요.",
        }));
      }
    } catch (err) {
      console.error("Manual match failed:", err);
      setManualMatchStatus((prev) => ({
        ...prev,
        [songIndex]:
          err instanceof Error ? err.message : "검색 중 오류가 발생했습니다.",
      }));
    } finally {
      setManualLoading((prev) => ({ ...prev, [songIndex]: false }));
    }
  };

  const readySongs = songs.filter((song) => Boolean(song.youtubeUrl));
  const hasAllYouTubeLinks =
    songs.length > 0 && readySongs.length === songs.length;
  const unmatchedSongs = songs
    .map((song, idx) => ({ song, idx }))
    .filter(({ song }) => !song.youtubeUrl);

  const handlePlaylistTitleChange = (value: string) => {
    setPlaylistTitle(value);
    setIsCustomPlaylistTitle(true);
  };

  useEffect(() => {
    setIsLinkCopied(false);
  }, [playlistResult?.url]);

  const handleCreatePlaylist = async () => {
    if (!accessToken) {
      setPlaylistError("Google 계정으로 로그인한 뒤 다시 시도해주세요.");
      return;
    }

    if (!hasAllYouTubeLinks) {
      setPlaylistError("모든 곡의 YouTube 링크가 준비되지 않았습니다.");
      return;
    }

    const usableSongs = readySongs;

    if (usableSongs.length === 0) {
      setPlaylistError("추가할 곡이 없습니다.");
      return;
    }

    const title =
      playlistTitle.trim() || getDefaultPlaylistTitle(usableSongs.length);

    setPlaylistError("");
    setPlaylistResult(null);
    setIsCreatingPlaylist(true);
    setShowPlaylistProgress(true);
    setPlaylistProgress({
      status: "creating",
      current: 0,
      total: usableSongs.length,
      currentSong: "",
      currentAlbumImage: "",
    });

    try {
      const response = await fetch(createPlaylistEndpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${publicAnonKey}`,
        },
        body: JSON.stringify({
          title,
          description: `Genie에서 변환된 ${usableSongs.length}곡`,
          accessToken,
        }),
      });

      if (!response.ok) {
        let errorMessage = "YouTube 플레이리스트를 생성하지 못했습니다.";
        try {
          const data = await response.json();
          errorMessage = data.error ?? errorMessage;
        } catch {
          // ignore json parse errors
        }
        throw new Error(errorMessage);
      }

      const { playlistId, title: youtubeTitle } = await response.json();
      let addedCount = 0;

      for (const song of usableSongs) {
        setPlaylistProgress({
          status: "adding",
          current: addedCount,
          total: usableSongs.length,
          currentSong: song.title,
          currentAlbumImage: song.albumImage,
        });

        const videoId = song.youtubeUrl ? extractVideoId(song.youtubeUrl) : null;
        if (!videoId) {
          throw new Error(`${song.title}의 동영상 ID를 찾을 수 없습니다.`);
        }

        const addResponse = await fetch(addToPlaylistEndpoint, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${publicAnonKey}`,
          },
          body: JSON.stringify({
            playlistId,
            videoId,
            accessToken,
          }),
        });

        if (!addResponse.ok) {
          let errorMessage = `${song.title} 추가에 실패했습니다.`;
          let errorDetails = "";
          try {
            const data = await addResponse.json();
            errorMessage = data.error ?? errorMessage;
            errorDetails =
              data.details ||
              data.error ||
              (typeof data === "string" ? data : "");
          } catch {
            // ignore
          }
          console.error(
            "Add to playlist failed",
            addResponse.status,
            addResponse.statusText,
            errorDetails
          );
          throw new Error(errorMessage);
        }

        addedCount += 1;
        setPlaylistProgress({
          status: "adding",
          current: addedCount,
          total: usableSongs.length,
          currentSong: song.title,
          currentAlbumImage: song.albumImage,
        });

        // Avoid hitting quota limits too fast
        if (addedCount < usableSongs.length) {
          await new Promise((resolve) => setTimeout(resolve, 800));
        }
      }

      setPlaylistProgress({
        status: "completed",
        current: usableSongs.length,
        total: usableSongs.length,
        currentSong: "",
        currentAlbumImage: "",
      });
      setPlaylistResult({
        title: youtubeTitle || title,
        url: `https://www.youtube.com/playlist?list=${playlistId}`,
      });
      setPlaylistResultCollapsed(false);
    } catch (playlistErr) {
      console.error("Playlist creation failed:", playlistErr);
      setPlaylistProgress((prev) => ({
        ...prev,
        status: "error",
      }));
      setPlaylistError(
        playlistErr instanceof Error
          ? playlistErr.message
          : "플레이리스트 생성에 실패했습니다."
      );
    } finally {
      setIsCreatingPlaylist(false);
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !isLoading) {
      handleCrawl();
    }
  };

  const handleCopyPlaylistLink = async () => {
    if (!playlistResult?.url) {
      return;
    }

    try {
      await navigator.clipboard.writeText(playlistResult.url);
      setIsLinkCopied(true);
      window.setTimeout(() => setIsLinkCopied(false), 2000);
    } catch (err) {
      try {
        const textArea = document.createElement("textarea");
        textArea.value = playlistResult.url;
        document.body.appendChild(textArea);
        textArea.select();
        document.execCommand("copy");
        document.body.removeChild(textArea);
        setIsLinkCopied(true);
        window.setTimeout(() => setIsLinkCopied(false), 2000);
      } catch (fallbackErr) {
        console.error("Failed to copy playlist link:", fallbackErr);
        alert("플레이리스트 링크를 복사하지 못했습니다. 직접 복사해주세요.");
      }
    }
  };

  const fetchUserProfile = async (token: string) => {
    try {
      const response = await fetch(
        "https://www.googleapis.com/oauth2/v3/userinfo",
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      if (!response.ok) {
        throw new Error("사용자 정보를 가져오지 못했습니다.");
      }

      const data = await response.json();
      setUserProfile({
        name: data.name || data.given_name || "Google 사용자",
        email: data.email || undefined,
        picture: data.picture || undefined,
      });
    } catch (profileError) {
      console.error("Failed to load Google profile", profileError);
      setUserProfile({
        name: "Google 사용자",
      });
    }
  };

  const handleLoginSuccess = (token: string) => {
    setAccessToken(token);
    void fetchUserProfile(token);
    if (songs.length > 0) {
      void fetchYouTubeLinks(songs, token);
    }
  };

  const handleLogout = () => {
    setAccessToken("");
    setUserProfile(null);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-purple-50 via-white to-pink-50">
      <div className="container mx-auto px-4 py-6 max-w-5xl">
        {/* Top Navigation */}
        <nav className="flex flex-wrap items-center justify-between gap-3 mb-10 rounded-2xl border border-purple-100/70 bg-white/70 px-5 py-4 shadow-sm backdrop-blur">
          <div className="flex items-center gap-3 min-w-0">
            <div className="inline-flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-purple-500 to-pink-500 text-white shadow-md">
              <Music className="h-6 w-6" />
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-900">Genie2YT</p>
              <p className="text-xs text-slate-500">Genie → YouTube 플레이리스트</p>
            </div>
          </div>
          <div className="flex items-center gap-3 ml-auto">
            {userProfile ? (
              <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-sm text-slate-800 shadow-[0_4px_14px_rgba(0,0,0,0.04)]">
                <div className="flex flex-col text-left leading-tight">
                  <span className="text-[11px] text-slate-500">Google 계정</span>
                  <span className="font-semibold text-slate-900">
                    {userProfile.name}
                  </span>
                  {userProfile.email && (
                    <span className="text-[11px] text-slate-500">
                      {userProfile.email}
                    </span>
                  )}
                </div>
                {userProfile.picture ? (
                  <img
                    src={userProfile.picture}
                    alt={userProfile.name}
                    className="h-6 w-6 rounded-full object-cover"
                  />
                ) : (
                  <CircleUserRound className="h-4 w-4" />
                )}
              </div>
            ) : null}
            <LoginButton
              onLoginSuccess={handleLoginSuccess}
              isLoggedIn={Boolean(accessToken)}
              userName={userProfile?.name}
              onLogout={handleLogout}
            />
          </div>
        </nav>

        {/* Main Card */}
        <div className="bg-white/90 rounded-2xl shadow-lg p-8 mb-10 border border-purple-100/70">
          <div className="space-y-6">
            <div className="space-y-2">
              <Label htmlFor="genie-url">음원 URL (지니/멜론)</Label>
              <div className="flex gap-2">
                <Input
                  id="genie-url"
                  type="text"
                  placeholder="https://www.genie.co.kr/... 또는 https://www.melon.com/..."
                  value={genieUrl}
                  onChange={(e) => setGenieUrl(e.target.value)}
                  onKeyPress={handleKeyPress}
                  disabled={isLoading}
                  className="flex-1"
                />
                <Button
                  onClick={handleCrawl}
                  disabled={isLoading}
                  className="gap-2 px-8"
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      크롤링 중...
                    </>
                  ) : (
                    <>
                      <Music className="w-4 h-4" />
                      크롤링
                    </>
                  )}
                </Button>
              </div>
              <p className="text-sm text-gray-500">
                예시: 플레이리스트, 앨범, 차트 등 공개 지니/멜론 페이지 URL을 입력할 수 있습니다.
              </p>
            </div>

            <div className="flex flex-col gap-3 rounded-xl border border-slate-100 bg-slate-50/60 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-semibold text-slate-800">
                  YouTube 계정 상태
                </p>
                <p className="text-xs text-slate-600">
                  상단 우측에서 로그인하면 영상 검색과 재생목록 생성이 활성화됩니다.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span
                  className={`rounded-full px-3 py-1 text-xs font-medium ${
                    accessToken
                      ? "bg-emerald-100 text-emerald-700"
                      : "bg-slate-200 text-slate-600"
                  }`}
                >
                  {accessToken
                    ? `${userProfile?.name ?? "로그인됨"}`
                    : "로그인 필요"}
                </span>
              </div>
            </div>

            {error && (
              <Alert variant="destructive">
                <AlertCircle className="w-4 h-4" />
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}

            {songs.length > 0 && (
              <div className="pt-6 border-t">
                <SongList songs={songs} />
              </div>
            )}

            {songs.length > 0 && unmatchedSongs.length > 0 && (
              <div className="mt-6 rounded-2xl border border-amber-200 bg-amber-50/70 p-4 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-amber-800">
                      미매칭 {unmatchedSongs.length}곡 보완
                    </p>
                    <p className="text-xs text-amber-700">
                      검색어를 다듬거나 유튜브 링크를 붙여넣어 직접 매칭할 수 있습니다.
                    </p>
                  </div>
                  {!accessToken && (
                    <span className="text-xs text-amber-700">
                      검색 기능을 사용하려면 Google 로그인이 필요합니다.
                    </span>
                  )}
                </div>

                <div className="space-y-3">
                  {unmatchedSongs.map(({ song, idx }) => (
                    <div
                      key={`${song.title}-${idx}`}
                      className="rounded-xl border border-amber-200 bg-white p-3 shadow-sm"
                    >
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 line-clamp-1">
                            {song.title}
                          </p>
                          <p className="text-xs text-slate-600 line-clamp-1">
                            {song.artist}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 text-xs text-slate-500">
                          <span className="rounded-full bg-amber-100 px-2 py-1 text-amber-700">
                            미매칭
                          </span>
                          <span className="hidden sm:inline">직접 검색/입력</span>
                        </div>
                      </div>
                      <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
                        <Input
                          value={
                            manualQueries[idx] ??
                            `${song.title} ${song.artist}`.trim()
                          }
                          onChange={(e) =>
                            handleManualQueryChange(idx, e.target.value)
                          }
                          placeholder="검색어 수정 또는 유튜브 링크 붙여넣기"
                          className="flex-1"
                        />
                        <Button
                          variant="secondary"
                          onClick={() => void handleManualMatch(idx)}
                          disabled={manualLoading[idx]}
                          className="sm:w-36 gap-2"
                        >
                          {manualLoading[idx] ? (
                            <>
                              <Loader2 className="w-4 h-4 animate-spin" />
                              매칭 중...
                            </>
                          ) : (
                            "매칭 시도"
                          )}
                        </Button>
                      </div>
                      {manualMatchStatus[idx] && (
                        <p className="mt-2 text-xs text-amber-700">
                          {manualMatchStatus[idx]}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {accessToken && songs.length > 0 && (
              <div className="mt-8 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-5 space-y-4">
                <div>
                  <p className="text-sm font-semibold text-emerald-700">
                    YouTube 플레이리스트 생성
                  </p>
                </div>

                <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
                  <div className="flex-1">
                    <Label htmlFor="youtube-playlist-title">
                      플레이리스트 제목
                    </Label>
                    <Input
                      id="youtube-playlist-title"
                      type="text"
                      value={playlistTitle}
                      onChange={(e) =>
                        handlePlaylistTitleChange(e.target.value)
                      }
                      placeholder="YouTube 플레이리스트 제목"
                      disabled={isCreatingPlaylist}
                    />
                  </div>
                  <Button
                    onClick={handleCreatePlaylist}
                    disabled={isCreatingPlaylist || !hasAllYouTubeLinks}
                    className="gap-2 md:w-60 md:self-end md:ml-4"
                  >
                    {isCreatingPlaylist ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        플레이리스트 생성 중...
                      </>
                    ) : (
                      <>
                        <Youtube className="w-4 h-4" />
                        재생목록 만들기
                      </>
                    )}
                  </Button>
                </div>
                {!hasAllYouTubeLinks && (
                  <p className="text-xs text-emerald-600">
                    곡별 YouTube 링크를 찾는 중입니다... 잠시 후 버튼이 활성화됩니다.
                  </p>
                )}

                {playlistError && (
                  <p className="text-sm text-red-600">{playlistError}</p>
                )}

                {showPlaylistProgress && (
                  <ProgressDisplay
                    current={playlistProgress.current}
                    total={playlistProgress.total}
                    currentSong={playlistProgress.currentSong}
                    status={playlistProgress.status}
                  />
                )}

                {playlistResult && (
                  <div className="flex flex-col gap-3 rounded-xl border border-emerald-200 bg-white p-4 text-sm text-slate-700">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="font-semibold text-slate-900">
                          {playlistResult.title} 플레이리스트가 생성되었습니다.
                        </p>
                        <p className="text-xs text-slate-500">
                          아래 버튼으로 YouTube에서 열거나 링크를 복사할 수 있습니다.
                        </p>
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setPlaylistResultCollapsed((prev) => !prev)}
                        className="text-slate-500 hover:text-slate-700"
                      >
                        {isPlaylistResultCollapsed ? "다시 보기" : "숨기기"}
                      </Button>
                    </div>
                    {!isPlaylistResultCollapsed && (
                      <div className="flex flex-col gap-3 md:flex-row md:flex-wrap">
                        <a
                          href={playlistResult.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex-1 rounded-lg px-4 py-3 text-center text-base font-semibold text-white shadow-lg transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:ring-offset-2"
                          style={{
                            background:
                              "linear-gradient(90deg, #ef4444 0%, #dc2626 50%, #b91c1c 100%)",
                          }}
                          onMouseEnter={(event) => {
                            (event.currentTarget as HTMLAnchorElement).style.opacity =
                              "0.92";
                          }}
                          onMouseLeave={(event) => {
                            (event.currentTarget as HTMLAnchorElement).style.opacity =
                              "1";
                          }}
                        >
                          <span className="flex items-center justify-center gap-2">
                            <Youtube className="w-5 h-5" />
                            YouTube에서 열기
                          </span>
                        </a>
                        <a
                          href={playlistResult.url.replace(
                            "www.youtube.com",
                            "music.youtube.com"
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex-1 rounded-lg px-4 py-3 text-center text-base font-semibold text-slate-800 shadow-sm transition border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2"
                        >
                          <span className="flex items-center justify-center gap-2">
                            <svg
                              aria-hidden="true"
                              viewBox="0 0 24 24"
                              className="h-5 w-5 text-emerald-700"
                              fill="currentColor"
                            >
                              <circle cx="12" cy="12" r="10" />
                              <path
                                fill="white"
                                d="M10 8.5v7l6-3.5-6-3.5z"
                              />
                            </svg>
                            YouTube Music에서 열기
                          </span>
                        </a>
                        <Button
                          variant="secondary"
                          onClick={handleCopyPlaylistLink}
                          className="flex-1 gap-2 bg-white text-slate-700 hover:bg-slate-50"
                        >
                          <Copy className="w-4 h-4" />
                          {isLinkCopied ? "링크 복사됨" : "링크 복사"}
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="mt-12 text-center text-sm text-gray-500">
          <p>지니뮤직의 공개 페이지만 크롤링할 수 있습니다.</p>
          <p className="mt-1">개인정보나 저작권을 존중하여 사용해주세요.</p>
        </div>
      </div>
    </div>
  );
}
