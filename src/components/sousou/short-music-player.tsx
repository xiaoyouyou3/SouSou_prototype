'use client';

import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import * as Tone from 'tone';
import { Play, Pause, Music2, User, WandSparkles, Tag, Heart } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Progress } from '../ui/progress';
import { cn } from '@/lib/utils';
import { useUser, useFirestore } from '@/firebase';
import { doc, runTransaction, arrayUnion, arrayRemove } from 'firebase/firestore';

interface ShortMusicPlayerProps {
  post: any;
  isPlaying: boolean;
  onNext: () => void;
  isMuted: boolean;
}

const getMoodColors = (mood?: string) => {
    switch (mood) {
        case 'happy': return 'bg-yellow-400/10 border-yellow-400/20';
        case 'sad': return 'bg-blue-400/10 border-blue-400/20';
        case 'energetic': return 'bg-orange-400/10 border-orange-400/20';
        case 'calm': return 'bg-green-400/10 border-green-400/20';
        case 'romantic': return 'bg-rose-400/10 border-rose-400/20';
        case 'epic': return 'bg-purple-400/10 border-purple-400/20';
        case 'mysterious': return 'bg-indigo-400/10 border-indigo-400/20';
        case 'uplifting': return 'bg-cyan-400/10 border-cyan-400/20';
        default: return 'bg-slate-800/20 border-slate-700/50';
    }
};

