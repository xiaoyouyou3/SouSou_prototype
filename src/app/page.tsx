'use client';

import { useState, useTransition, useEffect } from 'react';
import * as Tone from 'tone';
import { LogOut, User as UserIcon, LogIn, Download, Compass } from 'lucide-react';
import { MoodGenreForm, FormValues } from '@/components/sousou/mood-genre-form';
import MusicPlayer from '@/components/sousou/music-player';
import { generateSheetMusicFromMoodAndGenre } from '@/ai/flows/generate-sheet-music-from-mood-and-genre';
import { generateBeethovenStyleMusic } from '@/ai/flows/generate-beethoven-style-music.ts';
import { generateEmopiaStyleMusic } from '@/ai/flows/generate-emopia-style-music';
import { generateMultiEmotionStyleMusic } from '@/ai/flows/generate-multi-emotion-style-music';
import { generatePmemoStyleMusic } from '@/ai/flows/generate-pmemo-style-music';
import type { GenerateSheetMusicOutput, InstrumentPart } from '@/components/sousou/mood-genre-form';
import { useUser, useAuth, useFirestore, errorEmitter, FirestorePermissionError } from '@/firebase';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { addDoc, collection, serverTimestamp, writeBatch, doc } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';

const SEGMENT_DURATION = 15; // 15 seconds per segment

const validateAndCleanParts = (parts: InstrumentPart[]): InstrumentPart[] => {
  if (!Array.isArray(parts)) return [];

  const MIN_DURATION = 0.05; // 50ms

  return parts.map(part => {
    if (!part || !Array.isArray(part.notes)) {
      return { ...part, notes: [] };
    }

    const seenTimestamps = new Set<string>();
    const cleanedNotes = part.notes.filter(note => {
      const timeType = typeof note.time;
      if (!note || (timeType !== 'string' && timeType !== 'number') || typeof note.duration !== 'string') {
        return false;
      }
      
      try {
        const noteTime = Tone.Time(note.time).toSeconds();
        if (isNaN(noteTime) || noteTime < 0) return false;

        const noteDuration = Tone.Time(note.duration).toSeconds();
        if (isNaN(noteDuration) || noteDuration < MIN_DURATION) {
          return false;
        }
        
        const timeKey = `${part.instrument}-${note.time}`;
        if (seenTimestamps.has(timeKey)) {
          return false;
        }
        seenTimestamps.add(timeKey);
        return true;
      } catch (e) {
        console.warn("Invalid note time or duration, skipping note:", note, e);
        return false;
      }
    });

    return { ...part, notes: cleanedNotes };
  });
};


export default function Home() {
  const [isPending, startTransition] = useTransition();
  const [musicOutput, setMusicOutput] = useState<GenerateSheetMusicOutput | undefined>(undefined);
  const [error, setError] = useState<string | undefined>(undefined);
  const [formValues, setFormValues] = useState<Partial<FormValues>>({});
  const [generationProgress, setGenerationProgress] = useState(0);
  const [totalSegments, setTotalSegments] = useState(0);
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
    setGenerationProgress(0);

    // Set tempo in Tone.js
    switch (values.tempo) {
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

    const [minDurationStr, maxDurationStr] = values.duration!.split('-');
    const minDuration = parseInt(minDurationStr, 10);
    const maxDuration = parseInt(maxDurationStr, 10);
    const targetDuration = (minDuration + maxDuration) / 2;
    const numSegments = Math.ceil(targetDuration / SEGMENT_DURATION);
    setTotalSegments(numSegments);

    startTransition(async () => {
      try {
        let generator;
        switch (values.generatorType) {
          case 'beethoven':
            generator = generateBeethovenStyleMusic;
            break;
          case 'emopia-lakh':
            generator = generateEmopiaStyleMusic;
            break;
          case 'multi-emotion':
            generator = generateMultiEmotionStyleMusic;
            break;
          case 'pmemo-lakh':
            generator = generatePmemoStyleMusic;
            break;
          default:
            generator = generateSheetMusicFromMoodAndGenre;
        }
        
        const generationPromises = Array.from({ length: numSegments }, (_, i) => {
          const promise = generator({
            ...values,
            duration: String(SEGMENT_DURATION),
            segmentIndex: i,
            totalSegments: numSegments,
          });
          promise.then(() => {
            setGenerationProgress(prev => prev + 1);
          });
          return promise;
        });

        const results = await Promise.all(generationPromises);

        if (!results || results.some(r => !r || !r.parts || !r.title)) {
          setError('楽譜の一部の生成に失敗しました。もう一度お試しください。');
          return;
        }

        const finalTitle = results[0].title;
        const combinedParts: { [instrument: string]: any[] } = {};
        const instrumentNames = new Set<string>();

        results.forEach((result, segmentIndex) => {
          const segmentOffset = segmentIndex * SEGMENT_DURATION;
          (result.parts || []).forEach(part => {
            instrumentNames.add(part.instrument);
            if (!combinedParts[part.instrument]) {
              combinedParts[part.instrument] = [];
            }
            (part.notes || []).forEach(note => {
              try {
                // IMPORTANT: When combining segments, the `time` property from the AI
                // is relative to the start of its own segment (e.g., '0:1', '0:2.5').
                // We need to convert it to seconds, add the segment's offset,
                // and keep it as a number for Tone.js.
                const noteTimeInSeconds = Tone.Time(note.time).toSeconds();
                const absoluteTime = noteTimeInSeconds + segmentOffset;
                
                combinedParts[part.instrument].push({
                  ...note,
                  time: absoluteTime, // Use the calculated absolute time in seconds
                });
              } catch (e) {
                console.warn("Skipping invalid note time during combination:", note);
              }
            });
          });
        });
        
        const assembledParts: InstrumentPart[] = Array.from(instrumentNames).map(instrument => ({
            instrument,
            notes: combinedParts[instrument] || [],
        }));

        const finalParts = validateAndCleanParts(assembledParts);
        
        setMusicOutput({ title: finalTitle, parts: finalParts });

      } catch (e: any) {
        console.error(e);
        const errorMessage = e.message || '';
        if (errorMessage.includes('503') || errorMessage.toLowerCase().includes('overloaded') || errorMessage.toLowerCase().includes('service unavailable') || errorMessage.toLowerCase().includes('timed out')) {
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
      tempo: formValues.tempo,
      instrumentCount: formValues.instrumentCount,
      feeling: formValues.feeling,
      generatorType: formValues.generatorType,
      score: JSON.stringify(musicOutput.parts),
      createdAt: serverTimestamp(),
      isPublic: publishPost,
      tags: [],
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
          <Button variant="ghost" size="icon" onClick={() => router.push('/discover')} aria-label="発見ページ">
              <Compass />
          </Button>
          <div className="text-center">
            <div className="mb-4 inline-block">
               <img src="/logo_new_white.png" alt="SouSou Logo" width={200} height={200} />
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
                    <span>傑作を生成中です... ({generationProgress} / {totalSegments})</span>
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
