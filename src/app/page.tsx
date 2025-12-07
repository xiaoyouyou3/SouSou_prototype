
'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import * as Tone from 'tone';
import { useCollection, useFirestore, useMemoFirebase, useUser } from '@/firebase';
import { collection, query, orderBy, limit } from 'firebase/firestore';
import { ShortMusicPlayer } from '@/components/sousou/short-music-player';
import { Button } from '@/components/ui/button';

const POST_LIMIT = 50;

export default function FeedPage() {
  const { user, isUserLoading } = useUser();
  const firestore = useFirestore();
  const router = useRouter();
  const [posts, setPosts] = useState<any[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isMuted, setIsMuted] = useState(true);
  const containerRef = useRef<HTMLDivElement>(null);
  const isScrolling = useRef(false); // Ref to prevent rapid scrolling

  useEffect(() => {
    if (!isUserLoading && !user) {
      router.push('/login');
    }
  }, [user, isUserLoading, router]);

  useEffect(() => {
    try {
      const savedMuteState = localStorage.getItem('sousou-isMuted');
      if (savedMuteState !== null) {
        setIsMuted(JSON.parse(savedMuteState));
      }
    } catch (error) {
      console.error('Failed to load mute state from localStorage', error);
    }
  }, []);

  const toggleMute = useCallback(() => {
    setIsMuted(prev => {
      const newMuteState = !prev;
      try {
        localStorage.setItem('sousou-isMuted', JSON.stringify(newMuteState));
      } catch (error) {
        console.error('Failed to save mute state to localStorage', error);
      }
      return newMuteState;
    });
  }, []);

  const postsCollectionRef = useMemoFirebase(() => {
    return collection(firestore, 'public_posts');
  }, [firestore]);
  
  const postsQuery = useMemoFirebase(() => {
    if (!postsCollectionRef) return null;
    return query(postsCollectionRef, orderBy('createdAt', 'desc'), limit(POST_LIMIT));
  }, [postsCollectionRef]);

  const { data: fetchedPosts, isLoading: isLoadingPosts } = useCollection(postsQuery);

  const calculateDuration = (score: string) => {
    try {
      const parts = JSON.parse(score);
      let maxDuration = 0;
      parts.forEach((part: any) => {
        part.notes.forEach((note: any) => {
          const endTime = Tone.Time(note.time).toSeconds() + Tone.Time(note.duration).toSeconds();
          if (endTime > maxDuration) {
            maxDuration = endTime;
          }
        });
      });
      return maxDuration;
    } catch {
      return Infinity;
    }
  };

  useEffect(() => {
    if (fetchedPosts) {
      const shortPosts = fetchedPosts.filter(p => calculateDuration(p.score) < 30);
      setPosts(shortPosts);
    }
  }, [fetchedPosts]);

  const handleNext = useCallback(() => {
    setActiveIndex(prevIndex => Math.min(prevIndex + 1, posts.length - 1));
  }, [posts.length]);

  const handlePrev = useCallback(() => {
    setActiveIndex(prevIndex => Math.max(prevIndex - 1, 0));
  }, []);

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (isScrolling.current || posts.length === 0) return;
    isScrolling.current = true;

    if (e.deltaY > 5 && activeIndex < posts.length - 1) {
      handleNext();
    } else if (e.deltaY < -5 && activeIndex > 0) {
      handlePrev();
    }
    
    setTimeout(() => {
        isScrolling.current = false;
    }, 800); // Adjust this delay to prevent rapid-fire scrolling
  };
  
  useEffect(() => {
    Tone.getDestination().mute = isMuted;
  }, [isMuted]);
  
  const currentPost = posts[activeIndex];
  const isFirst = activeIndex === 0;
  const isLast = activeIndex === posts.length - 1;

  if (isUserLoading || isLoadingPosts) {
    return (
      <div className="flex h-screen w-full flex-col items-center justify-center">
        <div className="h-10 w-10 animate-spin rounded-full border-b-2 border-primary"></div>
        <p className="mt-4 text-muted-foreground">読み込み中...</p>
      </div>
    );
  }
  
  if (!user) {
    // This will be shown briefly before the redirect happens.
    return (
      <div className="flex h-screen w-full flex-col items-center justify-center">
        <div className="h-10 w-10 animate-spin rounded-full border-b-2 border-primary"></div>
        <p className="mt-4 text-muted-foreground">リダイレクト中...</p>
      </div>
    );
  }

  return (
    <div 
      className="relative h-screen w-screen overflow-hidden bg-background" 
      ref={containerRef}
      onWheel={handleWheel}
    >
      {posts.length === 0 && (
        <div className="h-full w-full flex flex-col items-center justify-center text-foreground text-center p-4">
            <p className="mb-4">再生できる短い曲がまだありません。</p>
            <Button variant="outline" onClick={() => router.push('/generate')}>
                最初の曲を作成する
            </Button>
        </div>
      )}
      
      {currentPost && (
         <ShortMusicPlayer
            key={currentPost.id}
            post={currentPost}
            isPlaying={true} // The active player is always playing
            onPrev={handlePrev}
            onNext={handleNext}
            isMuted={isMuted}
            onMuteToggle={toggleMute}
            isFirst={isFirst}
            isLast={isLast}
          />
      )}

    </div>
  );
}
