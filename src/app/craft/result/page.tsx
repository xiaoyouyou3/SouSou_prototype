'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Download } from 'lucide-react';
import { collection, doc, serverTimestamp, writeBatch } from 'firebase/firestore';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import type { FormValues, GenerateSheetMusicOutput } from '@/components/sousou/mood-genre-form';
import { useUser, useFirestore, errorEmitter, FirestorePermissionError } from '@/firebase';
import { useToast } from '@/hooks/use-toast';

const moodTranslation: Record<string, string> = {
  joy: '喜び',
  anger: '怒り',
  sadness: '悲しみ',
  surprise: '驚き',
  fear: '恐れ',
  disgust: '嫌悪',
  love: '愛情',
};

const genreTranslation: Record<string, string> = {
  classical: 'クラシック',
  jazz: 'ジャズ',
  pop: 'ポップス',
  pops: 'ポップス',
  random: 'おまかせ',
  omakase: 'おまかせ',
};

export default function CraftResultPage() {
  const router = useRouter();
  const { user } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();
  const [musicOutput, setMusicOutput] = useState<GenerateSheetMusicOutput | null>(null);
  const [formValues, setFormValues] = useState<Partial<FormValues>>({});
  const [title, setTitle] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [publishPost, setPublishPost] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    try {
      const storedOutput = sessionStorage.getItem('craftResult');
      const storedFormValues = sessionStorage.getItem('craftFormValues');

      if (!storedOutput || !storedFormValues) {
        router.replace('/craft');
        return;
      }

      const parsedOutput = JSON.parse(storedOutput) as GenerateSheetMusicOutput;
      setMusicOutput(parsedOutput);
      setTitle(parsedOutput.title);
      setFormValues(JSON.parse(storedFormValues) as Partial<FormValues>);
    } catch (storageError) {
      console.error('Failed to load craft result from sessionStorage', storageError);
      toast({
        variant: 'destructive',
        title: '結果の読み込みに失敗しました',
        description: 'もう一度生成をお試しください。',
      });
      router.replace('/craft');
    } finally {
      setIsLoading(false);
    }
  }, [router, toast]);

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
      title: title || musicOutput.title,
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

  if (isLoading) {
    return (
      <div className="flex h-screen items-center justify-center text-white/70">
        読み込み中です...
      </div>
    );
  }

  if (!musicOutput) {
    return null;
  }

  return (
    <div className="relative flex flex-1 flex-col gap-12 pb-32">
      <section className="px-4 pt-10 sm:px-6">
        <div className="flex flex-col gap-6 rounded-3xl border border-white/10 bg-black/30 p-6 backdrop-blur">
          <div className="flex items-center gap-3 text-white/70">
            <div>
              <h1 className="font-headline text-3xl font-semibold text-white sm:text-4xl">
                楽曲の生成が完了しました
              </h1>
              <p className="mt-2 text-sm text-white/60">保存するとマイページで管理できます。</p>
            </div>
          </div>
        </div>
      </section>

      <section className="px-4 sm:px-6">
        <div className="mx-auto w-full max-w-4xl space-y-6">
          <div className="space-y-4 rounded-3xl border border-white/10 bg-white/5 p-6 shadow-glow">
            <div className="rounded-2xl border border-white/10 bg-black/20 p-4 text-sm text-white/70">
              <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-2">
                  <dt className="text-xs uppercase tracking-[0.3em] text-white/50">タイトル（編集可）</dt>
                  <Input
                    value={title}
                    onChange={e => setTitle(e.target.value)}
                    className="h-10 rounded-xl border-white/20 bg-black/40 text-white placeholder:text-white/50 focus-visible:ring-primary"
                    placeholder="タイトルを編集できます"
                  />
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-[0.3em] text-white/50">感情</dt>
                  <dd className="mt-1 text-base text-white">
                    {moodTranslation[formValues.mood || ''] || formValues.mood}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-[0.3em] text-white/50">ジャンル</dt>
                  <dd className="mt-1 text-base text-white">
                    {genreTranslation[formValues.genre || ''] || formValues.genre}
                  </dd>
                </div>
              </dl>
            </div>

            {user ? (
              <div className="space-y-4 rounded-2xl border border-white/10 bg-black/20 p-4 text-sm">
                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="publish"
                    checked={publishPost}
                    onCheckedChange={(checked) => setPublishPost(Boolean(checked))}
                  />
                  <Label htmlFor="publish" className="cursor-pointer text-sm text-white/80">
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
              <Button 
                onClick={() => router.push('/login')} 
                className="w-full rounded-full bg-white text-sm font-semibold text-black"
              >
                サインインして保存する
              </Button>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}