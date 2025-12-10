'use client';

import { useEffect, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import * as Tone from 'tone';
import { Download, SlidersHorizontal, Sparkles, Wand2 } from 'lucide-react';

import { AppShell } from '@/components/layout/app-shell';
import { MoodGenreForm, FormValues } from '@/components/sousou/mood-genre-form';
import MusicPlayer from '@/components/sousou/music-player';
import { generateEmopiaStyleMusic } from '@/ai/flows/generate-emopia-style-music';
import type { GenerateSheetMusicOutput } from '@/components/sousou/mood-genre-form';
import { useUser, useFirestore, errorEmitter, FirestorePermissionError } from '@/firebase';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { collection, doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { Badge } from '@/components/ui/badge';

export default function CraftPage() {
  const router = useRouter();
  const { user } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();

  const [isPending, startTransition] = useTransition();
  const [isSaving, setIsSaving] = useState(false);
  const [musicOutput, setMusicOutput] = useState<GenerateSheetMusicOutput | undefined>();
  const [error, setError] = useState<string | undefined>();
  const [formValues, setFormValues] = useState<Partial<FormValues>>({});
  const [publishPost, setPublishPost] = useState(false);

  useEffect(() => {
    Tone.Transport.bpm.value = 120;
  }, []);

  const handleFormSubmit = (values: FormValues) => {
    setMusicOutput(undefined);
    setError(undefined);
    setFormValues(values);

    startTransition(async () => {
      try {
        const [minDurationStr, maxDurationStr] = values.duration!.split('-');
        const targetDuration = (parseInt(minDurationStr, 10) + parseInt(maxDurationStr, 10)) / 2;

        const result = await generateEmopiaStyleMusic({
          ...values,
          duration: String(targetDuration),
        });

        if (!result || !result.parts || !result.title || !result.tempo) {
          setError('楽曲の生成に失敗しました。もう一度お試しください。');
          return;
        }

        switch (result.tempo) {
          case 'slow':
            Tone.Transport.bpm.value = 80;
            break;
          case 'fast':
            Tone.Transport.bpm.value = 160;
            break;
          default:
            Tone.Transport.bpm.value = 120;
        }

        setMusicOutput(result);
      } catch (e: any) {
        console.error(e);
        const errorMessage = e.message || '';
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

  const handleSaveScore = async () => {
    if (!user || !musicOutput) {
      toast({ variant: 'destructive', title: 'ログインが必要です', description: 'まずはサインインしてください。' });
      router.push('/login');
      return;
    }

    setIsSaving(true);

    const postData = {
      userId: user.uid,
      authorEmail: user.email,
      authorDisplayName: user.displayName,
      title: musicOutput.title,
      mood: formValues.mood,
      genre: formValues.genre,
      tempo: musicOutput.tempo,
      instrumentCount: formValues.instrumentCount,
      feeling: formValues.feeling,
      generatorType: formValues.generatorType,
      score: JSON.stringify(musicOutput.parts),
      createdAt: serverTimestamp(),
      isPublic: publishPost,
      tags: [],
      likeCount: 0,
      likedBy: [],
    };

    try {
      const batch = writeBatch(firestore);
      const userPostsCollection = collection(firestore, `users/${user.uid}/posts`);
      const newPostRef = doc(userPostsCollection);
      batch.set(newPostRef, postData);

      if (publishPost) {
        const publicPostRef = doc(collection(firestore, 'public_posts'), newPostRef.id);
        batch.set(publicPostRef, postData);
      }

      await batch.commit();
      toast({
        title: '保存完了',
        description: publishPost ? '公開フィードにも楽曲をシェアしました。' : 'マイページに楽曲を保存しました。',
      });
    } catch (serverError) {
      const op = 'create';
      const permissionError = new FirestorePermissionError({
        path: `users/${user.uid}/posts`,
        operation: op,
        requestResourceData: postData,
      });
      errorEmitter.emit('permission-error', permissionError);

      if (publishPost) {
        const publicPermissionError = new FirestorePermissionError({
          path: `public_posts`,
          operation: op,
          requestResourceData: postData,
        });
        errorEmitter.emit('permission-error', publicPermissionError);
      }

      toast({ variant: 'destructive', title: '保存に失敗しました', description: '権限またはネットワークを確認してください。' });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <AppShell>
      <div className="relative flex flex-1 flex-col gap-10 pb-32">
        <section className="px-4 pt-10 sm:px-6">
          <div className="flex flex-col gap-6 rounded-3xl border border-white/10 bg-black/30 p-6 backdrop-blur">
            <div className="flex items-center gap-3 text-white/70">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/30 text-primary">
                <Wand2 className="h-5 w-5" />
              </span>
              <div>
                <p className="text-xs uppercase tracking-[0.4em] text-white/50">Create</p>
                <h1 className="font-headline text-3xl font-semibold text-white sm:text-4xl">
                  感情から生まれるサウンドスケープを作ろう
                </h1>
              </div>
            </div>
            <p className="max-w-2xl text-sm text-white/70">
              気分・ジャンル・ストーリーを入力すると、AI が Tone.js 互換の譜面を生成します。パラメータを何度でも調整しながら、納得のいくショートトラックをデザインしてみましょう。
            </p>
            <div className="flex flex-wrap gap-2">
              <Badge className="border border-white/10 bg-white/10 text-[11px] uppercase tracking-widest text-white/70">
                リアルタイム再生
              </Badge>
              <Badge className="border border-white/10 bg-white/10 text-[11px] uppercase tracking-widest text-white/70">
                Piano Score JSON
              </Badge>
              <Badge className="border border-white/10 bg-white/10 text-[11px] uppercase tracking-widest text-white/70">
                公開シェア対応
              </Badge>
            </div>
          </div>
        </section>

        <section className="px-4 sm:px-6">
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr),minmax(0,0.9fr)]">
            <div className="space-y-4 rounded-3xl border border-white/10 bg-white/5 p-4 shadow-glow sm:p-6">
              <div className="flex items-center justify-between text-white/80">
                <h2 className="font-headline text-xl sm:text-2xl">楽曲パラメータ</h2>
                <span className="flex items-center gap-2 text-xs uppercase tracking-[0.3em] text-white/60">
                  <SlidersHorizontal className="h-4 w-4" />
                  Customize
                </span>
              </div>
              <MoodGenreForm defaultValues={formValues} isGenerating={isPending} onSubmit={handleFormSubmit} />
            </div>

            <div className="space-y-4">
              <div className="rounded-3xl border border-white/10 bg-black/30 p-6 text-white backdrop-blur">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-headline text-xl">生成結果プレビュー</h3>
                    <p className="text-sm text-white/60">
                      楽曲は Tone.js プレイヤーで即時再生できます。気に入ったら保存 / 公開しましょう。
                    </p>
                  </div>
                  <Sparkles className="h-6 w-6 text-primary" />
                </div>

                <div className="mt-6 space-y-4">
                  {isPending && (
                    <div className="flex items-center justify-center gap-3 rounded-2xl border border-white/10 bg-black/30 p-6 text-sm text-white/70">
                      <div className="h-6 w-6 animate-spin rounded-full border-b-2 border-primary" />
                      <span>音色とメロディーを構築中...</span>
                    </div>
                  )}

                  {error && !isPending && (
                    <div className="rounded-2xl border border-destructive/40 bg-destructive/10 p-6 text-sm text-destructive">
                      {error}
                    </div>
                  )}

                  {musicOutput && musicOutput.parts && !isPending && (
                    <div className="space-y-4">
                      <MusicPlayer title={musicOutput.title} parts={musicOutput.parts} mood={formValues.mood} />
                      {user ? (
                        <div className="space-y-4 rounded-2xl border border-white/10 bg-black/20 p-4 text-sm">
                          <div className="flex items-center space-x-2">
                            <Checkbox id="publish" checked={publishPost} onCheckedChange={(checked) => setPublishPost(Boolean(checked))} />
                            <Label htmlFor="publish" className="cursor-pointer text-white/80 text-sm">
                              この楽曲をフィードに公開する
                            </Label>
                          </div>
                          <Button
                            onClick={handleSaveScore}
                            disabled={isSaving}
                            className="w-full rounded-full bg-primary text-sm font-semibold text-primary-foreground shadow-glow hover:bg-primary/90"
                          >
                            <Download className="mr-2 h-4 w-4" />
                            {isSaving ? '保存中...' : 'マイページに保存'}
                          </Button>
                        </div>
                      ) : (
                        <Button onClick={() => router.push('/login')} className="w-full rounded-full bg-white text-sm font-semibold text-black">
                          サインインして保存する
                        </Button>
                      )}
                    </div>
                  )}

                  {!musicOutput && !isPending && (
                    <div className="rounded-2xl border border-dashed border-white/20 p-6 text-center text-sm text-white/60">
                      パラメータを設定して「作曲する」を押すと、ここにプレビューが表示されます。
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>
    </AppShell>
  );
}
