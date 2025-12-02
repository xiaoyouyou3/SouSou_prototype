'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useUser, useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query, orderBy } from 'firebase/firestore';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Music, User as UserIcon } from 'lucide-react';
import { UserPost } from '@/components/sousou/user-post';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export default function MyPage() {
  const { user, isUserLoading } = useUser();
  const firestore = useFirestore();
  const router = useRouter();
  
  const postsCollectionRef = useMemoFirebase(() => {
    if (!user) return null;
    return collection(firestore, `users/${user.uid}/posts`);
  }, [firestore, user]);
  
  const postsQuery = useMemoFirebase(() => {
    if (!postsCollectionRef) return null;
    return query(postsCollectionRef, orderBy('createdAt', 'desc'));
  }, [postsCollectionRef]);

  const { data: initialPosts, isLoading: isLoadingPosts } = useCollection(postsQuery);
  const [posts, setPosts] = useState(initialPosts);

  useEffect(() => {
    if (!isUserLoading && !user) {
      router.push('/login');
    }
  }, [user, isUserLoading, router]);

  useEffect(() => {
    setPosts(initialPosts);
  }, [initialPosts]);

  const handlePostUpdate = (updatedPost: any) => {
    setPosts(currentPosts => 
      currentPosts?.map(p => p.id === updatedPost.id ? updatedPost : p) || null
    );
  };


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
                            <UserPost key={post.id} post={post} onUpdate={handlePostUpdate} />
                        ))}
                    </div>
                )}
                {!isLoadingPosts && (!posts || posts.length === 0) && (
                    <div className="text-center text-muted-foreground py-8">
                        <p>まだ作成した楽曲がありません。</p>
                        <Button variant="link" onClick={() => router.push('/')}>楽曲を作成しにいく</Button>
                    </div>
                )}
            </CardContent>
        </Card>

      </div>
    </main>
  );
}
