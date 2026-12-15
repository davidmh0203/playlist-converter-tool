import { useState } from 'react';
import { Button } from './ui/button';
import { CheckCircle2, XCircle, RotateCw, ExternalLink } from 'lucide-react';
import { Alert, AlertDescription } from './ui/alert';

export interface SongResult {
  title: string;
  artist: string;
  status: 'success' | 'error';
  errorMessage?: string;
  videoId?: string;
}

interface ResultsLogProps {
  results: SongResult[];
  playlistId?: string;
  onRetry: (songs: Array<{ title: string; artist: string }>) => void;
  isRetrying: boolean;
}

export function ResultsLog({ results, playlistId, onRetry, isRetrying }: ResultsLogProps) {
  const [showErrors, setShowErrors] = useState(true);

  const successCount = results.filter((r) => r.status === 'success').length;
  const errorCount = results.filter((r) => r.status === 'error').length;
  const failedSongs = results
    .filter((r) => r.status === 'error')
    .map((r) => ({ title: r.title, artist: r.artist }));

  const handleRetry = () => {
    onRetry(failedSongs);
  };

  if (results.length === 0) {
    return null;
  }

  return (
    <div className="space-y-4">
      {/* Summary */}
      <div className="grid grid-cols-2 gap-4">
        <div className="p-4 bg-green-50 rounded-lg border border-green-200">
          <div className="flex items-center gap-2 text-green-700">
            <CheckCircle2 className="w-5 h-5" />
            <span>성공</span>
          </div>
          <p className="text-2xl mt-1">{successCount}</p>
        </div>
        <div className="p-4 bg-red-50 rounded-lg border border-red-200">
          <div className="flex items-center gap-2 text-red-700">
            <XCircle className="w-5 h-5" />
            <span>실패</span>
          </div>
          <p className="text-2xl mt-1">{errorCount}</p>
        </div>
      </div>

      {/* Playlist Link */}
      {playlistId && (
        <Alert>
          <AlertDescription className="flex items-center justify-between">
            <span>플레이리스트가 생성되었습니다!</span>
            <Button
              variant="outline"
              size="sm"
              asChild
            >
              <a
                href={`https://music.youtube.com/playlist?list=${playlistId}`}
                target="_blank"
                rel="noopener noreferrer"
                className="gap-2"
              >
                YouTube에서 보기
                <ExternalLink className="w-4 h-4" />
              </a>
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {/* Retry Button */}
      {errorCount > 0 && (
        <Button
          onClick={handleRetry}
          disabled={isRetrying}
          variant="outline"
          className="w-full gap-2"
        >
          {isRetrying ? (
            <>
              <RotateCw className="w-4 h-4 animate-spin" />
              재시도 중...
            </>
          ) : (
            <>
              <RotateCw className="w-4 h-4" />
              실패한 {errorCount}개 곡 재시도
            </>
          )}
        </Button>
      )}

      {/* Toggle */}
      <div className="flex justify-between items-center">
        <h3>변환 로그</h3>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setShowErrors(!showErrors)}
        >
          {showErrors ? '모두 보기' : '실패만 보기'}
        </Button>
      </div>

      {/* Results List */}
      <div className="space-y-2 max-h-96 overflow-y-auto">
        {results
          .filter((r) => (showErrors ? r.status === 'error' : true))
          .map((result, index) => (
            <div
              key={index}
              className={`p-3 rounded-lg border ${
                result.status === 'success'
                  ? 'bg-green-50 border-green-200'
                  : 'bg-red-50 border-red-200'
              }`}
            >
              <div className="flex items-start gap-2">
                {result.status === 'success' ? (
                  <CheckCircle2 className="w-5 h-5 text-green-600 flex-shrink-0 mt-0.5" />
                ) : (
                  <XCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
                )}
                <div className="flex-1 min-w-0">
                  <p className="truncate">
                    {result.title} - {result.artist}
                  </p>
                  {result.status === 'error' && result.errorMessage && (
                    <p className="text-xs text-red-600 mt-1">
                      {result.errorMessage}
                    </p>
                  )}
                </div>
              </div>
            </div>
          ))}
      </div>
    </div>
  );
}
