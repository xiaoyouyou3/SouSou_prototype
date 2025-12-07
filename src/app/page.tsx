'use client';

import { useState, useTransition, useEffect } from 'react';
import * as Tone from 'tone';
import { LogOut, User as UserIcon, LogIn, Download, Compass, Clapperboard } from 'lucide-react';
import { MoodGenreForm, FormValues } from '@/components/sousou/mood-genre-form';
import MusicPlayer from '@/components/sousou/music-player';
import { generateEmopiaStyleMusic } from '@/ai/flows/generate-emopia-style-music';
import type { GenerateSheetMusicOutput } from '@/components/sousou/mood-genre-form';
import { useUser, useAuth, useFirestore, errorEmitter, FirestorePermissionError } from '@/firebase';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { addDoc, collection, serverTimestamp, writeBatch, doc } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';

export default function Home() {
  const [isPending, startTransition] = useTransition();
  const [musicOutput, setMusicOutput] = useState<GenerateSheetMusicOutput | undefined>(undefined);
  const [error, setError] = useState<string | undefined>(undefined);
  const [formValues, setFormValues] = useState<Partial<FormValues>>({});
  const [publishPost, setPublishPost] = useState(false);


  const { user, isUserLoading } = useUser();
  const auth = useAuth();
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();

  useEffect(() => {
    Tone.Transport.bpm.value = 120; // Default tempo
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
          setError('楽譜の生成に失敗しました。もう一度お試しください。');
          return;
        }
        
        // Set tempo in Tone.js based on AI's decision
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

        setMusicOutput(result);

      } catch (e: any) {
        console.error(e);
        const errorMessage = e.message || '';
        if (errorMessage.includes('429') || errorMessage.toLowerCase().includes('quota')) {
            setError('現在、AIモデルへのリクエストが集中しています。しばらくしてから再度お試しください。');
        } else if (errorMessage.includes('503') || errorMessage.toLowerCase().includes('overloaded') || errorMessage.toLowerCase().includes('service unavailable') || errorMessage.toLowerCase().includes('timed out')) {
          setError('現在、AIモデルが大変混み合っているか、応答に時間がかかりすぎています。しばらくしてから再度お試しください。');
        } else {
          setError('予期せぬエラーが発生しました。もう一度お試しください。');
        }
      }
    });
  };

  const handleSaveScore = async () => {
    if (!user || !musicOutput) return;
  
    const postData = {
      userId: user.uid,
      authorEmail: user.email,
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

    const batch = writeBatch(firestore);
    const userPostsCollection = collection(firestore, `users/${user.uid}/posts`);
    const newPostRef = doc(userPostsCollection);
    batch.set(newPostRef, postData);

    if (publishPost) {
      const publicPostRef = doc(collection(firestore, 'public_posts'), newPostRef.id);
      batch.set(publicPostRef, postData);
    }
    
    batch.commit().then(() => {
        toast({
          title: '成功',
          description: '楽曲を保存しました。' + (publishPost ? '楽曲を公開しました。' : ''),
        });
    }).catch(serverError => {
        const op = 'create';
        const permissionError = new FirestorePermissionError({
          path: `users/${user.uid}/posts/${newPostRef.id}`,
          operation: op,
          requestResourceData: postData,
        });
        errorEmitter.emit('permission-error', permissionError);

        if (publishPost) {
            const publicPermissionError = new FirestorePermissionError({
              path: `public_posts/${newPostRef.id}`,
              operation: op,
              requestResourceData: postData,
            });
            errorEmitter.emit('permission-error', publicPermissionError);
        }
    });
  };

  const handleLogout = async () => {
    await auth.signOut();
    router.push('/');
  };

  return (
    <main className="flex min-h-screen w-full flex-col items-center justify-center p-4 sm:p-8">
      <div className="w-full max-w-4xl space-y-8">
        <header className="flex w-full items-center justify-between">
          <div className="flex items-center gap-2 self-start">
             <Button variant="ghost" size="icon" onClick={() => router.push('/discover')} aria-label="発見ページ">
                 <Compass />
             </Button>
             <Button variant="ghost" size="icon" onClick={() => router.push('/feed')} aria-label="フィード画面">
                 <Clapperboard />
             </Button>
          </div>
          <div className="text-center">
            <div className="mb-4 inline-block">
               <img src="/logo_new.png" alt="SouSou Logo" width={200} height={200} />
            </div>
            <h1 className="font-headline text-4xl font-bold tracking-tight text-foreground sm:text-5xl">
              SouSou
            </h1>
            <p className="mt-4 text-lg text-muted-foreground">
              気分や好きなジャンルから、あなただけのメロディーを奏でよう。
            </p>
          </div>
          <div className="flex items-center gap-2 self-start">
            {isUserLoading ? (
              <div className="h-9 w-24 animate-pulse rounded-md bg-muted"></div>
            ) : user ? (
              <>
                <Button variant="ghost" size="icon" onClick={() => router.push('/mypage')} aria-label="マイページ">
                  <UserIcon />
                </Button>
                <Button variant="ghost" size="icon" onClick={handleLogout} aria-label="ログアウト">
                  <LogOut />
                </Button>
              </>
            ) : (
              <Button onClick={() => router.push('/login')}>
                <LogIn />
                ログイン
              </Button>
            )}
          </div>
        </header>

        <MoodGenreForm 
          defaultValues={formValues} 
          isGenerating={isPending} 
          onSubmit={handleFormSubmit} 
        />

        {isPending && (
            <div className="flex flex-col items-center justify-center rounded-lg border bg-card p-8 text-center shadow-sm">
                <div className="flex items-center space-x-2 text-muted-foreground">
                    <div className="h-5 w-5 animate-spin rounded-full border-b-2 border-primary"></div>
                    <span>傑作を生成中です...</span>
                </div>
            </div>
        )}

        {error && !isPending && (
          <div className="rounded-lg border border-destructive/50 bg-card p-8 text-center text-destructive shadow-sm">
            <p>{error}</p>
          </div>
        )}
        
        {musicOutput && musicOutput.parts && musicOutput.title && !isPending && (
          <>
            <MusicPlayer title={musicOutput.title} parts={musicOutput.parts} mood={formValues.mood} />
            {user && (
              <div className="flex flex-col items-center justify-center gap-4">
                <div className="flex items-center space-x-2">
                  <Checkbox id="publish" checked={publishPost} onCheckedChange={(checked) => setPublishPost(!!checked)} />
                  <Label htmlFor="publish" className="cursor-pointer">この楽曲を「発見」ページに公開する</Label>
                </div>
                <Button onClick={handleSaveScore}>
                  <Download />
                  この楽曲を保存する
                </Button>
              </div>
            )}
          </>
        )}
      </div>
    </main>
  );
}
