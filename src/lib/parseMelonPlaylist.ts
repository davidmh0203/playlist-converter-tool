type ParsedSong = {
  title: string;
  artist: string;
  album?: string;
  albumImage?: string;
};

const htmlEntityMap: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
};

const decodeHtml = (value: string) =>
  value.replace(/(&amp;|&lt;|&gt;|&quot;|&#39;)/g, (entity) => htmlEntityMap[entity] ?? entity);

/**
 * Parses Melon HTML markup and extracts playlist/album/chart entries.
 */
export const parseMelonPlaylist = (html: string): ParsedSong[] => {
  const songs: ParsedSong[] = [];

  try {
    // Try JSON blobs first (Melon sometimes embeds list data)
    const jsonPatterns = [
      /SongChart\s*=\s*(\{[\s\S]*?\});/s,
      /songList\s*=\s*(\[[\s\S]*?\]);/s,
      /"songList"\s*:\s*(\[[\s\S]*?\])/s,
    ];

    for (const pattern of jsonPatterns) {
      const match = html.match(pattern);
      if (match) {
        try {
          const data = JSON.parse(match[1]);
          const list = Array.isArray(data) ? data : Array.isArray(data?.SONGLIST) ? data.SONGLIST : null;
          if (list && list.length > 0) {
            return list
              .map((song: Record<string, string>) => ({
                title: song.SONGNAME || song.songName || song.songNameOrg || song.title,
                artist: song.ARTISTNAME || song.artistName || song.artist,
                album: song.ALBUMNAME || song.albumName || song.album,
                albumImage:
                  song.ALBUMIMG || song.albumImg || song.albumImage || song.ALBUMIMGURL || song.albumImgUrl,
              }))
              .filter((s: ParsedSong) => s.title && s.artist)
              .map((s: ParsedSong) => ({
                ...s,
                title: decodeHtml(s.title),
                artist: decodeHtml(s.artist),
                album: s.album ? decodeHtml(s.album) : undefined,
                albumImage: s.albumImage,
              }));
          }
        } catch {
          // ignore and fall back to DOM parsing
        }
      }
    }

    const rowPattern = /<tr[^>]+class="[^"]*lst[^"]*"[^>]*>([\s\S]*?)<\/tr>/gi;
    const rows = html.match(rowPattern);

    if (rows) {
      for (const row of rows) {
        const findText = (pattern: RegExp): string => {
          const match = row.match(pattern);
          return match?.[1]?.trim() || "";
        };

        const title =
          findText(/<div[^>]*class="[^"]*ellipsis[^"]*rank01[^"]*"[^>]*>[\s\S]*?<a[^>]*>([^<]+)<\/a>/i) ||
          findText(/<span[^>]*class="[^"]*songname[^"]*"[^>]*>([^<]+)<\/span>/i);

        const artist =
          findText(/<div[^>]*class="[^"]*ellipsis[^"]*rank02[^"]*"[^>]*>[\s\S]*?<a[^>]*>([^<]+)<\/a>/i) ||
          findText(/<span[^>]*class="[^"]*artist[^"]*"[^>]*>([^<]+)<\/span>/i);

        const album = findText(
          /<div[^>]*class="[^"]*ellipsis[^"]*rank03[^"]*"[^>]*>[\s\S]*?<a[^>]*>([^<]+)<\/a>/i
        );

        let albumImage =
          findText(/<img[^>]*src="([^"]+)"[^>]*class="[^"]*image[^"]*"[^>]*>/i) ||
          findText(/<img[^>]*src="([^"]+)"[^>]*>/i);

        if (albumImage) {
          if (albumImage.startsWith("//")) {
            albumImage = "https:" + albumImage;
          } else if (albumImage.startsWith("/")) {
            albumImage = "https://www.melon.com" + albumImage;
          }
        }

        if (title && artist) {
          songs.push({
            title: decodeHtml(title),
            artist: decodeHtml(artist),
            album: album ? decodeHtml(album) : undefined,
            albumImage: albumImage || undefined,
          });
        }
      }
    }
  } catch (error) {
    console.log(`Error in parseMelonPlaylist: ${error}`);
  }

  return songs;
};

export type { ParsedSong };
