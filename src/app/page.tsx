
'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import * as Tone from 'tone';
import { AnimatePresence, motion } from 'framer-motion';

import { AppShell } from '@/components/layout/app-shell';
import { ShortMusicPlayer } from '@/components/sousou/short-music-player';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useCollection, useFirestore, useMemoFirebase, useUser } from '@/firebase';
import { collection, limit, orderBy, query } from 'firebase/firestore';

const POST_LIMIT = 50;

export default function FeedPage() {
  const router = useRouter();
  const firestore = useFirestore();
  const { user, isUserLoading } = useUser();

  const [posts, setPosts] = useState<any[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isMuted, setIsMuted] = useState(true);
  const [isLooping, setIsLooping] = useState(false);

  const gestureRef = useRef<HTMLDivElement | null>(null);
  const scrollLockRef = useRef(false);

  useEffect(() => {
    if (!isUserLoading && !user) {
      router.replace('/login');
    }
  }, [user, isUserLoading, router]);

  useEffect(() => {
    try {
      const savedMuteState = localStorage.getItem('sousou-isMuted');
      const savedLoopState = localStorage.getItem('sousou-isLooping');
      if (savedMuteState !== null) setIsMuted(JSON.parse(savedMuteState));
      if (savedLoopState !== null) setIsLooping(JSON.parse(savedLoopState));
    } catch (error) {
      console.error('Failed to restore playback preferences', error);
    }
  }, []);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      localStorage.setItem('sousou-isMuted', JSON.stringify(next));
      return next;
    });
  }, []);

  const toggleLoop = useCallback(() => {
    setIsLooping((prev) => {
      const next = !prev;
      localStorage.setItem('sousou-isLooping', JSON.stringify(next));
      return next;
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

  const calculateDuration = useCallback((score: string) => {
    try {
      const parts = JSON.parse(score);
      let maxDuration = 0;
      parts.forEach((part: any) => {
        part.notes.forEach((note: any) => {
          const endTime = Tone.Time(note.time).toSeconds() + Tone.Time(note.duration).toSeconds();
          if (endTime > maxDuration) maxDuration = endTime;
        });
      });
      return maxDuration;
    } catch {
      return Infinity;
    }
  }, []);

  useEffect(() => {
    if (!fetchedPosts) return;
    const shortPosts = fetchedPosts.filter((post) => calculateDuration(post.score) <= 35);
    setPosts(shortPosts);
    setActiveIndex((prev) => Math.min(prev, Math.max(shortPosts.length - 1, 0)));
  }, [fetchedPosts, calculateDuration]);

  useEffect(() => {
    Tone.getDestination().mute = isMuted;
  }, [isMuted]);

  const handleNext = useCallback(() => {
    setActiveIndex((prev) => Math.min(prev + 1, posts.length - 1));
  }, [posts.length]);

  const handlePrev = useCallback(() => {
    setActiveIndex((prev) => Math.max(prev - 1, 0));
  }, []);

  const handleWheel = useCallback(
    (event: WheelEvent) => {
      if (scrollLockRef.current || posts.length === 0) return;

      scrollLockRef.current = true;
      if (event.deltaY > 10 && activeIndex < posts.length - 1) {
        handleNext();
      } else if (event.deltaY < -10 && activeIndex > 0) {
        handlePrev();
      }

      setTimeout(() => {
        scrollLockRef.current = false;
      }, 600);
    },
    [activeIndex, posts.length, handleNext, handlePrev]
  );

  useEffect(() => {
    const area = gestureRef.current;
    if (!area) return;

    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'ArrowUp') {
        handlePrev();
      } else if (event.key === 'ArrowDown') {
        handleNext();
      }
    };

    area.addEventListener('wheel', handleWheel, { passive: true });
    window.addEventListener('keydown', onKey);

    return () => {
      area.removeEventListener('wheel', handleWheel);
      window.removeEventListener('keydown', onKey);
    };
  }, [handleWheel, handlePrev, handleNext]);

  const currentPost = posts[activeIndex];
  const isFirst = activeIndex === 0;
  const isLast = activeIndex === posts.length - 1;

  if (isUserLoading || isLoadingPosts) {
    return (
      <div className="flex h-screen w-full flex-col items-center justify-center">
        <div className="h-12 w-12 animate-spin rounded-full border-b-2 border-primary" />
        <p className="mt-6 text-sm text-muted-foreground">プレイリストを準備しています...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex h-screen w-full flex-col items-center justify-center">
        <div className="h-12 w-12 animate-spin rounded-full border-b-2 border-primary" />
        <p className="mt-6 text-sm text-muted-foreground">ログインへ移動しています...</p>
      </div>
    );
  }

  return (
    <AppShell>
      <div ref={gestureRef} className="relative flex h-full flex-1 flex-col">
        <header className="pointer-events-none absolute inset-x-0 top-0 z-30 flex justify-between px-4 pt-6 sm:px-6">
          <motion.div
            initial={{ opacity: 0, y: -16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="rounded-full border border-white/10 bg-black/30 px-4 py-2 text-[11px] uppercase tracking-[0.3em] text-white/70 backdrop-blur"
          >
            感情に合わせたサウンドを探索
          </motion.div>
          <div className="pointer-events-auto hidden sm:flex items-center gap-2">
            <Badge className="border border-white/20 bg-white/10 text-[11px] uppercase tracking-widest text-white/80">
              {activeIndex + 1}/{posts.length || 1}
            </Badge>
          </div>
        </header>

        <main className="flex h-full flex-1">
          <AnimatePresence mode="wait">
            {currentPost ? (
              <motion.div
                key={currentPost.id}
                className="flex h-full w-full"
                initial={{ opacity: 0, y: 40 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -40 }}
                transition={{ duration: 0.4, ease: 'easeOut' }}
              >
                <ShortMusicPlayer
                  post={currentPost}
                  isPlaying={true}
                  onPrev={handlePrev}
                  onNext={handleNext}
                  isMuted={isMuted}
                  onMuteToggle={toggleMute}
                  isLooping={isLooping}
                  onLoopToggle={toggleLoop}
                  isFirst={isFirst}
                  isLast={isLast}
                />
              </motion.div>
            ) : (
              <motion.div
                key="empty-state"
                className="flex h-full w-full flex-col items-center justify-center gap-4 px-6 text-center"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.3 }}
              >
                <div className="text-5xl">🎵</div>
                <div className="space-y-2">
                  <h2 className="font-headline text-2xl text-white">まだフィードがありません</h2>
                  <p className="text-sm text-white/70">
                    あなたの感情から楽曲を作成し、公開してみましょう。
                  </p>
                </div>
                <Button onClick={() => router.push('/craft')} className="rounded-full bg-white px-6 text-black">
                  曲を作成する
                </Button>
              </motion.div>
            )}
          </AnimatePresence>
        </main>

        <footer className="pointer-events-none absolute inset-x-0 bottom-24 flex justify-center px-6">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.25 }}
            className="pointer-events-auto flex items-center gap-3 rounded-full border border-white/10 bg-black/30 px-4 py-2 text-xs text-white/70 backdrop-blur"
          >
          </motion.div>
        </footer>
      </div>
    </AppShell>
  );
}
