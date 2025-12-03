'use client';

import { useEffect, useState, useMemo, useCallback } from 'react';
import * as Tone from 'tone';
import { useRouter } from 'next/navigation';
import { useUser, useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query, orderBy, addDoc, serverTimestamp } from 'firebase/firestore';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Music, User as UserIcon } from 'lucide-react';
import { UserPost } from '@/components/sousou/user-post';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';

export default function MyPage() {
  const { user, isUserLoading } = useUser();
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();
  
  const postsCollectionRef = useMemoFirebase(() => {
    if (!user) return null;
    return collection(firestore, `users/${user.uid}/posts`);
  }, [firestore, user]);
  
  const postsQuery = useMemoFirebase(() => {
    if (!postsCollectionRef) return null;
    return query(postsCollectionRef, orderBy('createdAt', 'desc'));
  }, [postsCollectionRef]);

  const { data: initialPosts, isLoading: isLoadingPosts, error } = useCollection(postsQuery);
  const [posts, setPosts] = useState(initialPosts);

  useEffect(() => {
    if (!isUserLoading && !user) {
      router.push('/login');
    }
  }, [user, isUserLoading, router]);

  useEffect(() => {
    setPosts(initialPosts);
  }, [initialPosts]);
  
  const addNewPostToList = (newPost: any) => {
    setPosts(currentPosts => {
      if (!currentPosts) return [newPost];
      // Just add to the top, assuming the list is sorted by date descending
      return [newPost, ...currentPosts];
    });
  };

  const handlePostUpdate = (updatedPost: any) => {
    setPosts(currentPosts => 
      currentPosts?.map(p => p.id === updatedPost.id ? { ...p, ...updatedPost } : p) || null
    );
  };

  const handleCombinePosts = useCallback(async (sourcePostId: string, targetPostId: string) => {
    if (!user || !posts) return;

    const sourcePost = posts.find(p => p.id === sourcePostId);
    const targetPost = posts.find(p => p.id === targetPostId);

    if (!sourcePost || !targetPost) {
        toast({ variant: 'destructive', title: 'エラー', description: '結合元の楽曲が見つかりませんでした。' });
        return;
    }
    
    try {
        const sourceParts = JSON.parse(sourcePost.score);
        const targetParts = JSON.parse(targetPost.score);

        // Calculate duration of the source post
        let sourceDuration = 0;
        sourceParts.forEach((part: any) => {
            part.notes.forEach((note: any) => {
                const endTime = Tone.Time(note.time).toSeconds() + Tone.Time(note.duration).toSeconds();
                if (endTime > sourceDuration) {
                    sourceDuration = endTime;
                }
            });
        });

        // Offset target parts
        const offsetTargetParts = targetParts.map((part: any) => ({
            ...part,
            notes: part.notes.map((note: any) => ({
                ...note,
                time: Tone.Time(note.time).toSeconds() + sourceDuration
            }))
        }));

        // Merge parts
        const combinedPartsMap = new Map<string, any[]>();

        sourceParts.forEach((part: any) => {
            combinedPartsMap.set(part.instrument, [...(part.notes || [])]);
        });

        offsetTargetParts.forEach((part: any) => {
            if (combinedPartsMap.has(part.instrument)) {
                combinedPartsMap.get(part.instrument)!.push(...(part.notes || []));
            } else {
                combinedPartsMap.set(part.instrument, [...(part.notes || [])]);
            }
        });

        const combinedParts = Array.from(combinedPartsMap.entries()).map(([instrument, notes]) => ({
            instrument,
            notes
        }));

        // Create new post
        const newPostData = {
            userId: user.uid,
            authorEmail: user.email,
            title: `${sourcePost.title} & ${targetPost.title}`,
            mood: sourcePost.mood,
            genre: sourcePost.genre,
            tempo: sourcePost.tempo,
            score: JSON.stringify(combinedParts),
            createdAt: serverTimestamp(),
            isPublic: false, // Combined posts are private by default
            tags: [...(sourcePost.tags || []), ...(targetPost.tags || [])].filter((v, i, a) => a.indexOf(v) === i), // Merge and unique tags
        };

        const docRef = await addDoc(postsCollectionRef, newPostData);
        
        addNewPostToList({ id: docRef.id, ...newPostData, createdAt: new Date() });

        toast({ title: '成功', description: '楽曲を結合しました。' });
    } catch (e) {
        console.error("Failed to combine posts: ", e);
        toast({ variant: 'destructive', title: 'エラー', description: '楽曲の結合に失敗しました。' });
    }
  }, [user, posts, firestore, postsCollectionRef, toast]);


  if (isUserLoading || !user) {
    return (
      <div className="flex h-screen w-full flex-col items-center justify-center">
        <div className="h-10 w-10 animate-spin rounded-full border-b-2 border-primary"></div>
        <p className="mt-4 text-muted-foreground">読み込み中...</p>
      </div>
    );
  }

  return (
    <main className="flex min-h-screen w-full flex-col items-center p-4 sm:p-8">
      <div className="w-full max-w-4xl space-y-8">
        <header className="flex w-full items-center justify-between">
          <Button variant="ghost" size="icon" onClick={() => router.push('/')} aria-label="ホームに戻る">
            <ArrowLeft />
          </Button>
          <div className="text-center">
            <h1 className="font-headline text-4xl font-bold tracking-tight text-foreground sm:text-5xl">
              マイページ
            </h1>
            <p className="mt-2 flex items-center justify-center gap-2 text-muted-foreground">
              <UserIcon className="h-4 w-4" />
              {user.email}
            </p>
          </div>
          <div className="w-10"></div>
        </header>

        <Card>
            <CardHeader>
                <CardTitle className="flex items-center gap-2">
                    <Music />
                    作成した楽曲
                </CardTitle>
            </CardHeader>
            <CardContent>
                 {isLoadingPosts && <p>楽曲を読み込んでいます...</p>}
                {!isLoadingPosts && posts && posts.length > 0 && (
                    <div className="space-y-4">
                        {posts.map((post: any) => (
                            <UserPost 
                                key={post.id} 
                                post={post} 
                                onUpdate={handlePostUpdate}
                                onCombine={handleCombinePosts}
                                isCombineActionAvailable={(posts?.length || 0) > 1}
                                otherPosts={posts.filter(p => p.id !== post.id)}
                            />
                        ))}
                    </div>
                )}
                {!isLoadingPosts && (!posts || posts.length === 0) && (
                    <div className="text-center text-muted-foreground py-8">
                        <p>まだ作成した楽曲がありません。</p>
                        <Button variant="link" onClick={() => router.push('/')}>楽曲を作成しにいく</Button>
                    </div>
                )}
                 {error && (
                    <div className="text-center text-destructive py-8">
                        <p>楽曲の読み込み中にエラーが発生しました。</p>
                    </div>
                )}
            </CardContent>
        </Card>

      </div>
    </main>
  );
}
