import { Progress } from "./ui/progress";
import { CheckCircle2, XCircle, Loader2, Disc3 } from "lucide-react";

interface ProgressDisplayProps {
  current: number;
  total: number;
  currentSong?: string;
  currentAlbumImage?: string;
  status: 'parsing' | 'creating' | 'adding' | 'completed' | 'error';
}

export function ProgressDisplay({
  current,
  total,
  currentSong,
  currentAlbumImage,
  status,
}: ProgressDisplayProps) {
  const percentage = total > 0 ? Math.round((current / total) * 100) : 0;

  const getStatusText = () => {
    switch (status) {
      case 'parsing':
        return '지니뮤직 플레이리스트 분석 중...';
      case 'creating':
        return 'YouTube 플레이리스트 생성 중...';
      case 'adding':
        return '곡 추가 중...';
      case 'completed':
        return '변환 완료!';
      case 'error':
        return '오류 발생';
      default:
        return '준비 중...';
    }
  };

  const getStatusIcon = () => {
    switch (status) {
      case 'completed':
        return <CheckCircle2 className="w-6 h-6 text-green-500" />;
      case 'error':
        return <XCircle className="w-6 h-6 text-red-500" />;
      default:
        return <Loader2 className="w-6 h-6 text-blue-500 animate-spin" />;
    }
  };

  return (
    <div className="space-y-4 p-6 bg-white rounded-lg border">
      <div className="flex items-center gap-3">
        {getStatusIcon()}
        <div className="flex-1">
          <p className="text-sm text-gray-600">{getStatusText()}</p>
          {currentSong && status === 'adding' && (
            <div className="mt-2 flex items-center gap-3 text-xs text-gray-600">
              {currentAlbumImage ? (
                <img
                  src={currentAlbumImage}
                  alt={currentSong}
                  className="h-10 w-10 flex-shrink-0 rounded object-cover border border-gray-100"
                />
              ) : (
                <div className="h-10 w-10 flex items-center justify-center rounded bg-gray-100 text-gray-400">
                  <Disc3 className="h-5 w-5" />
                </div>
              )}
              <div className="min-w-0">
                <p className="truncate font-medium text-gray-700">{currentSong}</p>
                <p className="text-[11px] text-gray-500">YouTube에 추가 중</p>
              </div>
            </div>
          )}
        </div>
      </div>

      {total > 0 && (
        <>
          <Progress value={percentage} className="h-2" />
          <div className="flex justify-between text-sm text-gray-600">
            <span>
              {current} / {total} 곡
            </span>
            <span>{percentage}%</span>
          </div>
        </>
      )}
    </div>
  );
}
