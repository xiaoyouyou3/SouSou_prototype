"use client";

import { useMemo, useState, useCallback, useRef } from "react";
import type { ChangeEvent } from "react";

import { useRouter } from "next/navigation";
import {
  useFirestore,
  useCollection,
  useUser,
  errorEmitter,
  FirestorePermissionError,
} from "@/firebase";

import { AppShell } from "@/components/layout/app-shell";
import { MuteButton } from "@/components/sousou/mute-button";
import { UserPost } from "@/components/sousou/user-post";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Accordion } from "@/components/ui/accordion";
import { useToast } from "@/hooks/use-toast";
import { Compass, Music, Search } from "lucide-react";
import {
  collection,
  query,
  orderBy,
  limit,
  doc,
  runTransaction,
  arrayUnion,
  arrayRemove,
  type Transaction,
} from "firebase/firestore";

const POST_LIMIT = 50;

type PostRef = {
  stopPlayer: () => void;
};

export default function DiscoverPage() {
  const firestore = useFirestore();
  const { user } = useUser();

  const router = useRouter();
  const { toast } = useToast();
  const [searchTerm, setSearchTerm] = useState("");
  const [openPostId, setOpenPostId] = useState<string | undefined>(undefined);
  const postRefs = useRef<Record<string, PostRef | null>>({});

  const postsCollectionRef = useMemo(() => collection(firestore, "public_posts"), [firestore]);

  const postsQuery = useMemo(() => {
    return query(postsCollectionRef, orderBy("createdAt", "desc"), limit(POST_LIMIT));
  }, [postsCollectionRef]);

  const { data: posts, isLoading: isLoadingPosts } = useCollection(postsQuery);

  const filteredPosts = useMemo(() => {
    if (!posts) return [];
    if (!searchTerm) return posts;

    const keyword = searchTerm.toLowerCase();

    return posts.filter((post) => {
      if (post.title?.toLowerCase().includes(keyword)) return true;
      if (post.authorDisplayName?.toLowerCase().includes(keyword)) return true;
      if (post.authorEmail?.toLowerCase().includes(keyword)) return true;
      if (post.genre?.toLowerCase().includes(keyword)) return true;
      if (post.mood?.toLowerCase().includes(keyword)) return true;
      if (post.tags?.some((tag: string) => tag.toLowerCase().includes(keyword))) return true;

      try {
        const scoreParts = JSON.parse(post.score);
        return scoreParts.some((part: any) => part.instrument?.toLowerCase().includes(keyword));
      } catch (error) {
        return false;
      }
    });
  }, [posts, searchTerm]);

  const handleAccordionToggle = (postId: string) => {
    if (openPostId && openPostId !== postId) {
      postRefs.current[openPostId]?.stopPlayer();
    }
    setOpenPostId(postId === openPostId ? undefined : postId);
  };

  const handleLikeToggle = useCallback(
    async (post: any) => {
      if (!user) {
        toast({ variant: "destructive", title: "ログインが必要です", description: "いいねをするにはログインしてください。" });
        router.push("/login");
        return;
      }

      const publicPostRef = doc(firestore, "public_posts", post.id);
      const userPostRef = doc(firestore, `users/${post.userId}/posts`, post.id);

      try {
        await runTransaction(firestore, async (transaction: Transaction) => {
          const publicDoc = await transaction.get(publicPostRef);
          if (!publicDoc.exists()) {
            throw new Error("Public document does not exist");
          }

          const data = publicDoc.data();
          const likedBy = data.likedBy || [];
          const hasLiked = likedBy.includes(user.uid);

          const newLikedBy = hasLiked ? arrayRemove(user.uid) : arrayUnion(user.uid);
          const newLikeCount = likedBy.length + (hasLiked ? -1 : 1);

          transaction.update(publicPostRef, {
            likedBy: newLikedBy,
            likeCount: newLikeCount,
          });

          transaction.update(userPostRef, {
            likedBy: newLikedBy,
            likeCount: newLikeCount,
          });
        });
      } catch (error) {
        console.error("Like transaction failed", error);
        const permissionError = new FirestorePermissionError({
          path: publicPostRef.path,
          operation: "update",
          requestResourceData: { like: !post.likedBy?.includes(user.uid) },
        });
        errorEmitter.emit("permission-error", permissionError);
      }
    },
    [user, firestore, toast, router]
  );

  const totalCount = filteredPosts.length;
  const isEmpty = !isLoadingPosts && totalCount === 0;
  const hasQuery = searchTerm.trim().length > 0;

  return (
    <AppShell>
      <div className="relative flex min-h-full flex-col pb-24">
        <MuteButton />

        <section className="px-4 pt-10 sm:px-6">
          <div className="flex items-center gap-3 text-white/80">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/30 text-primary">
              <Compass className="h-6 w-6" />
            </span>
            <div className="space-y-1">
              <p className="text-xs uppercase tracking-[0.4em] text-white/50">Discover</p>
              <h1 className="font-headline text-3xl font-semibold text-white sm:text-4xl">新しいサウンドを探す</h1>
            </div>
          </div>
          <p className="mt-4 max-w-2xl text-sm text-white/70">
            ムード・ジャンル・タグで公開トラックを検索。気に入った曲はマイページでコレクションして次のクリエイションに活かしましょう。
          </p>
        </section>

        <section className="px-4 pb-32 pt-8 sm:px-6">
          <Card className="border-white/10 bg-white/5 backdrop-blur">
            <CardHeader className="flex flex-row items-center justify-between pb-4 text-white">
              <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
                <Music className="h-5 w-5" />
                みんなの楽曲
              </CardTitle>
              <Badge className="border border-white/10 bg-black/20 text-[11px] uppercase tracking-[0.3em] text-white/70">
                {totalCount}
              </Badge>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="relative">
                <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-white/50" />
                <Input
                  placeholder="タイトル / 作者 / ムード / タグ"
                  value={searchTerm}
                  onChange={(event: ChangeEvent<HTMLInputElement>) => setSearchTerm(event.target.value)}
                  className="rounded-full border-white/10 bg-black/30 pl-12 text-sm text-white/90 placeholder:text-white/40"
                />
              </div>

              {isLoadingPosts && (
                <div className="flex items-center justify-center gap-3 rounded-2xl border border-white/10 bg-black/20 py-6 text-sm text-white/70">
                  <div className="h-6 w-6 animate-spin rounded-full border-b-2 border-primary" />
                  楽曲を読み込んでいます...
                </div>
              )}

              {!isLoadingPosts && !isEmpty && (
                <Accordion
                  type="single"
                  collapsible
                  value={openPostId}
                  onValueChange={handleAccordionToggle}
                  className="flex flex-col gap-3"
                >
                  {filteredPosts.map((post: any) => (
                    <UserPost
                      key={post.id}
                      ref={(node: PostRef | null) => {
                        postRefs.current[post.id] = node;
                      }}
                      post={post}
                      value={post.id}
                      showAuthor
                      onLikeToggle={() => handleLikeToggle(post)}
                    />
                  ))}
                </Accordion>
              )}

              {!isLoadingPosts && isEmpty && (
                <div className="rounded-2xl border border-dashed border-white/20 bg-black/20 py-12 text-center text-sm text-white/60">
                  <p>{hasQuery ? "検索条件に一致する楽曲が見つかりませんでした。" : "まだ公開されている楽曲がありません。"}</p>
                  <div className="mt-4 flex justify-center gap-3">
                    {hasQuery ? (
                      <Button
                        variant="ghost"
                        onClick={() => setSearchTerm("")}
                        className="rounded-full border border-white/20 bg-white/10 px-6 text-white/80"
                      >
                        フィルターをリセット
                      </Button>
                    ) : (
                      <Button
                        variant="ghost"
                        onClick={() => router.push("/craft")}
                        className="rounded-full border border-white/20 bg-white/10 px-6 text-white/80"
                      >
                        最初の楽曲を作成する
                      </Button>
                    )}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </section>
      </div>
    </AppShell>
  );
}