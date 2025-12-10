'use client';

import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import * as Tone from 'tone';
import { Play, Pause, Music, User as UserIcon, Tag, Heart, Volume2, VolumeX, SkipForward, SkipBack, RefreshCcw } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Progress } from '../ui/progress';
import { cn } from '@/lib/utils';
import { useUser, useFirestore } from '@/firebase';
import { doc, runTransaction, arrayUnion, arrayRemove } from 'firebase/firestore';
import { Button } from '../ui/button';

interface ShortMusicPlayerProps {
  post: any;
  isPlaying: boolean;
  onPrev: () => void;
  onNext: () => void;
  isMuted: boolean;
  onMuteToggle: () => void;
  isLooping: boolean;
  onLoopToggle: () => void;
  isFirst: boolean;
  isLast: boolean;
}

const getMoodColors = (mood?: string) => {
    switch (mood) {
        case 'happy': return 'from-yellow-400/20 to-background';
        case 'sad': return 'from-blue-400/20 to-background';
        case 'energetic': return 'from-orange-400/20 to-background';
        case 'calm': return 'from-green-400/20 to-background';
        case 'romantic': return 'from-rose-400/20 to-background';
        case 'epic': return 'from-purple-400/20 to-background';
        case 'mysterious': return 'from-indigo-400/20 to-background';
        case 'uplifting': return 'from-cyan-400/20 to-background';
        default: return 'from-slate-800/20 to-background';
    }
};

const formatTime = (seconds: number) => {
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = Math.floor(seconds % 60);
  return `${minutes.toString().padStart(2, '0')}:${remainingSeconds.toString().padStart(2, '0')}`;
};

