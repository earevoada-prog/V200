import { CheckCircle2, Loader2, Save } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { BotConfig } from '../types/bot.ts';

interface CommandsSettingsProps {
  config: BotConfig;
  onSaveConfig: (next: Partial<BotConfig>) => Promise<void>;
}

export function CommandsSettings({ config, onSaveConfig }: CommandsSettingsProps) {
  const [form, setForm] = useState<BotConfig>(config);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setForm(config);
  }, [config]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSavedNotice(false);
    setErrorMsg(null);
    try {
      await onSaveConfig(form);
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 3000);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao salvar configurações.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5 sm:space-y-8">
      <div>
        <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900">
          Comandos e Regras do Bot
        </h1>
        <p className="mt-1 text-sm text-slate-600 max-w-2xl">
          Personalize os comandos <span className="font-mono">!fig</span> e{' '}
          <span className="font-mono">!som</span>, o nome do pacote nas figurinhas e o comportamento de proteção de áudio em vídeos de até 10 segundos.
        </p>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {errorMsg}
        </div>
      )}

      {savedNotice && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>Configurações salvas e aplicadas imediatamente ao bot.</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="grid grid-cols-1 gap-5 sm:gap-6 lg:grid-cols-2">
          {/* Commands Block */}
          <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6 space-y-5">
            <h2 className="text-base font-semibold text-slate-900">
              Gatilhos de Comando no Chat
            </h2>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Prefixo dos comandos
                </label>
                <input
                  type="text"
                  maxLength={3}
                  value={form.prefix}
                  onChange={(e) => setForm({ ...form, prefix: e.target.value })}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-emerald-700 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Figurinha com Áudio (vídeo / grupo / links)
                </label>
                <input
                  type="text"
                  value={form.cmdStickerAudio}
                  onChange={(e) => setForm({ ...form, cmdStickerAudio: e.target.value })}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-emerald-700 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Figurinha Normal Foto / GIF (sem áudio)
                </label>
                <input
                  type="text"
                  value={form.cmdStickerOnly}
                  onChange={(e) => setForm({ ...form, cmdStickerOnly: e.target.value })}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-emerald-700 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Menu de Ajuda
                </label>
                <input
                  type="text"
                  value={form.cmdHelp}
                  onChange={(e) => setForm({ ...form, cmdHelp: e.target.value })}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-emerald-700 focus:outline-none"
                />
              </div>
            </div>

            <p className="text-xs text-slate-500 border-t border-slate-200 pt-4">
              O bot trabalha com <span className="font-mono text-slate-700">{form.prefix || '!'}{form.cmdStickerOnly}</span> (foto ou GIF sem áudio) e{' '}
              <span className="font-mono text-slate-700">{form.prefix || '!'}{form.cmdStickerAudio}</span> (vídeo, marcação no grupo ou links com áudio embutido), aceitando{' '}
              <span className="font-mono text-slate-700">!</span> e{' '}
              <span className="font-mono text-slate-700">/</span>.
            </p>
          </section>

          {/* EXIF & Behavior Block */}
          <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6 space-y-5">
            <h2 className="text-base font-semibold text-slate-900">
              Pacote EXIF e Comportamento
            </h2>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Nome do Pacote (EXIF)
                </label>
                <input
                  type="text"
                  maxLength={40}
                  value={form.packName}
                  onChange={(e) => setForm({ ...form, packName: e.target.value })}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Autor da Figurinha
                </label>
                <input
                  type="text"
                  maxLength={40}
                  value={form.authorName}
                  onChange={(e) => setForm({ ...form, authorName: e.target.value })}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs font-medium text-slate-700">
                <span>Duração máxima do vídeo convertido</span>
                <span className="font-mono tabular-nums text-slate-900">
                  {form.maxDurationSec} segundos
                </span>
              </div>
              <input
                type="range"
                min={3}
                max={10}
                step={1}
                value={form.maxDurationSec}
                onChange={(e) => setForm({ ...form, maxDurationSec: Number(e.target.value) })}
                className="mt-2 w-full accent-emerald-700 cursor-pointer"
              />
              <div className="mt-1 flex justify-between font-mono text-[11px] text-slate-400 tabular-nums">
                <span>3s</span>
                <span>6s</span>
                <span>10s</span>
              </div>
            </div>

            <div className="space-y-3 border-t border-slate-200 pt-4">
              <label className="flex items-start justify-between gap-3 cursor-pointer">
                <div>
                  <span className="block text-sm text-slate-800 font-medium">
                    Embutir áudio nativo na figurinha (!{form.cmdStickerAudio})
                  </span>
                  <span className="block text-xs text-slate-500">
                    Gera a figurinha com o áudio integrado nela mesma (ao clicar na figurinha no WhatsApp, o som toca direto nela).
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={form.alwaysSendAudioWithVideoSticker}
                  onChange={(e) =>
                    setForm({ ...form, alwaysSendAudioWithVideoSticker: e.target.checked })
                  }
                  className="mt-0.5 h-4 w-4 accent-emerald-700 rounded cursor-pointer shrink-0"
                />
              </label>

              <label className="flex items-start justify-between gap-3 cursor-pointer">
                <div>
                  <span className="block text-sm text-slate-800 font-medium">
                    Camada extra de proteção de áudio ({form.prefix}{form.cmdStickerAudio})
                  </span>
                  <span className="block text-xs text-slate-500">
                    Valida o áudio extraído antes de enviar, faz reenvio automático e bloqueia figurinha muda se o vídeo não tiver som.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={form.strictAudioProtection}
                  onChange={(e) =>
                    setForm({ ...form, strictAudioProtection: e.target.checked })
                  }
                  className="mt-0.5 h-4 w-4 accent-emerald-700 rounded cursor-pointer shrink-0"
                />
              </label>

              <label className="flex items-start justify-between gap-3 cursor-pointer">
                <div>
                  <span className="block text-sm text-slate-800 font-medium">
                    Atender comandos no privado (chat direto)
                  </span>
                  <span className="block text-xs text-slate-500">
                    Quando desativado, o bot ignora mensagens no privado e atende somente em grupos.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={form.respondInPrivate}
                  onChange={(e) => setForm({ ...form, respondInPrivate: e.target.checked })}
                  className="mt-0.5 h-4 w-4 accent-emerald-700 rounded cursor-pointer shrink-0"
                />
              </label>

              <label className="flex items-start justify-between gap-3 cursor-pointer">
                <div>
                  <span className="block text-sm text-slate-800 font-medium">
                    Responder comandos enviados em grupos
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={form.respondInGroups}
                  onChange={(e) => setForm({ ...form, respondInGroups: e.target.checked })}
                  className="mt-0.5 h-4 w-4 accent-emerald-700 rounded cursor-pointer shrink-0"
                />
              </label>

              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs text-slate-600">
                Links do TikTok, Instagram e Twitter/X só são convertidos quando enviados junto com um comando (ex: <span className="font-mono font-medium text-slate-800">{form.prefix}{form.cmdStickerAudio} https://...</span>).
              </div>

              <label className="flex items-start justify-between gap-3 cursor-pointer">
                <div>
                  <span className="block text-sm text-slate-800 font-medium">
                    Dar zoom e preencher o quadrado 1:1 (sem bordas pretas)
                  </span>
                  <span className="block text-xs text-slate-500">
                    Ajusta vídeos e imagens com zoom central para preencher toda a figurinha 512×512 sem faixas pretas em volta.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={form.cropSquare}
                  onChange={(e) => setForm({ ...form, cropSquare: e.target.checked })}
                  className="mt-0.5 h-4 w-4 accent-emerald-700 rounded cursor-pointer shrink-0"
                />
              </label>

              <label className="flex items-start justify-between gap-3 cursor-pointer">
                <div>
                  <span className="block text-sm text-slate-800 font-medium">
                    Responder comandos enviados pelo próprio número do bot
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={form.respondOwnMessages}
                  onChange={(e) => setForm({ ...form, respondOwnMessages: e.target.checked })}
                  className="mt-0.5 h-4 w-4 accent-emerald-700 rounded cursor-pointer shrink-0"
                />
              </label>
            </div>
          </section>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-emerald-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-emerald-800 transition-colors disabled:opacity-50 whitespace-nowrap cursor-pointer w-full sm:w-auto"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Salvar configurações
          </button>
        </div>
      </form>
    </div>
  );
}
