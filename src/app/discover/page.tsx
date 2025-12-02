'use client';

import { useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query, orderBy, limit } from 'firebase/firestore';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Compass, Music, User as UserIcon } from 'lucide-react';
import { UserPost } from '@/components/sousou/user-post';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

const POST_LIMIT = 20;

export default function DiscoverPage() {
  const firestore = useFirestore();
  const router = useRouter();

  const postsCollectionRef = useMemoFirebase(() => {
    return collection(firestore, 'public_posts');
  }, [firestore]);
  
  const postsQuery = useMemoFirebase(() => {
    if (!postsCollectionRef) return null;
    return query(postsCollectionRef, orderBy('createdAt', 'desc'), limit(POST_LIMIT));
  }, [postsCollectionRef]);

  const { data: posts, isLoading: isLoadingPosts } = useCollection(postsQuery);

  return (
    <main className="flex min-h-screen w-full flex-col items-center p-4 sm:p-8">
      <div className="w-full max-w-4xl space-y-8">
        <header className="flex w-full items-center justify-between">
          <Button variant="ghost" size="icon" onClick={() => router.push('/')} aria-label="ホームに戻る">
            <ArrowLeft />
          </Button>
          <div className="text-center">
             <div className="mb-4 inline-flex items-center justify-center rounded-full bg-primary p-4">
              <Compass className="h-10 w-10 text-primary-foreground" />
            </div>
            <h1 className="font-headline text-4xl font-bold tracking-tight text-foreground sm:text-5xl">
              発見
            </h1>
            <p className="mt-2 text-muted-foreground">
                他のユーザーが作成した楽曲を聴いてみよう
            </p>
          </div>
          <div className="w-10"></div>
        </header>

        <Card>
            <CardHeader>
                <CardTitle className="flex items-center gap-2">
                    <Music />
                    みんなの楽曲
                </CardTitle>
            </CardHeader>
            <CardContent>
                 {isLoadingPosts && (
                    <div className="flex items-center justify-center py-8">
                        <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-primary"></div>
                        <p className="ml-4 text-muted-foreground">楽曲を読み込んでいます...</p>
                    </div>
                 )}
                {!isLoadingPosts && posts && posts.length > 0 && (
                    <div className="space-y-4">
                        {posts.map((post: any) => (
                            <UserPost key={post.id} post={post} showAuthor={true} />
                        ))}
                    </div>
                )}
                {!isLoadingPosts && (!posts || posts.length === 0) && (
                    <div className="text-center text-muted-foreground py-8">
                        <p>まだ公開されている楽曲がありません。</p>
                        <Button variant="link" onClick={() => router.push('/')}>最初の楽曲を作成しにいく</Button>
                    </div>
                )}
            </CardContent>
        </Card>

      </div>
    </main>
  );
}
