
'use client';

import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import * as Tone from 'tone';
import { useCollection, useFirestore, useMemoFirebase, useUser } from '@/firebase';
import { collection, query, where, orderBy, limit } from 'firebase/firestore';
import { ShortMusicPlayer } from '@/components/sousou/short-music-player';
import { ArrowLeft, Volume2, VolumeX } from 'lucide-react';
import { Button } from '@/components/ui/button';

const POST_LIMIT = 50;

export default function ShortsPage() {
  const firestore = useFirestore();
  const { user, isUserLoading } = useUser();
  const router = useRouter();
  const [posts, setPosts] = useState<any[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isMuted, setIsMuted] = useState(true);
  const containerRef = useRef<HTMLDivElement>(null);
  const postRefs = useRef<(HTMLDivElement | null)[]>([]);

  const { data: fetchedPosts, isLoading: isLoadingPosts } = useCollection(useMemoFirebase(() => {
    if (!user) return null;
    return query(
      collection(firestore, `users/${user.uid}/posts`),
      orderBy('createdAt', 'desc'),
      limit(POST_LIMIT)
    );
  }, [user, firestore]));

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

  const observer = useRef<IntersectionObserver | null>(null);

  const handleNext = useCallback(() => {
    setActiveIndex(prevIndex => (prevIndex + 1) % posts.length);
  }, [posts.length]);

  useEffect(() => {
    const postElement = postRefs.current[activeIndex];
    if (postElement) {
      postElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [activeIndex]);

  useEffect(() => {
    if (observer.current) observer.current.disconnect();

    const options = {
      root: null,
      rootMargin: '0px',
      threshold: 0.5,
    };

    observer.current = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          const index = parseInt(entry.target.getAttribute('data-index') || '0', 10);
          setActiveIndex(index);
        }
      });
    }, options);

    postRefs.current.forEach(post => {
      if (post) observer.current?.observe(post);
    });

    return () => {
      if (observer.current) {
        observer.current.disconnect();
      }
    };
  }, [posts]);

  useEffect(() => {
    Tone.getDestination().mute = isMuted;
  }, [isMuted]);

  if (isUserLoading || isLoadingPosts) {
    return (
      <div className="h-full w-full flex flex-col items-center justify-center text-foreground">
        <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-primary"></div>
        <p className="mt-4">楽曲を読み込み中...</p>
      </div>
    );
  }

  if (!user) {
    return (
        <div className="h-full w-full flex flex-col items-center justify-center text-foreground">
            <p>ログインしていません。リダイレクト中...</p>
        </div>
    );
  }
  
  if (posts.length === 0) {
    return (
        <div className="h-full w-full flex flex-col items-center justify-center text-foreground text-center p-4 sm:p-6">
          <div className="mb-4 text-4xl sm:text-5xl">🎵</div>
          <p className="mb-4 text-base sm:text-lg font-medium">再生できる短い曲がまだありません。</p>
          <p className="mb-6 text-sm sm:text-base text-muted-foreground">最初の曲を作成して、シェアしましょう！</p>
          <Button onClick={() => router.push('/generate')} className="w-full sm:w-auto">
            最初の曲を作成する
          </Button>
        </div>
    )
  }

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-background snap-y snap-mandatory" ref={containerRef}>
      {posts.map((post, index) => (
        <div
          key={post.id}
          ref={el => postRefs.current[index] = el}
          data-index={index}
          className="h-full w-full snap-center flex-shrink-0"
        >
          <ShortMusicPlayer
            post={post}
            isPlaying={index === activeIndex}
            onPrev={() => setActiveIndex(i => Math.max(0, i-1))}
            onNext={() => setActiveIndex(i => Math.min(posts.length - 1, i + 1))}
            isMuted={isMuted}
            onMuteToggle={toggleMute}
            isFirst={index === 0}
            isLast={index === posts.length - 1}
          />
        </div>
      ))}
    </div>
  );
}