export function ShortMusicPlayer({ post, isPlaying, onNext, isMuted }: ShortMusicPlayerProps) {
  const { user } = useUser();
  const firestore = useFirestore();
  const [isReady, setIsReady] = useState(false);
  const [progress, setProgress] = useState(0);
  const [isLiked, setIsLiked] = useState(false);
  const [likeCount, setLikeCount] = useState(post.likeCount || 0);
  const [isLikeProcessing, setIsLikeProcessing] = useState(false);

  const parts = useMemo(() => {
    try {
      return JSON.parse(post.score);
    } catch {
      return [];
    }
  }, [post.score]);
  
  const totalDuration = useMemo(() => {
    if (!parts || parts.length === 0) return 0;
    let maxDuration = 0;
    try {
      parts.forEach((part: any) => {
        part.notes.forEach((note: any) => {
          const endTime = Tone.Time(note.time).toSeconds() + Tone.Time(note.duration).toSeconds();
          if (endTime > maxDuration) maxDuration = endTime;
        });
      });
    } catch { return 0; }
    return maxDuration;
  }, [parts]);

  const synths = useRef<Map<string, Tone.PolySynth>>(new Map());
  const toneParts = useRef<Tone.Part[]>([]);
  const compressor = useRef<Tone.Compressor | null>(null);
  const progressAnimationRef = useRef<number>();

  const cleanup = useCallback(() => {
    if (progressAnimationRef.current) cancelAnimationFrame(progressAnimationRef.current);
    Tone.Transport.stop();
    Tone.Transport.cancel();
    toneParts.current.forEach(p => p.dispose());
    synths.current.forEach(s => s.dispose());
    compressor.current?.dispose();
    toneParts.current = [];
    synths.current.clear();
    compressor.current = null;
    setProgress(0);
    setIsReady(false);
  }, []);

  const updateProgress = useCallback(() => {
    if (totalDuration > 0 && Tone.Transport.state === 'started') {
      setProgress((Tone.Transport.seconds / totalDuration) * 100);
      progressAnimationRef.current = requestAnimationFrame(updateProgress);
    }
  }, [totalDuration]);

  useEffect(() => {
    setIsLiked(user ? post.likedBy?.includes(user.uid) : false);
    setLikeCount(post.likeCount || 0);
  }, [post, user]);

  const setupTone = useCallback(async () => {
    cleanup();
    if (!parts || parts.length === 0) return;

    await Tone.start();
    await Tone.loaded();

    compressor.current = new Tone.Compressor(-12, 4).toDestination();

    parts.forEach((partData: any) => {
        let synth: any;
        const baseVolume = -22 - (parts.length > 1 ? 4 : 0);
        
        switch (partData.instrument.toLowerCase()) {
            case 'drums':
                synth = new Tone.PolySynth(Tone.MembraneSynth, { volume: baseVolume }).connect(compressor.current!);
                break;
            case 'bass':
                synth = new Tone.PolySynth(Tone.MonoSynth, { oscillator: { type: 'fmsquare' }, volume: baseVolume }).connect(compressor.current!);
                break;
            case 'electric piano':
                synth = new Tone.PolySynth(Tone.Synth, { oscillator: { type: 'fmsine' }, volume: baseVolume - 2 }).connect(compressor.current!);
                break;
            default: // Piano, Synth, Guitar, Pad etc.
                synth = new Tone.PolySynth(Tone.Synth, { volume: baseVolume }).connect(compressor.current!);
                break;
        }
        synths.current.set(partData.instrument, synth);
        
        const tonePart = new Tone.Part((time, note) => {
            const currentSynth = synths.current.get(partData.instrument);
            if (currentSynth) {
                currentSynth.triggerAttackRelease(note.note.split(' '), note.duration, time);
            }
        }, partData.notes).start(0);

        tonePart.loop = false;
        toneParts.current.push(tonePart);
    });

    Tone.Transport.bpm.value = post.tempo === 'slow' ? 80 : post.tempo === 'fast' ? 160 : 120;
    
    Tone.Transport.scheduleOnce(() => {
      onNext();
    }, totalDuration);

    setIsReady(true);
  }, [parts, post.tempo, totalDuration, cleanup, onNext]);

  useEffect(() => {
    if (isPlaying) {
      setupTone();
    } else {
      cleanup();
    }
    return cleanup;
  }, [isPlaying, setupTone, cleanup]);

  useEffect(() => {
    if (isPlaying && isReady) {
      Tone.Transport.start();
      progressAnimationRef.current = requestAnimationFrame(updateProgress);
    } else {
      Tone.Transport.stop();
      if(progressAnimationRef.current) cancelAnimationFrame(progressAnimationRef.current);
      setProgress(0);
    }
  }, [isPlaying, isReady, updateProgress]);

  useEffect(() => {
    Tone.getDestination().mute = isMuted;
  }, [isMuted]);

  const handleLikeToggle = async () => {
    if (!user || isLikeProcessing) return;

    setIsLikeProcessing(true);
    const publicPostRef = doc(firestore, 'public_posts', post.id);
    const userPostRef = doc(firestore, `users/${post.userId}/posts`, post.id);
    const newLikedState = !isLiked;

    // Optimistic update
    setIsLiked(newLikedState);
    setLikeCount(prev => prev + (newLikedState ? 1 : -1));

    try {
        await runTransaction(firestore, async (transaction) => {
            const publicDoc = await transaction.get(publicPostRef);
            if (!publicDoc.exists()) throw "Public document does not exist!";
            
            const likedBy = publicDoc.data().likedBy || [];
            const hasLiked = likedBy.includes(user.uid);
            
            const newLikedBy = hasLiked ? arrayRemove(user.uid) : arrayUnion(user.uid);
            const newLikeCount = likedBy.length + (hasLiked ? -1 : 1);

            transaction.update(publicPostRef, { likedBy: newLikedBy, likeCount: newLikeCount });
            transaction.update(userPostRef, { likedBy: newLikedBy, likeCount: newLikeCount });
        });
    } catch (e) {
        // Revert optimistic update on failure
        setIsLiked(!newLikedState);
        setLikeCount(prev => prev - (newLikedState ? 1 : -1));
        console.error("Like transaction failed: ", e);
    } finally {
        setIsLikeProcessing(false);
    }
  };

  const getAuthorDisplayName = () => {
    if (!post.authorEmail) return '匿名ユーザー';
    return post.authorEmail.split('@')[0];
  };

  return (
    <div className={cn(
      "relative h-full w-full flex items-center justify-center text-white border-t-2",
      getMoodColors(post.mood)
    )}>
      <div className="absolute inset-0 bg-black/50 backdrop-blur-md"></div>
      
      <div className="relative z-10 flex flex-col items-center justify-between h-full w-full p-4 sm:p-8">
        
        <div className="w-full">
            {/* This space is intentionally left for the mute/back buttons on the parent page */}
        </div>

        <div className="flex items-center justify-center">
             {!isPlaying && <Play className="h-24 w-24 text-white/50" />}
        </div>
        
        <div className="w-full space-y-4">
          <div className="flex items-center gap-3">
             <Avatar className="h-12 w-12 border-2 border-white">
                <AvatarImage src={post.authorPhotoURL} />
                <AvatarFallback>
                    <User />
                </AvatarFallback>
             </Avatar>
             <div>
                <p className="font-semibold text-lg">{getAuthorDisplayName()}</p>
                <h2 className="font-bold text-2xl">{post.title}</h2>
             </div>
          </div>
          
          {post.feeling && (
             <blockquote className="border-l-2 pl-4 italic text-white/80">
                <WandSparkles className="inline-block h-4 w-4 mr-2" />
                {post.feeling}
            </blockquote>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary">{post.mood}</Badge>
            <Badge variant="secondary">{post.genre}</Badge>
            {post.tags?.map((tag: string) => <Badge key={tag} variant="outline"><Tag className="w-3 h-3 mr-1" />{tag}</Badge>)}
          </div>
          <div className="flex items-center gap-4">
            <Music2 className="h-5 w-5 text-white/80" />
            <p className="text-sm">{parts.map((p: any) => p.instrument).join(', ')}</p>
          </div>
          
          <div className="absolute bottom-4 right-4 flex flex-col items-center gap-4">
                <button onClick={handleLikeToggle} disabled={!user || isLikeProcessing} className="flex flex-col items-center gap-1 text-white">
                    <Heart className={cn("h-8 w-8 transition-colors", isLiked ? "fill-red-500 text-red-500" : "text-white")} />
                    <span className="text-sm font-semibold">{likeCount}</span>
                </button>
            </div>

          <Progress value={progress} className="h-1 bg-white/20 [&>*]:bg-white" />
        </div>
      </div>
    </div>
  );
}
