'use client';

import { useEffect, useMemo, useCallback, useState, useRef, forwardRef } from 'react';
import * as Tone from 'tone';
import { useRouter } from 'next/navigation';
import { useUser, useFirestore, useCollection, useMemoFirebase, errorEmitter, FirestorePermissionError } from '@/firebase';
import { collection, query, orderBy, doc, writeBatch, serverTimestamp, runTransaction, arrayUnion, arrayRemove } from 'firebase/firestore';
import { Button } from '@/components/ui/button';
import { Edit, Music, User as UserIcon } from 'lucide-react';
import { UserPost } from '@/components/sousou/user-post';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';
import { generateCombinedSongTitle } from '@/ai/flows/generate-combined-song-title';
import { ProfileEditor } from '@/components/sousou/profile-editor';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Dialog, DialogTrigger } from '@/components/ui/dialog';
import { AppHeader } from '@/components/sousou/app-header';
import { MuteButton } from '@/components/sousou/mute-button';
import { Accordion } from '@/components/ui/accordion';

type PostRef = {
    stopPlayer: () => void;
};

export default function MyPage() {
  const { user, isUserLoading } = useUser();
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();
  const [openPostId, setOpenPostId] = useState<string | undefined>(undefined);
  const postRefs = useRef<Record<string, PostRef | null>>({});
  
  useEffect(() => {
    if (!isUserLoading && !user) {
      router.push('/login');
    }
  }, [user, isUserLoading, router]);

  const postsCollectionRef = useMemoFirebase(() => {
    if (!user) return null;
    return collection(firestore, `users/${user.uid}/posts`);
  }, [firestore, user]);
  
  const postsQuery = useMemoFirebase(() => {
    if (!postsCollectionRef) return null;
    return query(postsCollectionRef, orderBy('createdAt', 'desc'));
  }, [postsCollectionRef]);

  const { data: posts, isLoading: isLoadingPosts, error } = useCollection(postsQuery);

  const handlePostUpdate = (updatedPost: any) => {
    // This function is now a placeholder as useCollection handles real-time updates.
    // However, it can be used for optimistic UI updates if needed in the future.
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
        const sourceParts: any[] = JSON.parse(sourcePost.score);
        const targetParts: any[] = JSON.parse(targetPost.score);

        // 1. Calculate the total duration of the source song
        let sourceDuration = 0;
        sourceParts.forEach(part => {
            part.notes.forEach((note: any) => {
                const noteEndTime = Tone.Time(note.time).toSeconds() + Tone.Time(note.duration).toSeconds();
                if (noteEndTime > sourceDuration) {
                    sourceDuration = noteEndTime;
                }
            });
        });

        // 2. Create a map of instruments from the source song
        const combinedPartsMap = new Map<string, any[]>();
        sourceParts.forEach(part => {
            combinedPartsMap.set(part.instrument, [...part.notes]);
        });

        // 3. Add notes from the target song, offsetting their time
        targetParts.forEach(part => {
            const notesForInstrument = combinedPartsMap.get(part.instrument) || [];
            const offsetNotes = part.notes.map((note: any) => ({
                ...note,
                time: Tone.Time(note.time).toSeconds() + sourceDuration
            }));
            combinedPartsMap.set(part.instrument, [...notesForInstrument, ...offsetNotes]);
        });
        
        // Ensure all instruments from the target are included, even if not in source
        targetParts.forEach(part => {
          if (!combinedPartsMap.has(part.instrument)) {
             const offsetNotes = part.notes.map((note: any) => ({
                ...note,
                time: Tone.Time(note.time).toSeconds() + sourceDuration
            }));
            combinedPartsMap.set(part.instrument, offsetNotes);
          }
        })


        const combinedParts = Array.from(combinedPartsMap.entries()).map(([instrument, notes]) => ({
            instrument,
            notes
        }));

        const { newTitle } = await generateCombinedSongTitle({
            song1: { title: sourcePost.title, mood: sourcePost.mood, genre: sourcePost.genre },
            song2: { title: targetPost.title, mood: targetPost.mood, genre: targetPost.genre }
        });

        const newPostData = {
            userId: user.uid,
            authorEmail: user.email,
            authorDisplayName: user.displayName,
            title: newTitle,
            mood: sourcePost.mood,
            genre: sourcePost.genre,
            tempo: sourcePost.tempo,
            score: JSON.stringify(combinedParts),
            createdAt: serverTimestamp(),
            isPublic: false,
            tags: [...(sourcePost.tags || []), ...(targetPost.tags || [])].filter((v, i, a) => a.indexOf(v) === i),
            likeCount: 0,
            likedBy: [],
        };
        
        const newDocRef = doc(postsCollectionRef!);
        const batch = writeBatch(firestore);
        batch.set(newDocRef, newPostData);

        await batch.commit();
        
        toast({ title: '成功', description: '楽曲を結合しました。' });
    } catch (e: any) {
        console.error("Failed to combine posts: ", e);
        if (e.name === 'FirebaseError') {
             const permissionError = new FirestorePermissionError({
                path: `users/${user.uid}/posts`,
                operation: 'create',
                requestResourceData: e.request,
            });
            errorEmitter.emit('permission-error', permissionError);
        } else {
            toast({ variant: 'destructive', title: 'エラー', description: `楽曲の結合に失敗しました: ${e.message}` });
        }
    }
  }, [user, posts, firestore, postsCollectionRef, toast]);
  
  const handleDeletePost = useCallback(async (postToDelete: any) => {
    if (!user) return;

    try {
        const batch = writeBatch(firestore);
        
        const userPostRef = doc(firestore, `users/${user.uid}/posts`, postToDelete.id);
        batch.delete(userPostRef);

        if (postToDelete.isPublic) {
            const publicPostRef = doc(firestore, 'public_posts', postToDelete.id);
            batch.delete(publicPostRef);
        }

        await batch.commit();
        toast({ title: '成功', description: '楽曲を削除しました。' });
    } catch (e: any) {
        console.error("Failed to delete post: ", e);
        
        const userPostPermissionError = new FirestorePermissionError({
          path: `users/${user.uid}/posts/${postToDelete.id}`,
          operation: 'delete',
        });
        errorEmitter.emit('permission-error', userPostPermissionError);

        if (postToDelete.isPublic) {
            const publicPostPermissionError = new FirestorePermissionError({
              path: `public_posts/${postToDelete.id}`,
              operation: 'delete',
            });
            errorEmitter.emit('permission-error', publicPostPermissionError);
        }
    }
  }, [user, firestore, toast]);

    const handleLikeToggle = useCallback(async (post: any, isPublic: boolean) => {
        if (!user) {
            toast({ variant: 'destructive', title: 'ログインが必要です' });
            return;
        }

        const postRef = doc(firestore, `users/${user.uid}/posts`, post.id);
        const publicPostRef = doc(firestore, 'public_posts', post.id);

        try {
            await runTransaction(firestore, async (transaction) => {
                const postDoc = await transaction.get(postRef);
                if (!postDoc.exists()) {
                    throw "Document does not exist!";
                }

                const data = postDoc.data();
                const likedBy = data.likedBy || [];
                const hasLiked = likedBy.includes(user.uid);
                
                const newLikedBy = hasLiked ? arrayRemove(user.uid) : arrayUnion(user.uid);
                const newLikeCount = likedBy.length + (hasLiked ? -1 : 1);

                transaction.update(postRef, {
                    likedBy: newLikedBy,
                    likeCount: newLikeCount
                });

                // If the post is public, update the public document as well
                if (data.isPublic) {
                    transaction.update(publicPostRef, {
                        likedBy: newLikedBy,
                        likeCount: newLikeCount
                    });
                }
            });
        } catch (e: any) {
            console.error("Like transaction failed: ", e);
            const permissionError = new FirestorePermissionError({
                path: postRef.path,
                operation: 'update',
                requestResourceData: { like: !post.likedBy?.includes(user.uid) }
            });
            errorEmitter.emit('permission-error', permissionError);
        }

    }, [user, firestore, toast]);

    const handleAccordionToggle = (postId: string) => {
        if (openPostId && openPostId !== postId) {
            postRefs.current[openPostId]?.stopPlayer();
        }
        setOpenPostId(postId === openPostId ? undefined : postId);
    };

  if (isUserLoading || !user) {
    return (
      <div className="flex h-screen w-full flex-col items-center justify-center">
        <div className="h-10 w-10 animate-spin rounded-full border-b-2 border-primary"></div>
        <p className="mt-4 text-muted-foreground">読み込み中...</p>
      </div>
    );
  }

  const getDisplayName = () => {
    if (user.displayName) return user.displayName;
    if (user.email) return user.email.split('@')[0];
    return '匿名ユーザー';
  }

  return (
    <div className="relative flex h-screen w-full flex-col">
       <MuteButton />
      <main className="flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-4xl space-y-8 p-4 pb-24 sm:p-8">
          <header className="text-center">
             <Avatar className="w-24 h-24 mx-auto mb-4 border-2 border-primary">
                <AvatarImage src={user.photoURL || undefined} alt={getDisplayName()} />
                <AvatarFallback>
                    <UserIcon className="w-12 h-12" />
                </AvatarFallback>
            </Avatar>
            <h1 className="font-headline text-4xl font-bold tracking-tight text-foreground sm:text-5xl">
              {getDisplayName()}
            </h1>
            <p className="mt-2 text-muted-foreground">
              {user.email}
            </p>
             <Dialog>
              <DialogTrigger asChild>
                <Button variant="outline" className="mt-4">
                  <Edit className="mr-2 h-4 w-4" />
                  プロフィールを編集
                </Button>
              </DialogTrigger>
              <ProfileEditor />
            </Dialog>
          </header>

          <Card>
              <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                      <Music />
                      作成した楽曲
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
                       <Accordion 
                            type="single" 
                            collapsible 
                            className="w-full space-y-4"
                            value={openPostId}
                            onValueChange={handleAccordionToggle}
                        >
                          {posts.map((post: any) => (
                              <UserPost 
                                  key={post.id} 
                                  ref={(el) => postRefs.current[post.id] = el}
                                  post={post}
                                  value={post.id}
                                  onUpdate={handlePostUpdate}
                                  onCombine={handleCombinePosts}
                                  onDelete={handleDeletePost}
                                  onLikeToggle={handleLikeToggle}
                                  isCombineActionAvailable={(posts?.length || 0) > 1}
                                  otherPosts={posts.filter(p => p.id !== post.id)}
                              />
                          ))}
                      </Accordion>
                  )}
                  {!isLoadingPosts && (!posts || posts.length === 0) && (
                      <div className="text-center text-muted-foreground py-8">
                          <p>まだ作成した楽曲がありません。</p>
                          <Button variant="link" onClick={() => router.push('/generate')}>楽曲を作成しにいく</Button>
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
      <AppHeader />
    </div>
  );
}

    