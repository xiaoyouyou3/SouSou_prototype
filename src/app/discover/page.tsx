'use client';

import { useMemo, useState, useCallback, useEffect, useRef, forwardRef } from 'react';
import { useRouter } from 'next/navigation';
import { useFirestore, useCollection, useMemoFirebase, useUser, errorEmitter, FirestorePermissionError } from '@/firebase';
import { collection, query, orderBy, limit, doc, runTransaction, arrayUnion, arrayRemove } from 'firebase/firestore';
import { Button } from '@/components/ui/button';
import { Compass, Music, Search } from 'lucide-react';
import { UserPost } from '@/components/sousou/user-post';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import { AppHeader } from '@/components/sousou/app-header';
import * as Tone from 'tone';
import { MuteButton } from '@/components/sousou/mute-button';
import { Accordion } from '@/components/ui/accordion';

const POST_LIMIT = 50;

type PostRef = {
    stopPlayer: () => void;
};

export default function DiscoverPage() {
  const firestore = useFirestore();
  const { user } = useUser();
  const router = useRouter();
  const { toast } = useToast();
  const [searchTerm, setSearchTerm] = useState('');
  const [openPostId, setOpenPostId] = useState<string | undefined>(undefined);
  const postRefs = useRef<Record<string, PostRef | null>>({});
  
  const postsCollectionRef = useMemoFirebase(() => {
    return collection(firestore, 'public_posts');
  }, [firestore]);
  
  const postsQuery = useMemoFirebase(() => {
    if (!postsCollectionRef) return null;
    return query(postsCollectionRef, orderBy('createdAt', 'desc'), limit(POST_LIMIT));
  }, [postsCollectionRef]);

  const { data: posts, isLoading: isLoadingPosts } = useCollection(postsQuery);

  const filteredPosts = useMemo(() => {
    if (!posts) return [];
    if (!searchTerm) return posts;

    const lowercasedTerm = searchTerm.toLowerCase();

    return posts.filter(post => {
      // 1. Search in title
      if (post.title?.toLowerCase().includes(lowercasedTerm)) {
        return true;
      }
      // 2. Search in authorDisplayName
      if (post.authorDisplayName?.toLowerCase().includes(lowercasedTerm) || post.authorEmail?.toLowerCase().includes(lowercasedTerm)) {
        return true;
      }
      // 3. Search in genre
      if (post.genre?.toLowerCase().includes(lowercasedTerm)) {
        return true;
      }
      // 4. Search in mood
      if (post.mood?.toLowerCase().includes(lowercasedTerm)) {
        return true;
      }
      // 5. Search in tags
      if (post.tags?.some((tag: string) => tag.toLowerCase().includes(lowercasedTerm))) {
        return true;
      }
      // 6. Search in instruments
      try {
        const scoreParts = JSON.parse(post.score);
        if (scoreParts.some((part: any) => part.instrument?.toLowerCase().includes(lowercasedTerm))) {
          return true;
        }
      } catch (e) {
        // Ignore if score is not valid JSON
      }

      return false;
    });
  }, [posts, searchTerm]);
  
  const handleAccordionToggle = (postId: string) => {
    // If a post was open and it's not the one we are opening now, stop it
    if (openPostId && openPostId !== postId) {
      postRefs.current[openPostId]?.stopPlayer();
    }
    // Set the new open post, or undefined if it was closed
    setOpenPostId(postId === openPostId ? undefined : postId);
  };

  const handleLikeToggle = useCallback(async (post: any) => {
    if (!user) {
        toast({ variant: 'destructive', title: 'ログインが必要です', description: 'いいねをするにはログインしてください。' });
        router.push('/login');
        return;
    }

    const publicPostRef = doc(firestore, 'public_posts', post.id);
    const userPostRef = doc(firestore, `users/${post.userId}/posts`, post.id);

    try {
        await runTransaction(firestore, async (transaction) => {
            const publicDoc = await transaction.get(publicPostRef);
            if (!publicDoc.exists()) {
                throw "Public document does not exist!";
            }

            const data = publicDoc.data();
            const likedBy = data.likedBy || [];
            const hasLiked = likedBy.includes(user.uid);
            
            const newLikedBy = hasLiked ? arrayRemove(user.uid) : arrayUnion(user.uid);
            const newLikeCount = likedBy.length + (hasLiked ? -1 : 1);

            // Update public post
            transaction.update(publicPostRef, {
                likedBy: newLikedBy,
                likeCount: newLikeCount
            });

            // Update user's private post as well
            transaction.update(userPostRef, {
                likedBy: newLikedBy,
                likeCount: newLikeCount
            });
        });
    } catch (e: any) {
        console.error("Like transaction failed: ", e);
        const permissionError = new FirestorePermissionError({
            path: publicPostRef.path,
            operation: 'update',
            requestResourceData: { like: !post.likedBy?.includes(user.uid) }
        });
        errorEmitter.emit('permission-error', permissionError);
    }
  }, [user, firestore, toast, router]);


  return (
    <div className="relative flex h-screen w-full flex-col">
      <MuteButton />
      <main className="flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-4xl space-y-8 p-4 pb-24 sm:p-8">
          <header className="text-center">
             <div className="mb-4 inline-flex items-center justify-center rounded-full bg-primary p-4">
              <Compass className="h-10 w-10 text-primary-foreground" />
            </div>
            <h1 className="font-headline text-4xl font-bold tracking-tight text-foreground sm:text-5xl">
              発見
            </h1>
            <p className="mt-2 text-muted-foreground">
                他のユーザーが作成した楽曲を聴いてみよう
            </p>
          </header>

          <Card>
              <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                      <Music />
                      みんなの楽曲
                  </CardTitle>
                  <div className="relative pt-2">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                      <Input 
                          placeholder="曲名、作成者、タグ、楽器などで検索..."
                          className="pl-10"
                          value={searchTerm}
                          onChange={(e) => setSearchTerm(e.target.value)}
                      />
                  </div>
              </CardHeader>
              <CardContent>
                  {isLoadingPosts && (
                      <div className="flex items-center justify-center py-8">
                          <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-primary"></div>
                          <p className="ml-4 text-muted-foreground">楽曲を読み込んでいます...</p>
                      </div>
                  )}
                  {!isLoadingPosts && filteredPosts.length > 0 && (
                      <Accordion 
                        type="single" 
                        collapsible 
                        className="w-full space-y-4"
                        value={openPostId}
                        onValueChange={handleAccordionToggle}
                      >
                          {filteredPosts.map((post: any) => (
                              <UserPost 
                                  key={post.id} 
                                  ref={(el) => postRefs.current[post.id] = el}
                                  post={post}
                                  value={post.id}
                                  showAuthor={true}
                                  onLikeToggle={() => handleLikeToggle(post)}
                              />
                          ))}
                      </Accordion>
                  )}
                  {!isLoadingPosts && filteredPosts.length === 0 && (
                      <div className="text-center text-muted-foreground py-8">
                          <p>{searchTerm ? '検索条件に一致する楽曲が見つかりませんでした。' : 'まだ公開されている楽曲がありません。'}</p>
                          {searchTerm ? (
                              <Button variant="link" onClick={() => setSearchTerm('')}>検索をクリア</Button>
                          ) : (
                              <Button variant="link" onClick={() => router.push('/generate')}>最初の楽曲を作成しにいく</Button>
                          )}
                      </div>
                  )}
              </CardContent>
          </Card>
        </div>
      </main>
      <AppHeader />
    </div>
  );
}

    