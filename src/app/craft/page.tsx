'use client';

import { useEffect, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import * as Tone from 'tone';
import { SlidersHorizontal, Wand2 } from 'lucide-react';

import { AppShell } from '@/components/layout/app-shell';
import { MoodGenreForm, FormValues } from '@/components/sousou/mood-genre-form';
import { generateEmopiaStyleMusic } from '@/ai/flows/generate-emopia-style-music';
import { chooseGenreFromFeeling } from '@/ai/flows/choose-genre-from-feeling';

export default function CraftPage() {
  const router = useRouter();

  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | undefined>();
  const [formValues, setFormValues] = useState<Partial<FormValues>>({});

  useEffect(() => {
    Tone.Transport.bpm.value = 120;
  }, []);

  const handleFormSubmit = (values: FormValues) => {
    setError(undefined);

    startTransition(async () => {
      try {
        const [minDurationStr, maxDurationStr] = values.duration!.split('-');
        const targetDuration = (parseInt(minDurationStr, 10) + parseInt(maxDurationStr, 10)) / 2;

        let resolvedGenre = values.genre;
        if (values.genre === 'omakase') {
          try {
            const { genre } = await chooseGenreFromFeeling({ mood: values.mood, feeling: values.feeling });
            resolvedGenre = genre;
          } catch (genreError) {
            console.warn('ジャンル自動選択に失敗したため、ポップスを使用します', genreError);
            resolvedGenre = 'pops';
          }
        }

        const resolvedValues = { ...values, genre: resolvedGenre };
        setFormValues(resolvedValues);

        const result = await generateEmopiaStyleMusic({
          ...resolvedValues,
          duration: String(targetDuration),
        });

        if (!result || !result.parts || !result.title || !result.tempo) {
          setError('楽曲の生成に失敗しました。もう一度お試しください。');
          return;
        }

        try {
          sessionStorage.setItem('craftResult', JSON.stringify(result));
          sessionStorage.setItem('craftFormValues', JSON.stringify(resolvedValues));
        } catch (storageError) {
          console.error('Failed to store craft result in sessionStorage', storageError);
          setError('生成結果の保存に失敗しました。ブラウザの容量を確認してください。');
          return;
        }

        switch (result.tempo) {
          case 'slow':
            Tone.Transport.bpm.value = 80;
            break;
          case 'normal':
            Tone.Transport.bpm.value = 120;
            break;
          case 'fast':
            Tone.Transport.bpm.value = 160;
            break;
          default:
            Tone.Transport.bpm.value = 120;
        }

        router.push('/craft/result');
      } catch (e: any) {
        console.error(e);
        const errorMessage = e?.message || '';
        if (errorMessage.includes('429') || errorMessage.toLowerCase().includes('quota')) {
          setError('現在AIが混み合っています。しばらくしてから再度お試しください。');
        } else if (
          errorMessage.includes('503') ||
          errorMessage.toLowerCase().includes('overloaded') ||
          errorMessage.toLowerCase().includes('service unavailable') ||
          errorMessage.toLowerCase().includes('timed out')
        ) {
          setError('応答に時間がかかっています。時間をおいてもう一度お試しください。');
        } else {
          setError('予期しないエラーが発生しました。もう一度お試しください。');
        }
      }
    });
  };

  return (
    <AppShell>
      <div className="relative flex flex-1 flex-col gap-12 pb-32">
        <section className="px-4 pt-10 sm:px-6">
          <div className="flex flex-col gap-6 rounded-3xl border border-white/10 bg-black/30 p-6 backdrop-blur">
            <div className="flex items-center gap-3 text-white/70">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/30 text-primary">
                <Wand2 className="h-5 w-5" />
              </span>
              <div>
                <h1 className="text-xs uppercase tracking-[0.4em] text-white/50">Create</h1>
                <h1 className="font-headline text-3xl font-semibold text-white sm:text-4xl">
                  今のあなたにBGMをつくろう
                </h1>
              </div>
            </div>
            <p className="max-w-2xl text-sm text-white/70">
              今の気持ちや作りたい曲のイメージを教えてください。AIがあなたのための音楽を生成します。
            </p>
          </div>
        </section>

        <section className="px-4 sm:px-6">
          <div className="mx-auto w-full max-w-4xl space-y-6">
            <div className="space-y-6 rounded-3xl border border-white/10 bg-white/5 p-5 shadow-glow sm:p-8">
              <div className="flex items-center justify-between text-white/80">
                <span className="flex items-center gap-2 text-xs uppercase tracking-[0.3em] text-white/60">
                  <SlidersHorizontal className="h-4 w-4" />
                  Customize
                </span>
              </div>
              <MoodGenreForm defaultValues={formValues} isGenerating={isPending} onSubmit={handleFormSubmit} />
            </div>

            {isPending && (
              <div className="rounded-3xl border border-white/10 bg-black/30 p-6 text-sm text-white/70">
                <div className="flex items-center justify-center gap-3">
                  <div className="h-6 w-6 animate-spin rounded-full border-b-2 border-primary" />
                  <span>音色とメロディーを生成しています...</span>
                </div>
              </div>
            )}

            {error && !isPending && (
              <div className="rounded-3xl border border-destructive/40 bg-destructive/10 p-6 text-sm text-destructive">
                {error}
              </div>
            )}
          </div>
        </section>
      </div>
    </AppShell>
  );
}
