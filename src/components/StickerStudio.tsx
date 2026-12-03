import {
  CheckCircle2,
  Download,
  Film,
  FlaskConical,
  Link2,
  Loader2,
  Pause,
  Play,
  Send,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type {
  BotConfig,
  BotStateSnapshot,
  SelfTestResponse,
  StudioConvertResponse,
} from '../types/bot.ts';

interface StickerStudioProps {
  botState: BotStateSnapshot;
  onSaveConfig: (next: Partial<BotConfig>) => Promise<void>;
}

type StudioSourceMode = 'file' | 'url';

export function StickerStudio({ botState, onSaveConfig }: StickerStudioProps) {
  const [sourceMode, setSourceMode] = useState<StudioSourceMode>('file');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [socialUrl, setSocialUrl] = useState('');
  const [packName, setPackName] = useState(botState.config.packName);
  const [authorName, setAuthorName] = useState(botState.config.authorName);
  const [maxDurationSec, setMaxDurationSec] = useState<number>(botState.config.maxDurationSec || 10);
  const [cropSquare, setCropSquare] = useState<boolean>(botState.config.cropSquare);
  const [extractAudio, setExtractAudio] = useState<boolean>(true);
  const [converting, setConverting] = useState(false);
  const [selfTesting, setSelfTesting] = useState(false);
  const [selfTestInfo, setSelfTestInfo] = useState<SelfTestResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<StudioConvertResponse | null>(null);

  const [isPlayingSync, setIsPlayingSync] = useState(false);
  const [sendTargetPhone, setSendTargetPhone] = useState('55');
  const [sendingToWa, setSendingToWa] = useState(false);
  const [sendFeedback, setSendFeedback] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setPackName(botState.config.packName);
    setAuthorName(botState.config.authorName);
    setCropSquare(botState.config.cropSquare);
  }, [botState.config.packName, botState.config.authorName, botState.config.cropSquare]);

  useEffect(() => {
    const audioEl = audioRef.current;
    if (!audioEl) return;
    const onEnded = () => setIsPlayingSync(false);
    audioEl.addEventListener('ended', onEnded);
    return () => {
      audioEl.removeEventListener('ended', onEnded);
    };
  }, [result]);

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] || null;
    setSelectedFile(file);
    setErrorMsg(null);
    setSendFeedback(null);
  }

  async function syncPackAuthorIfChanged() {
    const trimmedPack = packName.trim() || 'FigZap Studio';
    const trimmedAuthor = authorName.trim() || 'Bot Figurinhas';
    if (
      trimmedPack !== botState.config.packName ||
      trimmedAuthor !== botState.config.authorName
    ) {
      await onSaveConfig({ packName: trimmedPack, authorName: trimmedAuthor });
    }
    return { trimmedPack, trimmedAuthor };
  }

  async function handleConvert(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSendFeedback(null);
    setSelfTestInfo(null);
    setIsPlayingSync(false);

    if (sourceMode === 'file' && !selectedFile) {
      setErrorMsg('Selecione um vídeo (até 10s) ou imagem para converter.');
      return;
    }
    if (sourceMode === 'url' && !socialUrl.trim()) {
      setErrorMsg('Cole um link público do TikTok, Instagram ou Twitter/X.');
      return;
    }

    setConverting(true);
    try {
      const { trimmedPack, trimmedAuthor } = await syncPackAuthorIfChanged();

      if (sourceMode === 'file' && selectedFile) {
        const formData = new FormData();
        formData.append('file', selectedFile);
        formData.append('maxDurationSec', String(maxDurationSec));
        formData.append('cropSquare', String(cropSquare));
        formData.append('extractAudio', String(extractAudio));
        formData.append('packName', trimmedPack);
        formData.append('authorName', trimmedAuthor);

        const resp = await fetch('/api/studio/convert', {
          method: 'POST',
          body: formData,
        });
        const data = (await resp.json()) as StudioConvertResponse & { error?: string };
        if (!resp.ok) {
          throw new Error(data.error || 'Erro ao processar arquivo no FFmpeg.');
        }
        setResult(data);
      } else {
        const resp = await fetch('/api/studio/convert-url', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            url: socialUrl.trim(),
            maxDurationSec,
            cropSquare,
            extractAudio,
            packName: trimmedPack,
            authorName: trimmedAuthor,
          }),
        });
        const data = (await resp.json()) as StudioConvertResponse & { error?: string };
        if (!resp.ok) {
          throw new Error(data.error || 'Erro ao baixar e converter link social.');
        }
        setResult(data);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Falha na conversão.');
    } finally {
      setConverting(false);
    }
  }

  async function handleRunSelfTest() {
    setSelfTesting(true);
    setErrorMsg(null);
    setSendFeedback(null);
    setSelfTestInfo(null);
    setIsPlayingSync(false);

    try {
      await syncPackAuthorIfChanged();
      const resp = await fetch('/api/studio/selftest', { method: 'POST' });
      const data = (await resp.json()) as SelfTestResponse & { error?: string };
      if (!resp.ok) {
        throw new Error(data.error || 'Falha no autoteste do motor.');
      }
      setSelfTestInfo(data);
      setResult({
        previewId: data.previewId,
        webpUrl: data.webpUrl,
        oggUrl: data.oggUrl,
        mp3Url: data.mp3Url,
        mediaType: 'video',
        platform: 'studio',
        packName: data.packName,
        authorName: data.authorName,
        durationSec: data.durationSec,
        hasAudio: data.hasAudio,
        webpSizeKb: data.webpSizeKb,
        audioSizeKb: data.audioSizeKb,
        sourceTitle: 'Autoteste sintético 10s (vídeo + áudio 440Hz)',
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao executar autoteste.');
    } finally {
      setSelfTesting(false);
    }
  }

  function togglePlayAudio() {
    const audioEl = audioRef.current;
    if (!audioEl) return;
    if (isPlayingSync) {
      audioEl.pause();
      audioEl.currentTime = 0;
      setIsPlayingSync(false);
    } else {
      audioEl.currentTime = 0;
      setIsPlayingSync(true);
      void audioEl.play().catch(() => {
        setIsPlayingSync(false);
      });
    }
  }

  async function handleSendTestToWhatsApp(e: React.FormEvent) {
    e.preventDefault();
    if (!result) return;
    setSendingToWa(true);
    setSendFeedback(null);
    setErrorMsg(null);

    try {
      const resp = await fetch('/api/studio/send-test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          previewId: result.previewId,
          phoneNumber: sendTargetPhone,
          durationSec: result.durationSec,
        }),
      });
      const data = (await resp.json()) as { ok?: boolean; error?: string };
      if (!resp.ok) {
        throw new Error(data.error || 'Falha ao enviar para o WhatsApp.');
      }
      setSendFeedback('Figurinha com áudio embutido enviada no WhatsApp!');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao enviar teste.');
    } finally {
      setSendingToWa(false);
    }
  }

  const audioSrc = result?.mp3Url || result?.oggUrl || null;
  const platformLabel =
    result?.platform === 'tiktok'
      ? 'TikTok'
      : result?.platform === 'instagram'
        ? 'Instagram'
        : result?.platform === 'twitter'
          ? 'Twitter / X'
          : 'Arquivo / Vídeo';

  return (
    <div className="space-y-5 sm:space-y-8">
      <div className="flex flex-col gap-3 sm:gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900">
            Estúdio de Figurinha com Áudio
          </h1>
          <p className="mt-1 text-sm text-slate-600 max-w-2xl">
            Converta vídeos normais de até 10 segundos, fotos ou links do TikTok, Instagram e Twitter (X) em figurinha WebP com áudio Opus e assinatura de Pacote e Autor.
          </p>
        </div>

        <button
          type="button"
          onClick={handleRunSelfTest}
          disabled={selfTesting || converting}
          className="inline-flex min-h-[44px] sm:min-h-0 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer w-full sm:w-auto"
        >
          {selfTesting ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Testando motor...
            </>
          ) : (
            <>
              <FlaskConical className="h-3.5 w-3.5 text-emerald-700" />
              Executar autoteste 10s
            </>
          )}
        </button>
      </div>

      {selfTestInfo && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" />
          <span>
            Autoteste aprovado em <strong className="font-mono">{selfTestInfo.elapsedMs}ms</strong>:
            vídeo de {selfTestInfo.durationSec}s gerado com WebP de{' '}
            <strong className="font-mono">{selfTestInfo.webpSizeKb} KB</strong>, áudio Opus de{' '}
            <strong className="font-mono">{selfTestInfo.audioSizeKb} KB</strong> e EXIF ({selfTestInfo.packName} · {selfTestInfo.authorName}){' '}
            {selfTestInfo.exifVerified ? 'verificado' : 'injetado'}.
          </span>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {errorMsg}
        </div>
      )}

      {sendFeedback && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {sendFeedback}
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 sm:gap-6 lg:grid-cols-12 items-stretch">
        {/* Left: Input + Pack/Author + Options */}
        <form
          onSubmit={handleConvert}
          className="lg:col-span-5 flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 sm:p-6 space-y-5 sm:space-y-6"
        >
          <div className="space-y-5">
            {/* Source Mode Switch */}
            <div>
              <span className="block text-xs font-semibold text-slate-700 mb-2">
                1. Origem da mídia
              </span>
              <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => {
                    setSourceMode('file');
                    setErrorMsg(null);
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-md py-2 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    sourceMode === 'file'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Upload className="h-3.5 w-3.5" />
                  Vídeo / Imagem
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSourceMode('url');
                    setErrorMsg(null);
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-md py-2 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    sourceMode === 'url'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Link2 className="h-3.5 w-3.5" />
                  TikTok / IG / X
                </button>
              </div>
            </div>

            {sourceMode === 'file' ? (
              <div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="video/mp4,video/webm,video/quicktime,image/png,image/jpeg,image/webp,image/gif"
                  onChange={handleFileChange}
                  className="sr-only"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex w-full flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-7 text-center hover:border-emerald-600 hover:bg-emerald-50/40 transition-colors cursor-pointer"
                >
                  <Upload className="h-6 w-6 text-slate-500" />
                  {selectedFile ? (
                    <div className="space-y-0.5">
                      <p className="text-sm font-medium text-slate-900 break-all">
                        {selectedFile.name}
                      </p>
                      <p className="font-mono text-xs text-slate-500 tabular-nums">
                        {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-1">
                      <p className="text-sm font-medium text-slate-700">
                        Clique para escolher um vídeo MP4 / WebM / MOV ou foto
                      </p>
                      <p className="text-xs text-slate-500">
                        Vídeos de até 10 segundos com áudio (máx. 40 MB)
                      </p>
                    </div>
                  )}
                </button>
              </div>
            ) : (
              <div>
                <label htmlFor="social-url-input" className="block text-xs font-medium text-slate-700">
                  Link do TikTok, Instagram ou Twitter / X
                </label>
                <input
                  id="social-url-input"
                  type="url"
                  value={socialUrl}
                  onChange={(e) => setSocialUrl(e.target.value)}
                  placeholder="https://vm.tiktok.com/... ou https://x.com/..."
                  className="mt-1.5 w-full min-h-[44px] sm:min-h-0 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-base sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-700 focus:outline-none"
                />
                <p className="mt-1.5 text-xs text-slate-500">
                  O vídeo público é baixado no servidor e convertido em figurinha animada com áudio.
                </p>
              </div>
            )}

            {/* Pack Name & Author EXIF */}
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="studio-pack" className="block text-xs font-medium text-slate-700">
                  Nome do pacote
                </label>
                <input
                  id="studio-pack"
                  type="text"
                  maxLength={40}
                  value={packName}
                  onChange={(e) => setPackName(e.target.value)}
                  className="mt-1 w-full min-h-[44px] sm:min-h-0 rounded-lg border border-slate-300 px-3 py-2 text-base sm:text-sm text-slate-900 focus:border-emerald-700 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="studio-author" className="block text-xs font-medium text-slate-700">
                  Autor
                </label>
                <input
                  id="studio-author"
                  type="text"
                  maxLength={40}
                  value={authorName}
                  onChange={(e) => setAuthorName(e.target.value)}
                  className="mt-1 w-full min-h-[44px] sm:min-h-0 rounded-lg border border-slate-300 px-3 py-2 text-base sm:text-sm text-slate-900 focus:border-emerald-700 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs font-medium text-slate-700">
                <span>Duração máxima do corte</span>
                <span className="font-mono tabular-nums text-slate-900">{maxDurationSec}s</span>
              </div>
              <div className="mt-2 grid grid-cols-4 gap-1.5 rounded-lg bg-slate-100 p-1">
                {[4, 6, 8, 10].map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => setMaxDurationSec(sec)}
                    className={`rounded-md py-1.5 font-mono text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      maxDurationSec === sec
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {sec} seg
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-3 border-t border-slate-200 pt-4">
              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <span className="text-sm text-slate-700">Extrair áudio sincronizado (Opus)</span>
                <input
                  type="checkbox"
                  checked={extractAudio}
                  onChange={(e) => setExtractAudio(e.target.checked)}
                  className="h-4 w-4 accent-emerald-700 rounded cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <span className="text-sm text-slate-700">Zoom para preencher quadrado 1:1 (sem bordas pretas)</span>
                <input
                  type="checkbox"
                  checked={cropSquare}
                  onChange={(e) => setCropSquare(e.target.checked)}
                  className="h-4 w-4 accent-emerald-700 rounded cursor-pointer"
                />
              </label>
            </div>
          </div>

          <button
            type="submit"
            disabled={
              converting ||
              selfTesting ||
              (sourceMode === 'file' ? !selectedFile : !socialUrl.trim())
            }
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 py-3 text-sm font-medium text-white hover:bg-emerald-800 transition-colors disabled:opacity-50 cursor-pointer"
          >
            {converting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                {sourceMode === 'url' ? 'Baixando e convertendo...' : 'Convertendo WebP e Áudio...'}
              </>
            ) : (
              <>
                <Film className="h-4 w-4" />
                Converter para Figurinha com Áudio
              </>
            )}
          </button>
        </form>

        {/* Right: Preview + Pack/Author + Synced Audio Player + Send Test */}
        <section className="lg:col-span-7 flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
          {result ? (
            <div className="space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
                <div className="space-y-1">
                  <h2 className="text-base font-semibold text-slate-900">
                    Figurinha pronta para WhatsApp
                  </h2>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                    <span>Origem: {platformLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span>Pacote: <strong className="text-slate-900">{result.packName}</strong></span>
                    <span aria-hidden="true">·</span>
                    <span>Autor: <strong className="text-slate-900">{result.authorName}</strong></span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 font-mono tabular-nums">
                    <span>WebP: {result.webpSizeKb} KB</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {result.hasAudio
                        ? `Áudio Opus: ${result.audioSizeKb} KB`
                        : 'Sem faixa de áudio'}
                    </span>
                    {result.durationSec > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>Duração: {result.durationSec}s</span>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <a
                    href={result.webpUrl}
                    download={`figurinha_${result.previewId}.webp`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Baixar .webp
                  </a>
                  {result.oggUrl && (
                    <a
                      href={result.oggUrl}
                      download={`audio_${result.previewId}.ogg`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Baixar .ogg
                    </a>
                  )}
                </div>
              </div>

              <div className="grid gap-6 sm:grid-cols-2 items-center">
                {/* Animated WebP Sticker Canvas */}
                <div
                  className={`flex aspect-square items-center justify-center rounded-xl border p-4 transition-colors ${
                    isPlayingSync
                      ? 'border-emerald-600 bg-emerald-50/30'
                      : 'border-slate-200 bg-[linear-gradient(45deg,#f1f5f9_25%,transparent_25%,transparent_75%,#f1f5f9_75%,#f1f5f9),linear-gradient(45deg,#f1f5f9_25%,transparent_25%,transparent_75%,#f1f5f9_75%,#f1f5f9)] bg-[length:20px_20px] bg-[position:0_0,10px_10px]'
                  }`}
                >
                  <img
                    src={result.webpUrl}
                    alt="Prévia da figurinha animada"
                    className="max-h-56 max-w-56 object-contain"
                  />
                </div>

                {/* Audio track controls */}
                <div className="space-y-4">
                  {audioSrc ? (
                    <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
                      <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                        <Volume2 className="h-4 w-4 text-emerald-700" />
                        <span>Áudio embutido na figurinha</span>
                      </div>
                      <p className="text-xs text-slate-600">
                        Reproduza abaixo para conferir o som que vai integrado dentro da própria figurinha no WhatsApp.
                      </p>
                      <button
                        type="button"
                        onClick={togglePlayAudio}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 transition-colors cursor-pointer"
                      >
                        {isPlayingSync ? (
                          <>
                            <Pause className="h-3.5 w-3.5" />
                            Parar reprodução
                          </>
                        ) : (
                          <>
                            <Play className="h-3.5 w-3.5" />
                            Tocar figurinha + áudio
                          </>
                        )}
                      </button>
                      <audio ref={audioRef} src={audioSrc} controls className="w-full h-9" />
                    </div>
                  ) : (
                    <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-4">
                      <div className="flex items-center gap-2 text-sm font-medium text-slate-700">
                        <VolumeX className="h-4 w-4 text-slate-500" />
                        <span>Sem faixa de áudio</span>
                      </div>
                      <p className="text-xs text-slate-500">
                        O arquivo enviado não possui trilha de áudio ou a extração foi desativada.
                      </p>
                    </div>
                  )}

                  {/* Send straight to WhatsApp if connected */}
                  <form
                    onSubmit={handleSendTestToWhatsApp}
                    className="space-y-2 rounded-lg border border-slate-200 bg-white p-4"
                  >
                    <label
                      htmlFor="studio-target-phone"
                      className="block text-xs font-semibold text-slate-800"
                    >
                      Enviar teste direto pelo bot
                    </label>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        id="studio-target-phone"
                        type="tel"
                        inputMode="numeric"
                        value={sendTargetPhone}
                        onChange={(e) => setSendTargetPhone(e.target.value)}
                        placeholder="5511999999999"
                        className="w-full min-h-[44px] sm:min-h-0 rounded-lg border border-slate-300 px-3 py-2 font-mono text-base sm:text-xs text-slate-900 focus:border-emerald-700 focus:outline-none tabular-nums"
                      />
                      <button
                        type="submit"
                        disabled={sendingToWa || botState.status !== 'connected'}
                        className="inline-flex min-h-[44px] sm:min-h-0 items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-800 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer w-full sm:w-auto"
                      >
                        {sendingToWa ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Send className="h-3.5 w-3.5" />
                        )}
                        Enviar
                      </button>
                    </div>
                    {botState.status !== 'connected' && (
                      <p className="text-xs text-slate-500">
                        Conecte o WhatsApp na aba Conexão para enviar direto do painel.
                      </p>
                    )}
                  </form>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex h-full min-h-[340px] flex-col items-center justify-center text-center px-6">
              <Film className="h-10 w-10 text-slate-300" />
              <h2 className="mt-3 text-base font-semibold text-slate-900">
                Pronto para testar vídeo, TikTok, Instagram ou Twitter/X
              </h2>
              <p className="mt-1 max-w-md text-sm text-slate-500">
                Envie um vídeo, cole um link do TikTok, Instagram / Twitter(X) ou clique em{' '}
                <strong className="text-slate-700">Executar autoteste 10s</strong> acima para validar a geração de figurinha animada e áudio agora mesmo.
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
