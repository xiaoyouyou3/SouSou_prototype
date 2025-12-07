'use client';

import { useState, useEffect, useCallback } from 'react';
import * as Tone from 'tone';
import { Volume2, VolumeX } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function MuteButton() {
  const [isMuted, setIsMuted] = useState(true);

  useEffect(() => {
    try {
      const savedMuteState = localStorage.getItem('sousou-isMuted');
      const initialMuteState = savedMuteState !== null ? JSON.parse(savedMuteState) : true;
      setIsMuted(initialMuteState);
      Tone.getDestination().mute = initialMuteState;
    } catch (error) {
      console.error('Failed to load mute state from localStorage', error);
      Tone.getDestination().mute = true;
    }
  }, []);

  const toggleMute = useCallback(() => {
    setIsMuted(prev => {
      const newMuteState = !prev;
      try {
        localStorage.setItem('sousou-isMuted', JSON.stringify(newMuteState));
        Tone.getDestination().mute = newMuteState;
      } catch (error) {
        console.error('Failed to save mute state to localStorage', error);
      }
      return newMuteState;
    });
  }, []);

  return (
    <div className="absolute top-4 right-4 z-20">
        <Button variant="ghost" size="icon" onClick={toggleMute} className="text-foreground/70 hover:bg-muted/50 hover:text-foreground">
            {isMuted ? <VolumeX /> : <Volume2 />}
        </Button>
    </div>
  );
}
