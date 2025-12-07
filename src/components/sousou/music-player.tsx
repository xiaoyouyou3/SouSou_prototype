'use client';

import { useState, useEffect, useMemo, useRef, useCallback, forwardRef, useImperativeHandle } from 'react';
import * as Tone from 'tone';
import { Play, Pause, StopCircle, RefreshCw, Music2, Timer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';
import { Badge } from '../ui/badge';
import { Progress } from '../ui/progress';
import { cn } from '@/lib/utils';

type NoteEvent = {
  time: string | number;
  note: string;
  duration: string;
};

type InstrumentPart = {
  instrument: string;
  notes: NoteEvent[];
};

interface MusicPlayerProps {
  title: string;
  parts: InstrumentPart[];
  mood?: string;
}

const formatTime = (seconds: number) => {
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = Math.floor(seconds % 60);
  return `${minutes.toString().padStart(2, '0')}:${remainingSeconds.toString().padStart(2, '0')}`;
};

const getMoodColors = (mood?: string) => {
    switch (mood) {
        case 'happy':
            return 'bg-yellow-100/50 dark:bg-yellow-900/20 border-yellow-200 dark:border-yellow-800/50';
        case 'sad':
            return 'bg-blue-100/50 dark:bg-blue-900/20 border-blue-200 dark:border-blue-800/50';
        case 'energetic':
            return 'bg-orange-100/50 dark:bg-orange-900/20 border-orange-200 dark:border-orange-800/50';
        case 'calm':
            return 'bg-green-100/50 dark:bg-green-900/20 border-green-200 dark:border-green-800/50';
        case 'romantic':
            return 'bg-rose-100/50 dark:bg-rose-900/20 border-rose-200 dark:border-rose-800/50';
        case 'epic':
            return 'bg-purple-100/50 dark:bg-purple-900/20 border-purple-200 dark:border-purple-800/50';
        case 'mysterious':
            return 'bg-indigo-100/50 dark:bg-indigo-900/20 border-indigo-200 dark:border-indigo-800/50';
        case 'uplifting':
            return 'bg-cyan-100/50 dark:bg-cyan-900/20 border-cyan-200 dark:border-cyan-800/50';
        default:
            return '';
    }
};

const MusicPlayer = forwardRef<{ stop: () => void }, MusicPlayerProps>(({ title, parts, mood }, ref) => {
  const { toast } = useToast();
  const [isPlaying, setIsPlaying] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const [progress, setProgress] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [isEngineLoading, setIsEngineLoading] = useState(true);

  const synths = useRef<Map<string, Tone.PolySynth>>(new Map());
  const toneParts = useRef<Tone.Part[]>([]);
  const compressor = useRef<Tone.Compressor | null>(null);

  const progressAnimationRef = useRef<number>();

  const isValidTime = (time: string | number) => {
    try {
      if (typeof time === 'number') return time >= 0;
      return Tone.Time(time).toSeconds() >= 0;
    } catch {
      return false;
    }
  };

  const validatedParts = useMemo<InstrumentPart[]>(() => {
    if (!Array.isArray(parts)) {
      toast({
        variant: 'destructive',
        title: '無効な音楽データ',
        description: 'AIが無効な形式の楽譜を返しました。',
      });
      return [];
    }
    return parts
      .map(part => ({
        ...part,
        notes: (part.notes || []).filter(
          n => 
            n && 
            (typeof n.time === 'string' || typeof n.time === 'number') &&
            typeof n.note === 'string' &&
            typeof n.duration === 'string' &&
            isValidTime(n.time) &&
            isValidTime(n.duration)
        ),
      }))
      .filter(part => part.notes.length > 0);
  }, [parts, toast]);
  
  const totalDuration = useMemo(() => {
    if (validatedParts.length === 0) return 0;
    let maxDuration = 0;
    try {
      validatedParts.forEach(part => {
        part.notes.forEach(note => {
          const startTime = typeof note.time === 'number' ? note.time : Tone.Time(note.time).toSeconds();
          const endTime = startTime + Tone.Time(note.duration).toSeconds();
          if (endTime > maxDuration) {
            maxDuration = endTime;
          }
        });
      });
    } catch (e) {
      console.error("Error calculating duration:", e);
      return 60; // fallback
    }
    return maxDuration;
  }, [validatedParts]);

  const instrumentNames = useMemo(() => validatedParts.map(p => p.instrument), [validatedParts]);

  const resetState = useCallback(() => {
    setIsPlaying(false);
    setProgress(0);
    setCurrentTime(0);
    if (progressAnimationRef.current) {
        cancelAnimationFrame(progressAnimationRef.current);
    }
  }, []);
  
  const cleanup = useCallback(() => {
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
    resetState();
    setIsReady(false);
  }, [resetState]);
  
  const updateProgress = useCallback(() => {
    if (totalDuration > 0 && Tone.Transport.state === 'started') {
      const currentSeconds = Tone.Transport.seconds;
      setCurrentTime(currentSeconds);
      setProgress((currentSeconds / totalDuration) * 100);
      progressAnimationRef.current = requestAnimationFrame(updateProgress);
    }
  }, [totalDuration]);

  useImperativeHandle(ref, () => ({
      stop: () => {
          if (Tone.Transport.state !== 'stopped') {
              Tone.Transport.stop();
          }
      },
  }));

  useEffect(() => {
    const setup = async () => {
      setIsReady(false);
      setIsEngineLoading(true);
      cleanup();
      
      if (validatedParts.length === 0) {
          setIsEngineLoading(false);
          return;
      }

      await Tone.start();
      
      compressor.current = new Tone.Compressor(-12, 4).toDestination();

      validatedParts.forEach(partData => {
        let synth: any;
        const baseVolume = -22 - (validatedParts.length > 1 ? 4 : 0);
        
        switch (partData.instrument.toLowerCase()) {
          case 'drums':
            synth = new Tone.PolySynth(Tone.MembraneSynth, { pitchDecay: 0.05, octaves: 10, oscillator: { type: 'sine' }, envelope: { attack: 0.001, decay: 0.4, sustain: 0.01, release: 1.4, attackCurve: 'exponential' }, volume: baseVolume }).connect(compressor.current!);
            break;
          case 'bass':
             synth = new Tone.PolySynth(Tone.MonoSynth, { oscillator: { type: "fmsquare", modulationType: "sawtooth", modulationIndex: 0.2, harmonicity: 3.4 }, envelope: { attack: 0.01, decay: 0.1, sustain: 0.6, release: 0.5 }, filterEnvelope: { attack: 0.01, decay: 0.1, sustain: 0.8, release: 0.5, baseFrequency: 80, octaves: 5 }, filter: { Q: 2, type: 'lowpass', rolloff: -24 }, volume: baseVolume }).connect(compressor.current!);
            break;
          default:
            synth = new Tone.PolySynth(Tone.Synth, { oscillator: { type: 'fmsine' }, envelope: { attack: 0.01, decay: 0.1, sustain: 0.3, release: 1 }, volume: baseVolume - 2 }).connect(compressor.current!);
            break;
        }
        synths.current.set(partData.instrument, synth);
        
        const part = new Tone.Part<NoteEvent>((time, note) => {
          const currentSynth = synths.current.get(partData.instrument);
          if (currentSynth) {
            currentSynth.triggerAttackRelease(note.note.split(' '), note.duration, time);
          }
        }, partData.notes).start(0);

        part.loop = false;
        toneParts.current.push(part);
      });
      
      Tone.Transport.on('stop', () => {
        if (progressAnimationRef.current) cancelAnimationFrame(progressAnimationRef.current);
        resetState();
      });
      Tone.Transport.on('pause', () => {
        if (progressAnimationRef.current) cancelAnimationFrame(progressAnimationRef.current);
        setIsPlaying(false);
      });
      Tone.Transport.on('start', () => {
          setIsPlaying(true);
          progressAnimationRef.current = requestAnimationFrame(updateProgress);
      });
      
      Tone.Transport.scheduleOnce(time => {
          Tone.Draw.schedule(() => {
              if (Tone.Transport.state === 'started') {
                  handleStop();
              }
          }, time);
      }, totalDuration);
      
      setIsReady(true);
      setIsEngineLoading(false);
    }
    
    setup();

    return () => {
      cleanup();
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [parts]); // Re-setup only when the external `parts` prop changes.


  const handlePlayPause = async () => {
    if (!isReady || isEngineLoading) return;
    
    if (Tone.context.state !== 'running') {
      await Tone.start();
    }
    
    if (Tone.Transport.state === 'started') {
      Tone.Transport.pause();
    } else {
      Tone.Transport.start();
    }
  };

  const handleStop = () => {
    if (!isReady) return;
    Tone.Transport.stop();
  };

  const handleRestart = async () => {
    if (!isReady) return;
    handleStop();
    setTimeout(() => handlePlayPause(), 100);
  }
  
  if (validatedParts.length === 0) return null;

  return (
    <Card className={cn("shadow-lg transition-colors", getMoodColors(mood))}>
      <CardHeader>
        <CardTitle className="text-2xl font-headline">生成された楽曲</CardTitle>
        <CardDescription className="text-lg font-semibold">{title}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="w-full overflow-x-auto rounded-lg border bg-background/50 p-4">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <Music2 className="h-10 w-10 text-primary" />
              <div className="flex flex-col">
                <span className="text-muted-foreground">楽器構成:</span>
                <div className="flex flex-wrap gap-2 pt-1">
                  {instrumentNames.map(name => (
                    <Badge key={name} variant="secondary">{name}</Badge>
                  ))}
                </div>
              </div>
            </div>
             <div className="flex items-center gap-2 text-muted-foreground">
                <Timer className="h-5 w-5" />
                <span className="font-mono text-sm">{formatTime(totalDuration)}</span>
            </div>
          </div>
        </div>

        <div className="space-y-3">
            <Progress value={progress} className="w-full" />
            <div className="flex justify-end">
                <span className="font-mono text-sm text-muted-foreground">
                    {formatTime(currentTime)} / {formatTime(totalDuration)}
                </span>
            </div>
        </div>

        <div className="flex items-center justify-center space-x-4">
          <Button onClick={handlePlayPause} size="lg" className="w-28" disabled={!isReady || isEngineLoading}>
            {isEngineLoading ? (
              <div className="h-4 w-4 animate-spin rounded-full border-b-2 border-current"></div>
            ) : isPlaying ? <Pause /> : <Play />}
            <span className="ml-2">{isEngineLoading ? '準備中' : isPlaying ? '一時停止' : '再生'}</span>
          </Button>
          <Button onClick={handleStop} size="lg" variant="outline" disabled={!isReady || !isPlaying}>
            <StopCircle />
          </Button>
          <Button onClick={handleRestart} size="lg" variant="outline" disabled={!isReady || isEngineLoading}>
            <RefreshCw />
          </Button>
        </div>
      </CardContent>
    </Card>
  );
});

MusicPlayer.displayName = 'MusicPlayer';
export default MusicPlayer;
