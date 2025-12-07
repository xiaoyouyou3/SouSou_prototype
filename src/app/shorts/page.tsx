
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
  const { user } = useUser();
  const router = useRouter();
  const [posts, setPosts] = useState<any[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isMuted, setIsMuted] = useState(true);
  const containerRef = useRef<HTMLDivElement>(null);
  const postRefs = useRef<(HTMLDivElement | null)[]>([]);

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
    if (!user) return null;
    return collection(firestore, `users/${user.uid}/posts`);
  }, [firestore, user]);

  const postsQuery = useMemoFirebase(() => {
    if (!postsCollectionRef) return null;
    return query(
      postsCollectionRef,
      orderBy('createdAt', 'desc'),
      limit(POST_LIMIT)
    );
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

  if (!user && !isLoadingPosts) {
    router.push('/login');
    return null;
  }

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-black snap-y snap-mandatory" ref={containerRef}>
      <div className="absolute top-4 left-4 z-20">
        <Button variant="ghost" size="icon" onClick={() => router.back()}>
          <ArrowLeft className="text-white" />
        </Button>
      </div>
       <div className="absolute top-4 right-4 z-20">
        <Button variant="ghost" size="icon" onClick={toggleMute}>
            {isMuted ? <VolumeX className="text-white" /> : <Volume2 className="text-white" />}
        </Button>
      </div>

      {isLoadingPosts && (
        <div className="h-full w-full flex flex-col items-center justify-center text-white">
          <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-white"></div>
          <p className="mt-4">楽曲を読み込み中...</p>
        </div>
      )}

      {!isLoadingPosts && posts.length === 0 && (
        <div className="h-full w-full flex flex-col items-center justify-center text-white text-center p-4">
          <p className="mb-4">再生できる短い曲がまだありません。</p>
          <Button variant="outline" onClick={() => router.push('/')}>
            最初の曲を作成する
          </Button>
        </div>
      )}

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
            onNext={handleNext}
            isMuted={isMuted}
          />
        </div>
      ))}
    </div>
  );
}
