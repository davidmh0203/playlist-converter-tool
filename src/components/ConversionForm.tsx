import { useState } from 'react';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Music2, ArrowRight, Loader2 } from 'lucide-react';
import { Alert, AlertDescription } from './ui/alert';

interface ConversionFormProps {
  onConvert: (url: string, playlistTitle: string) => void;
  isConverting: boolean;
}

export function ConversionForm({ onConvert, isConverting }: ConversionFormProps) {
  const [genieUrl, setGenieUrl] = useState('');
  const [playlistTitle, setPlaylistTitle] = useState('');
  const [error, setError] = useState('');

  const validateUrl = (url: string): boolean => {
    return url.includes('genie.co.kr') && url.includes('playlist');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!genieUrl) {
      setError('지니뮤직 플레이리스트 URL을 입력해주세요.');
      return;
    }

    if (!validateUrl(genieUrl)) {
      setError('올바른 지니뮤직 플레이리스트 URL을 입력해주세요. (예: https://www.genie.co.kr/playlist/...)');
      return;
    }

    if (!playlistTitle.trim()) {
      setError('YouTube 플레이리스트 제목을 입력해주세요.');
      return;
    }

    onConvert(genieUrl, playlistTitle);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="space-y-2">
        <Label htmlFor="genie-url">지니뮤직 플레이리스트 URL</Label>
        <Input
          id="genie-url"
          type="text"
          placeholder="https://www.genie.co.kr/playlist/..."
          value={genieUrl}
          onChange={(e) => setGenieUrl(e.target.value)}
          disabled={isConverting}
        />
        <p className="text-sm text-gray-500">
          지니뮤직 플레이리스트 페이지의 URL을 복사하여 붙여넣기 하세요.
        </p>
      </div>

      <div className="space-y-2">
        <Label htmlFor="playlist-title">YouTube 플레이리스트 제목</Label>
        <Input
          id="playlist-title"
          type="text"
          placeholder="내가 좋아하는 K-POP"
          value={playlistTitle}
          onChange={(e) => setPlaylistTitle(e.target.value)}
          disabled={isConverting}
        />
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <Button
        type="submit"
        disabled={isConverting}
        className="w-full gap-2"
        size="lg"
      >
        {isConverting ? (
          <>
            <Loader2 className="w-5 h-5 animate-spin" />
            변환 중...
          </>
        ) : (
          <>
            <Music2 className="w-5 h-5" />
            YouTube로 변환하기
            <ArrowRight className="w-5 h-5" />
          </>
        )}
      </Button>
    </form>
  );
}
