'use client';

import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import * as Tone from 'tone';
import { Play, Pause, Music, User as UserIcon, Tag, Heart, Volume2, VolumeX, SkipForward, SkipBack } from 'lucide-react';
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

export function ShortMusicPlayer({ post, isPlaying, onPrev, onNext, isMuted, onMuteToggle, isFirst, isLast }: ShortMusicPlayerProps) {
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
          
          Tone.Transport.scheduleOnce((time) => {
              Tone.Draw.schedule(() => {
                if (Tone.Transport.state === 'started' && !isLast) {
                    onNext();
                } else {
                    handlePlayPause(); // Stop at the end of the last song
                }
              }, time);
          }, totalDuration);
          
          Tone.Transport.start();
          setIsPlayerActive(true);
          progressAnimationRef.current = requestAnimationFrame(updateProgress);
      };
      setupAndPlay();
    } else {
      cleanup();
    }

    return cleanup;
  }, [isPlaying, post.score, post.tempo, cleanup, onNext, parts, totalDuration, updateProgress, isLast]);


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
        setIsLiked(!newLikedState);
        setLikeCount(prev => prev - (newLikedState ? 1 : -1));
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
    <div className={cn("h-full w-full flex flex-col text-foreground bg-gradient-to-b", getMoodColors(post.mood))}>
       {/* Top content area */}
       <main className="flex-grow p-4 md:p-8 space-y-4 z-10 flex flex-col justify-end">
           {/* Mute button now part of the main flow */}
           <div className="absolute top-4 right-4 flex items-center justify-end">
               <Button variant="ghost" size="icon" onClick={onMuteToggle} className="text-white/90 hover:bg-white/10 hover:text-white">
                   {isMuted ? <VolumeX /> : <Volume2 />}
               </Button>
           </div>
           
           {/* Song Info */}
           <div className="space-y-4 bg-black/30 backdrop-blur-sm p-4 rounded-lg border border-white/10">
               <div className="flex items-center gap-3">
                   <Avatar className="h-12 w-12 border-2 border-white">
                       <AvatarImage src={post.authorPhotoURL} />
                       <AvatarFallback><UserIcon /></AvatarFallback>
                   </Avatar>
                   <div>
                       <p className="font-semibold text-lg text-white/90">{getAuthorDisplayName()}</p>
                       <h2 className="font-bold text-2xl text-white">{post.title}</h2>
                   </div>
               </div>

               <div className="flex flex-wrap items-center gap-2">
                   <Badge variant="secondary">{post.mood}</Badge>
                   <Badge variant="secondary">{post.genre}</Badge>
                   {post.tags?.map((tag: string) => <Badge key={tag} variant="outline" className="text-white border-white/50"><Tag className="w-3 h-3 mr-1" />{tag}</Badge>)}
               </div>

               <div className="flex items-center gap-4">
                   <Music className="h-5 w-5 text-white/80" />
                   <p className="text-sm text-white/90">{parts.map((p: any) => p.instrument).join(', ')}</p>
               </div>
               <div className='space-y-1'>
                 <Progress value={progress} className="h-1 bg-white/20 [&>*]:bg-white" />
                 <div className="flex justify-end font-mono text-xs text-white/80">
                   <span>{formatTime(currentTime)}</span> / <span>{formatTime(totalDuration)}</span>
                 </div>
               </div>
           </div>

           {/* Controls */}
           <div className="flex items-center justify-center gap-4">
                <Button variant="ghost" size="icon" onClick={onPrev} disabled={isFirst} className="text-white/90 hover:bg-white/10 hover:text-white bg-black/30 w-16 h-16 rounded-full disabled:opacity-50 disabled:hover:bg-black/30">
                   <SkipBack className="w-8 h-8" />
               </Button>
                <Button onClick={handlePlayPause} size="lg" className="w-32 bg-white/90 text-black hover:bg-white">
                   {isPlayerActive ? <Pause /> : <Play />}
                   <span className="ml-2">{isPlayerActive ? '一時停止' : '再生'}</span>
               </Button>
               <Button variant="ghost" size="icon" onClick={onNext} disabled={isLast} className="text-white/90 hover:bg-white/10 hover:text-white bg-black/30 w-16 h-16 rounded-full disabled:opacity-50 disabled:hover:bg-black/30">
                   <SkipForward className="w-8 h-8" />
               </Button>
               <Button onClick={handleLikeToggle} disabled={!user || isLikeProcessing} size="lg" variant="outline" className="bg-transparent text-white border-white/50 hover:bg-white/10 hover:text-white">
                   <Heart className={cn("transition-colors", isLiked ? "fill-red-500 text-red-500" : "")} />
                   <span className="ml-2">{likeCount}</span>
               </Button>
           </div>
       </main>
       
       {/* Bottom Navigation */}
       <AppHeader />
   </div>
  );
}

// NOTE: AppHeader is defined here to avoid circular dependency issues and keep player self-contained.
// In a real app, this might be handled differently (e.g., global layout).
import { LogIn, LogOut, Compass, Home, SquarePen, UserCircle } from 'lucide-react';
import { useAuth } from '@/firebase';
import { usePathname, useRouter } from 'next/navigation';

function AppHeader() {
  const { user, isUserLoading } = useUser();
  const auth = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  const handleLogout = async () => {
    await auth.signOut();
    router.push('/login');
  };
  
  const navLinks = [
    { href: '/', label: 'フィード', icon: Home },
    { href: '/discover', label: '発見', icon: Compass },
    { href: '/generate', label: '音楽生成', icon: SquarePen },
    { href: '/mypage', label: 'マイページ', icon: UserCircle },
  ];

 return (
    <footer className="flex-none z-10 flex w-full items-center justify-center border-t border-white/10 bg-black/30 p-2 backdrop-blur-sm">
      <nav className="flex w-full items-center justify-around">
        {navLinks.map(link => {
          const Icon = link.icon;
          // The root path '/' now corresponds to the feed, which is this player.
          // We don't want to show a link to the page we are already on.
          if (pathname === link.href) return null;
          return (
            <Button
              key={link.href}
              variant="ghost"
              size="sm"
              onClick={() => router.push(link.href)}
              className={cn(
                "flex h-auto flex-col items-center justify-center gap-1 p-2 text-white/70 hover:text-white"
              )}
            >
              <Icon className="h-6 w-6" />
              <span className="text-xs">{link.label}</span>
            </Button>
          );
        })}
         {isUserLoading ? (
          <div className="h-9 w-9 animate-pulse rounded-md bg-white/20"></div>
        ) : user ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={handleLogout}
            className={cn(
              "flex h-auto flex-col items-center justify-center gap-1 p-2 text-white/70 hover:text-white"
            )}
          >
            <LogOut className="h-6 w-6" />
            <span className="text-xs">ログアウト</span>
          </Button>
        ) : (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => router.push('/login')}
            className={cn(
              "flex h-auto flex-col items-center justify-center gap-1 p-2 text-white/70 hover:text-white"
            )}
          >
            <LogIn className="h-6 w-6" />
            <span className="text-xs">ログイン</span>
          </Button>
        )}
      </nav>
    </footer>
  );
}