export function ShortMusicPlayer({ post, isPlaying, onPrev, onNext, isMuted, onMuteToggle, isLooping, onLoopToggle, isFirst, isLast }: ShortMusicPlayerProps) {
  const { user } = useUser();
  const firestore = useFirestore();

  const [progress, setProgress] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [isLiked, setIsLiked] = useState(false);
  const [likeCount, setLikeCount] = useState(post.likeCount || 0);
  const [isLikeProcessing, setIsLikeProcessing] = useState(false);
  const [isPlayerActive, setIsPlayerActive] = useState(false);
  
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
    if (progressAnimationRef.current) {
        cancelAnimationFrame(progressAnimationRef.current);
    }
    if (Tone.Transport.state !== 'stopped') {
        Tone.Transport.stop();
        Tone.Transport.cancel();
    }
    Tone.Transport.loop = false;
    Tone.Transport.loopEnd = 0;
    toneParts.current.forEach(p => p.dispose());
    synths.current.forEach(s => s.dispose());
    compressor.current?.dispose();
    toneParts.current = [];
    synths.current.clear();
    compressor.current = null;
    setProgress(0);
    setCurrentTime(0);
    setIsPlayerActive(false);
  }, []);
  
  const updateProgress = useCallback(() => {
    if (totalDuration > 0 && Tone.Transport.state === 'started') {
      const currentSeconds = Tone.Transport.seconds;
      setProgress((currentSeconds / totalDuration) * 100);
      setCurrentTime(currentSeconds);
      progressAnimationRef.current = requestAnimationFrame(updateProgress);
    }
  }, [totalDuration]);

  useEffect(() => {
    setIsLiked(user ? post.likedBy?.includes(user.uid) : false);
    setLikeCount(post.likeCount || 0);
  }, [post, user]);

  const handlePlayPause = () => {
    if (Tone.Transport.state === 'started') {
        Tone.Transport.pause();
        if (progressAnimationRef.current) {
          cancelAnimationFrame(progressAnimationRef.current);
        }
        setIsPlayerActive(false);
    } else {
        Tone.Transport.loop = isLooping && totalDuration > 0;
        Tone.Transport.loopEnd = isLooping ? totalDuration : 0;
        Tone.Transport.start();
        progressAnimationRef.current = requestAnimationFrame(updateProgress);
        setIsPlayerActive(true);
    }
  }

  useEffect(() => {
    if (isPlaying) {
      const setupAndPlay = async () => {
          if (!parts || parts.length === 0) return;

          await Tone.start();
          await Tone.loaded();

          cleanup();

          compressor.current = new Tone.Compressor(-12, 4).toDestination();

          parts.forEach((partData: any) => {
              let synth: any;
              const baseVolume = -22 - (parts.length > 1 ? 4 : 0);
              
              switch (partData.instrument.toLowerCase()) {
                case 'drums':
                  synth = new Tone.PolySynth(Tone.MembraneSynth, { pitchDecay: 0.05, octaves: 10, oscillator: { type: 'sine' }, envelope: { attack: 0.001, decay: 0.4, sustain: 0.01, release: 1.4, attackCurve: 'exponential' }, volume: baseVolume }).connect(compressor.current!);
                  break;
                case 'bass':
                  synth = new Tone.PolySynth(Tone.MonoSynth, { oscillator: { type: "fmsquare", modulationType: "sawtooth", modulationIndex: 0.2, harmonicity: 3.4 }, envelope: { attack: 0.01, decay: 0.1, sustain: 0.6, release: 0.5 }, filterEnvelope: { attack: 0.01, decay: 0.1, sustain: 0.8, release: 0.5, baseFrequency: 80, octaves: 5 }, filter: { Q: 2, type: 'lowpass', rolloff: -24 }, volume: baseVolume }).connect(compressor.current!);
                  break;
                case 'electric piano':
                    synth = new Tone.PolySynth(Tone.Synth, { oscillator: { type: 'fmsine' }, envelope: { attack: 0.02, decay: 1.5, sustain: 0.1, release: 2 }, volume: baseVolume - 2 }).connect(compressor.current!);
                    break;
                default: // Piano, Synth, Guitar, Pad etc.
                  synth = new Tone.PolySynth(Tone.Synth, { oscillator: { type: 'fmsine' }, envelope: { attack: 0.01, decay: 0.1, sustain: 0.3, release: 1 }, volume: baseVolume - 2 }).connect(compressor.current!);
                  break;
              }
              synths.current.set(partData.instrument, synth);
              
              const tonePart = new Tone.Part((time, note) => {
                  const currentSynth = synths.current.get(partData.instrument);
                  if (currentSynth) {
                      currentSynth.triggerAttackRelease(note.note.split(' '), note.duration, time);
                  }
              }, partData.notes).start(0);

              tonePart.loop = false; // Disable loop to rely on onNext for next song
              toneParts.current.push(tonePart);
          });

          const tempo = post.tempo;
          if (tempo === 'slow') {
            Tone.Transport.bpm.value = 80;
          } else if (tempo === 'fast') {
            Tone.Transport.bpm.value = 160;
          } else {
            Tone.Transport.bpm.value = 120;
          }
          
          Tone.Transport.loop = isLooping && totalDuration > 0;
          Tone.Transport.loopEnd = isLooping ? totalDuration : 0;

          if (!isLooping) {
            Tone.Transport.scheduleOnce((time) => {
                Tone.Draw.schedule(() => {
                  if (Tone.Transport.state === 'started' && !isLast) {
                      onNext();
                  } else {
                      handlePlayPause(); // Stop at the end of the last song
                  }
                }, time);
            }, totalDuration);
          }

          Tone.Transport.start();
          setIsPlayerActive(true);
          progressAnimationRef.current = requestAnimationFrame(updateProgress);
      };
      setupAndPlay();
    } else {
      cleanup();
    }

    return () => {
      cleanup();
    };
  }, [isPlaying, parts, cleanup, onNext, isLast, updateProgress, post.tempo, totalDuration, isLooping]);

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
    setLikeCount((prevCount: number) => prevCount + (newLikedState ? 1 : -1));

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
        setIsLiked(!newLikedState);
        setLikeCount((prevCount: number) => prevCount - (newLikedState ? 1 : -1));
        console.error("Like transaction failed: ", e);
    } finally {
        setIsLikeProcessing(false);
    }
  };

  const getAuthorDisplayName = () => {
    if (post.authorDisplayName) return post.authorDisplayName;
    if (post.authorEmail) return post.authorEmail.split('@')[0];
    return '匿名ユーザー';
  };
  
  return (
    <div className={cn("relative flex h-full w-full flex-col overflow-hidden text-white", getMoodColors(post.mood))}>
       {/* Top Controls - Fixed */}
       <div className="absolute top-0 left-0 right-0 z-20 flex items-center justify-end p-3 sm:p-4">
           <Button variant="ghost" size="icon" onClick={onMuteToggle} className="rounded-full bg-black/20 text-white/90 hover:bg-white/10 hover:text-white">
               {isMuted ? <VolumeX className="w-6 h-6" /> : <Volume2 className="w-6 h-6" />}
           </Button>
       </div>

       {/* Main Content Area */}
       <main className="relative z-10 flex flex-1 flex-col justify-end p-4 pb-28 sm:p-6 sm:pb-36">
           {/* Song Info - Bottom Overlay */}
           <div className="space-y-4">
               {/* Author & Title */}
               <div className="flex items-end gap-3">
                   <Avatar className="h-16 w-16 sm:h-20 sm:w-20 border-2 border-white/70">
                       <AvatarImage src={post.authorPhotoURL} />
                       <AvatarFallback><UserIcon /></AvatarFallback>
                   </Avatar>
                   <div className="flex-1 min-w-0">
                       <p className="text-xs uppercase tracking-[0.3em] text-white/60">@{getAuthorDisplayName()}</p>
                       <h2 className="font-headline text-2xl sm:text-4xl font-semibold text-white drop-shadow-md truncate">{post.title}</h2>
                   </div>
               </div>

               {/* Metadata - Mood, Genre, Tags */}
               <div className="flex flex-wrap items-center gap-2">
                   <Badge variant="secondary" className="border border-white/10 bg-white/10 text-[11px] uppercase tracking-widest text-white/80">
                       {post.mood}
                   </Badge>
                   <Badge variant="secondary" className="border border-white/10 bg-white/10 text-[11px] uppercase tracking-widest text-white/80">
                       {post.genre}
                   </Badge>
                   {post.tags?.slice(0, 2).map((tag: string) => (
                       <Badge key={tag} variant="outline" className="border-white/40 text-[11px] uppercase tracking-widest text-white/80">
                           <Tag className="w-3 h-3 mr-1" />{tag}
                       </Badge>
                   ))}
               </div>

               {/* Instruments */}
               <div className="flex items-center gap-2 text-xs sm:text-sm text-white/80">
                   <Music className="h-4 w-4 flex-shrink-0" />
                   <p className="truncate">{parts.map((p: any) => p.instrument).join(', ')}</p>
               </div>

               {/* Progress Bar */}
               <div className='space-y-1'>
                   <Progress value={progress} className="h-1 bg-white/20 [&>*]:bg-white" />
                   <div className="flex justify-between font-mono text-[11px] text-white/70">
                       <span>{formatTime(currentTime)}</span>
                       <span>{formatTime(totalDuration)}</span>
                   </div>
               </div>

               {/* Controls - Horizontal Layout */}
               <div className="flex flex-wrap items-center justify-between gap-2 pt-3">
                   <div className="flex items-center gap-2">
                       <Button 
                           variant="ghost" 
                           size="icon" 
                           onClick={onPrev} 
                           disabled={isFirst} 
                           className="h-12 w-12 rounded-full bg-black/30 text-white/90 backdrop-blur disabled:opacity-40"
                       >
                           <SkipBack className="h-6 w-6" />
                       </Button>
                       <Button 
                           onClick={handlePlayPause} 
                           className="flex h-12 items-center gap-2 rounded-full bg-white px-6 text-sm font-semibold text-black shadow-glow hover:bg-white/90"
                       >
                           {isPlayerActive ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5" />}
                           <span>{isPlayerActive ? '一時停止' : '再生'}</span>
                       </Button>
                       <Button 
                           variant="ghost" 
                           size="icon" 
                           onClick={onNext} 
                           disabled={isLast} 
                           className="h-12 w-12 rounded-full bg-black/30 text-white/90 backdrop-blur disabled:opacity-40"
                       >
                           <SkipForward className="h-6 w-6" />
                       </Button>
                   </div>
                   <div className="flex items-center gap-2">
                       <Button 
                           variant="ghost" 
                           size="icon"
                           onClick={onLoopToggle}
                           className={cn("h-12 w-12 rounded-full bg-black/30 text-white/90 backdrop-blur transition", isLooping && "bg-primary text-primary-foreground")}
                       >
                           <RefreshCcw className="h-5 w-5" />
                       </Button>
                       <Button 
                           onClick={handleLikeToggle} 
                           disabled={!user || isLikeProcessing} 
                           className="h-12 w-12 rounded-full bg-black/30 text-white/90 backdrop-blur disabled:opacity-40"
                           variant="ghost"
                           size="icon"
                       >
                           <div className="flex flex-col items-center justify-center gap-0.5">
                               <Heart className={cn("h-5 w-5 transition-colors", isLiked ? "fill-red-500 text-red-500" : "")} />
                               <span className="text-[10px] font-semibold">{likeCount}</span>
                           </div>
                       </Button>
                   </div>
               </div>
           </div>
       </main>
       
    </div>
   );
}
