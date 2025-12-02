'use client';

import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import * as Tone from 'tone';
import { Play, Pause, StopCircle, RefreshCw, Music2, Timer, Cog } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';
import { Badge } from '../ui/badge';
import { Progress } from '../ui/progress';
import * as JSS from 'js-synthesizer';
import { convertPartsToMidi } from '@/lib/midi-converter';
import { Label } from '../ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';

type NoteEvent = {
  time: string | number; // Can now accept numbers from stitching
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
}

type AudioEngine = 'tonejs' | 'jssynthesizer';

const formatTime = (seconds: number) => {
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = Math.floor(seconds % 60);
  return `${minutes.toString().padStart(2, '0')}:${remainingSeconds.toString().padStart(2, '0')}`;
};

// A free, small, and decent-quality SoundFont for general MIDI playback.
const SOUNDFONT_URL = 'https://storage.googleapis.com/magentadata/js/soundfonts/sgm_plus/sgm_plus.sf2';

export default function MusicPlayer({ title, parts }: MusicPlayerProps) {
  const { toast } = useToast();
  const [isPlaying, setIsPlaying] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const [progress, setProgress] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [engine, setEngine] = useState<AudioEngine>('tonejs');
  const [soundFontLoaded, setSoundFontLoaded] = useState(false);
  const [isEngineLoading, setIsEngineLoading] = useState(true);

  // Tone.js refs
  const toneSynths = useRef<Map<string, Tone.PolySynth>>(new Map());
  const toneParts = useRef<Tone.Part[]>([]);
  const toneCompressor = useRef<Tone.Compressor | null>(null);

  // JS-Synthesizer refs
  const jssAudioContext = useRef<AudioContext | null>(null);
  const jssSynthesizer = useRef<JSS.Synthesizer | null>(null);
  const jssAudioNode = useRef<JSS.AudioWorkletNodeSynthesizer | null>(null);

  const progressAnimationRef = useRef<number>();
  const midiData = useRef<Uint8Array | null>(null);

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
            isValidTime(n.duration) &&
            Tone.Time(n.duration).toSeconds() > 0.01 // Very short notes can cause clicks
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
  
  const cleanupTone = useCallback(() => {
    if (Tone.Transport.state !== 'stopped') {
        Tone.Transport.stop();
        Tone.Transport.cancel();
    }
    toneParts.current.forEach(p => p.dispose());
    toneSynths.current.forEach(s => s.dispose());
    toneCompressor.current?.dispose();
    toneParts.current = [];
    toneSynths.current.clear();
    toneCompressor.current = null;
  }, []);

  const cleanupJss = useCallback(() => {
    if (jssSynthesizer.current) {
        jssSynthesizer.current.reset();
        // jssSynthesizer.current.close(); // close is not available in the new version
        jssSynthesizer.current = null;
    }
    if (jssAudioNode.current) {
        jssAudioNode.current.disconnect();
        // jssAudioNode.current.close(); // close is not available in the new version
        jssAudioNode.current = null;
    }
    if (jssAudioContext.current && jssAudioContext.current.state !== 'closed') {
        jssAudioContext.current.close();
        jssAudioContext.current = null;
    }
  }, []);

  // One cleanup to rule them all
  const cleanupEngines = useCallback(() => {
    cleanupTone();
    cleanupJss();
    resetState();
    setIsReady(false);
    console.log('All audio engines cleaned up.');
  }, [cleanupTone, cleanupJss, resetState]);
  
  const updateProgress = useCallback(() => {
    if (totalDuration > 0) {
      let currentSeconds = 0;
      let engineIsPlaying = false;

      if (engine === 'tonejs' && Tone.Transport.state === 'started') {
        currentSeconds = Tone.Transport.seconds;
        engineIsPlaying = true;
      } else if (engine === 'jssynthesizer' && jssSynthesizer.current?.getTick() ?? -1 > -1) {
        const tick = jssSynthesizer.current!.getTick();
        currentSeconds = tick / jssSynthesizer.current!.getSampleRate();
        engineIsPlaying = currentSeconds < totalDuration;
      }

      if (engineIsPlaying) {
        setCurrentTime(currentSeconds);
        setProgress((currentSeconds / totalDuration) * 100);
        progressAnimationRef.current = requestAnimationFrame(updateProgress);
      } else {
        if (isPlaying) {
            handleStop();
        }
      }
    }
  }, [totalDuration, engine, isPlaying]);


  const setupTone = useCallback(async () => {
    setIsReady(false);
    setIsEngineLoading(true);
    cleanupEngines();
    if (validatedParts.length === 0) {
        setIsEngineLoading(false);
        return;
    }

    if (Tone.context.state !== 'running') {
      await Tone.start();
    }
    
    toneCompressor.current = new Tone.Compressor(-12, 4).toDestination();

    validatedParts.forEach(partData => {
      let synth: any;
      const baseVolume = -22 - (validatedParts.length > 1 ? 4 : 0);
      switch (partData.instrument.toLowerCase()) {
        case 'drums':
          synth = new Tone.PolySynth(Tone.MembraneSynth, { pitchDecay: 0.02, octaves: 8, oscillator: { type: 'sine' }, envelope: { attack: 0.005, decay: 0.3, sustain: 0.01, release: 0.8, attackCurve: 'exponential' }, volume: baseVolume - 2 }).connect(toneCompressor.current!);
          break;
        case 'bass':
           synth = new Tone.PolySynth(Tone.MonoSynth, { oscillator: { type: "fmsquare", modulationType: "sawtooth", modulationIndex: 0.2, harmonicity: 3.4 }, envelope: { attack: 0.01, decay: 0.1, sustain: 0.4, release: 1 }, filterEnvelope: { attack: 0.02, decay: 0.1, sustain: 0.6, release: 1, baseFrequency: 60, octaves: 4 }, filter: { Q: 2, type: 'lowpass', rolloff: -24 }, volume: baseVolume }).connect(toneCompressor.current!);
          break;
        default:
          synth = new Tone.PolySynth(Tone.Synth, { oscillator: { type: 'fmsine' }, envelope: { attack: 0.02, decay: 0.2, sustain: 0.2, release: 0.5 }, volume: baseVolume - 4 }).connect(toneCompressor.current!);
          break;
      }
      toneSynths.current.set(partData.instrument, synth);
      
      const tonePart = new Tone.Part<NoteEvent>((time, note) => {
        const currentSynth = toneSynths.current.get(partData.instrument);
        if (currentSynth) {
          currentSynth.triggerAttackRelease(note.note.split(' '), note.duration, time);
        }
      }, partData.notes).start(0);

      tonePart.loop = false;
      toneParts.current.push(tonePart);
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
            if (Tone.Transport.state === 'started') Tone.Transport.stop();
        }, time);
    }, totalDuration);
    
    setIsReady(true);
    setIsEngineLoading(false);
  }, [validatedParts, cleanupEngines, totalDuration, updateProgress, resetState]);

  const setupJss = useCallback(async () => {
    setIsReady(false);
    setIsEngineLoading(true);
    cleanupEngines();
    
    if (validatedParts.length === 0) {
        setIsEngineLoading(false);
        return;
    }
    
    try {
        await JSS.Synthesizer.waitForWasmInitialized();
        const context = new AudioContext();
        jssAudioContext.current = context;

        const synthesizer = new JSS.Synthesizer();
        await synthesizer.loadSoundFont(SOUNDFONT_URL);
        jssSynthesizer.current = synthesizer;
        setSoundFontLoaded(true);

        const node = new JSS.AudioWorkletNodeSynthesizer(context);
        await node.loadSynthesizer(synthesizer);
        node.connect(context.destination);
        jssAudioNode.current = node;

        midiData.current = convertPartsToMidi(validatedParts);
        
        setIsReady(true);
    } catch (error) {
        console.error('Failed to initialize JS-Synthesizer:', error);
        toast({
            variant: 'destructive',
            title: 'シンセサイザーエラー',
            description: '音源の読み込みに失敗しました。',
        });
    } finally {
        setIsEngineLoading(false);
    }
  }, [validatedParts, cleanupEngines, toast]);
  
  useEffect(() => {
    // This effect now strictly handles setup and cleanup when parts change.
    if (parts && parts.length > 0) {
      if (engine === 'tonejs') {
        setupTone();
      } else {
        setupJss();
      }
    }
    
    return () => {
      cleanupEngines();
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [parts, engine]); // Re-setup when parts or engine change


  const handlePlayPause = async () => {
    if (!isReady || isEngineLoading) return;
    
    if (engine === 'tonejs') {
        if (Tone.context.state !== 'running') await Tone.start();
        if (Tone.Transport.state === 'started') {
          Tone.Transport.pause();
        } else {
          Tone.Transport.start();
        }
    } else { // jssynthesizer
        if (!jssAudioContext.current || !jssSynthesizer.current || !midiData.current) return;
        if (jssAudioContext.current.state === 'suspended') {
            await jssAudioContext.current.resume();
        }
        
        if (isPlaying) { // Pausing
            jssSynthesizer.current.pause();
            setIsPlaying(false);
            if (progressAnimationRef.current) cancelAnimationFrame(progressAnimationRef.current);
        } else { // Playing
            if (currentTime > 0) { // Resuming
                jssSynthesizer.current.resume();
            } else { // Starting from beginning
                await jssSynthesizer.current.play(midiData.current, false);
            }
            setIsPlaying(true);
            progressAnimationRef.current = requestAnimationFrame(updateProgress);
        }
    }
  };

  const handleStop = () => {
    if (!isReady) return;
    if (engine === 'tonejs') {
      Tone.Transport.stop();
    } else {
      jssSynthesizer.current?.reset();
      resetState();
    }
  };

  const handleRestart = async () => {
    if (!isReady) return;
    handleStop();
    // Give a slight delay for stop to process before starting
    setTimeout(() => handlePlayPause(), 100);
  }
  
  if (validatedParts.length === 0) return null;

  return (
    <Card className="shadow-lg">
      <CardHeader>
        <CardTitle className="text-2xl font-headline">生成された楽曲</CardTitle>
        <CardDescription className="text-lg font-semibold text-primary">{title}</CardDescription>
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
            {isPlaying ? <Pause /> : <Play />}
            <span className="ml-2">{isPlaying ? '一時停止' : '再生'}</span>
          </Button>
          <Button onClick={handleStop} size="lg" variant="outline" disabled={!isReady || !isPlaying}>
            <StopCircle />
          </Button>
          <Button onClick={handleRestart} size="lg" variant="outline" disabled={!isReady || isEngineLoading}>
            <RefreshCw />
          </Button>
        </div>

         <div className="flex items-center justify-center gap-4 pt-4">
            <Label htmlFor="audio-engine" className="flex items-center gap-2 text-muted-foreground">
              <Cog className="h-4 w-4" />
              <span>再生エンジン</span>
            </Label>
            <Select 
              value={engine} 
              onValueChange={(value) => setEngine(value as AudioEngine)}
              disabled={isEngineLoading || isPlaying}
            >
              <SelectTrigger id="audio-engine" className="w-[200px]">
                <SelectValue placeholder="エンジンを選択" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="tonejs">Tone.js (標準)</SelectItem>
                <SelectItem value="jssynthesizer">
                    <div className="flex items-center gap-2">
                        <span>JS-Synthesizer</span>
                        {engine === 'jssynthesizer' && isEngineLoading && !soundFontLoaded && <div className="h-4 w-4 animate-spin rounded-full border-b-2 border-primary"></div> }
                    </div>
                </SelectItem>
              </SelectContent>
            </Select>
        </div>
        {isEngineLoading && (
            <div className="text-center text-sm text-muted-foreground">
                {engine === 'tonejs' ? 'Tone.jsを準備中...' : '高音質音源を読み込み中...'}
            </div>
        )}
      </CardContent>
    </Card>
  );
}

    
