import { Music2, Copy, CheckCircle, Disc3, Youtube } from "lucide-react";
import { Button } from "./ui/button";
import { ImageWithFallback } from "./figma/ImageWithFallback";
import { useState } from "react";
import { Badge } from "./ui/badge";

interface Song {
  title: string;
  artist: string;
  album?: string;
  albumImage?: string;
  youtubeUrl?: string;
}

interface SongListProps {
  songs: Song[];
}

export function SongList({ songs }: SongListProps) {
  const [copied, setCopied] = useState(false);

  const handleCopyList = async () => {
    const text = songs
      .map((song, i) => `${i + 1}. ${song.title} - ${song.artist}${song.album ? ` (${song.album})` : ''}`)
      .join('\n');
    
    try {
      // Try modern clipboard API first
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      } else {
        // Fallback method for older browsers or when clipboard API is blocked
        fallbackCopyToClipboard(text);
      }
    } catch (err) {
      // If modern API fails, use fallback
      console.log('Clipboard API failed, using fallback:', err);
      fallbackCopyToClipboard(text);
    }
  };

  const fallbackCopyToClipboard = (text: string) => {
    const textArea = document.createElement('textarea');
    textArea.value = text;
    textArea.style.position = 'fixed';
    textArea.style.left = '-999999px';
    textArea.style.top = '-999999px';
    document.body.appendChild(textArea);
    textArea.focus();
    textArea.select();
    
    try {
      const successful = document.execCommand('copy');
      if (successful) {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }
    } catch (err) {
      console.error('Fallback copy failed:', err);
    } finally {
      document.body.removeChild(textArea);
    }
  };

  if (songs.length === 0) {
    return null;
  }

  const hasAlbumInfo = songs.some(s => s.album || s.albumImage);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Music2 className="w-5 h-5 text-purple-600" />
          <h3>곡 목록 ({songs.length}곡)</h3>
        </div>
        <Button
          onClick={handleCopyList}
          variant="outline"
          size="sm"
          className="gap-2"
        >
          {copied ? (
            <>
              <CheckCircle className="w-4 h-4" />
              복사됨
            </>
          ) : (
            <>
              <Copy className="w-4 h-4" />
              목록 복사
            </>
          )}
        </Button>
      </div>

      <div className="border rounded-lg overflow-hidden">
        <div className="max-h-[600px] overflow-y-auto">
          <table className="w-full">
            <thead className="bg-gray-50 sticky top-0 z-10">
              <tr className="border-b">
                <th className="text-left p-3 w-12">#</th>
                {hasAlbumInfo && <th className="text-left p-3 w-16">앨범</th>}
                <th className="text-left p-3">곡명</th>
                <th className="text-left p-3">아티스트</th>
                {hasAlbumInfo && <th className="text-left p-3">앨범명</th>}
                <th className="text-left p-3 w-28">상태</th>
                <th className="text-left p-3 w-16">링크</th>
              </tr>
            </thead>
            <tbody>
              {songs.map((song, index) => (
                <tr key={index} className="border-b hover:bg-gray-50 transition-colors">
                  <td className="p-3 text-gray-500">{index + 1}</td>
                  {hasAlbumInfo && (
                    <td className="p-3">
                      {song.albumImage ? (
                        <ImageWithFallback
                          src={song.albumImage}
                          alt={song.album || song.title}
                          className="w-12 h-12 rounded object-cover"
                        />
                      ) : (
                        <div className="w-12 h-12 rounded bg-gray-100 flex items-center justify-center">
                          <Disc3 className="w-6 h-6 text-gray-400" />
                        </div>
                      )}
                    </td>
                  )}
                  <td className="p-3">
                    <p className="line-clamp-2">{song.title}</p>
                  </td>
                  <td className="p-3 text-gray-600">
                    <p className="line-clamp-1">{song.artist}</p>
                  </td>
                  {hasAlbumInfo && (
                    <td className="p-3 text-gray-500">
                      <p className="line-clamp-1">{song.album || '-'}</p>
                    </td>
                  )}
                  <td className="p-3">
                    {song.youtubeUrl ? (
                      <Badge className="bg-emerald-100 text-emerald-700 hover:bg-emerald-100">
                        매칭 완료
                      </Badge>
                    ) : (
                      <Badge
                        variant="outline"
                        className="border-amber-300 text-amber-700 bg-amber-50"
                      >
                        미매칭
                      </Badge>
                    )}
                  </td>
                  <td className="p-3">
                    {song.youtubeUrl ? (
                      <a
                        href={song.youtubeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center w-8 h-8 rounded-full hover:bg-red-50 transition-colors group"
                        title="YouTube에서 보기"
                      >
                        <Youtube className="w-5 h-5 text-red-600 group-hover:text-red-700" />
                      </a>
                    ) : (
                      <div className="w-8 h-8 flex items-center justify-center">
                        <Youtube className="w-5 h-5 text-gray-300" />
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
