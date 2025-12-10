'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import * as Tone from 'tone';
import {
  collection,
  doc,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  writeBatch,
  arrayUnion,
  arrayRemove,
} from 'firebase/firestore';
import { motion } from 'framer-motion';
import {
  ChevronRight,
  History,
  LogOut,
  MoonStar,
  Music4,
  SlidersHorizontal,
  SunMedium,
  UserRound,
  type LucideIcon,
} from 'lucide-react';

import { AppShell } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Separator } from '@/components/ui/separator';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useToast } from '@/hooks/use-toast';
import { ProfileEditor } from '@/components/sousou/profile-editor';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { UserPost } from '@/components/sousou/user-post';
import { Switch } from '@/components/ui/switch';
import { Accordion, AccordionItem, AccordionTrigger, AccordionContent } from '@/components/ui/accordion';

import {
  useUser,
  useFirestore,
  useCollection,
  useMemoFirebase,
  errorEmitter,
  FirestorePermissionError,
  useAuth,
} from '@/firebase';

type PreferenceTab = 'library' | 'settings' | 'activity';

const PRIMARY_PREFS: { key: PreferenceTab; label: string; icon: LucideIcon }[] = [
  { key: 'library', label: 'ライブラリ', icon: Music4 },
  { key: 'activity', label: 'アクティビティ', icon: History },
  { key: 'settings', label: '設定', icon: SlidersHorizontal },
];

export default function ProfilePage() {
  const { user, isUserLoading } = useUser();
  const auth = useAuth();
  const firestore = useFirestore();
  const { toast } = useToast();

  const [activeTab, setActiveTab] = useState<PreferenceTab>('library');
  const [openPostId, setOpenPostId] = useState<string | undefined>();
  const [isDarkTheme, setIsDarkTheme] = useState(true);
  const [isAutoPlay, setIsAutoPlay] = useState(true);
  const [isPublicDefault, setIsPublicDefault] = useState(true);
  const postRefs = useRef<Record<string, { stopPlayer: () => void } | null>>({});

  useEffect(() => {
    if (!isUserLoading && !user) {
      window.location.href = '/login';
    }
  }, [isUserLoading, user]);

  useEffect(() => {
    const storedDark = localStorage.getItem('sousou-theme-dark');
    const storedAutoPlay = localStorage.getItem('sousou-pref-auto');
    const storedPublic = localStorage.getItem('sousou-pref-public');

    if (storedDark !== null) setIsDarkTheme(JSON.parse(storedDark));
    if (storedAutoPlay !== null) setIsAutoPlay(JSON.parse(storedAutoPlay));
    if (storedPublic !== null) setIsPublicDefault(JSON.parse(storedPublic));
  }, []);

  const postsCollectionRef = useMemoFirebase(() => {
    if (!user) return null;
    return collection(firestore, `users/${user.uid}/posts`);
  }, [firestore, user]);

  const postsQuery = useMemoFirebase(() => {
    if (!postsCollectionRef) return null;
    return query(postsCollectionRef, orderBy('createdAt', 'desc'));
  }, [postsCollectionRef]);

  const { data: posts, isLoading: isLoadingPosts, error } = useCollection(postsQuery);
  const safePosts = useMemo(() => posts ?? [], [posts]);
  const hasPosts = safePosts.length > 0;
  const isEmpty = !isLoadingPosts && !hasPosts;

  useEffect(() => {
    if (openPostId && !safePosts.some((post: any) => post.id === openPostId)) {
      postRefs.current[openPostId]?.stopPlayer?.();
      setOpenPostId(undefined);
    }
  }, [openPostId, safePosts]);

  const handleLogout = useCallback(async () => {
    try {
      await auth.signOut();
      window.location.href = '/login';
    } catch (logoutError) {
      toast({ variant: 'destructive', title: 'ログアウトに失敗しました', description: 'ネットワークを確認して再度お試しください。' });
    }
  }, [auth, toast]);

  const mergePosts = useCallback(
    async (sourceId: string, targetId: string) => {
      if (!user || safePosts.length === 0) return;

      const sourcePost = safePosts.find((p) => p.id === sourceId);
      const targetPost = safePosts.find((p) => p.id === targetId);
      if (!sourcePost || !targetPost) {
        toast({ variant: 'destructive', title: 'エラー', description: '楽曲情報が見つかりません。' });
        return;
      }

      try {
        const sourceParts: any[] = JSON.parse(sourcePost.score);
        const targetParts: any[] = JSON.parse(targetPost.score);

        let sourceDuration = 0;
        sourceParts.forEach((part) => {
          part.notes.forEach((note: any) => {
            const noteEnd = Tone.Time(note.time).toSeconds() + Tone.Time(note.duration).toSeconds();
            if (noteEnd > sourceDuration) {
              sourceDuration = noteEnd;
            }
          });
        });

        const combinedPartsMap = new Map<string, any[]>();
        sourceParts.forEach((part) => {
          combinedPartsMap.set(part.instrument, [...part.notes]);
        });

        targetParts.forEach((part) => {
          const existing = combinedPartsMap.get(part.instrument) || [];
          const offsetNotes = part.notes.map((note: any) => ({
            ...note,
            time: Tone.Time(note.time).toSeconds() + sourceDuration,
          }));
          combinedPartsMap.set(part.instrument, [...existing, ...offsetNotes]);
        });

        targetParts.forEach((part) => {
          if (!combinedPartsMap.has(part.instrument)) {
            const offsetNotes = part.notes.map((note: any) => ({
              ...note,
              time: Tone.Time(note.time).toSeconds() + sourceDuration,
            }));
            combinedPartsMap.set(part.instrument, offsetNotes);
          }
        });

        const combinedParts = Array.from(combinedPartsMap.entries()).map(([instrument, notes]) => ({
          instrument,
          notes,
        }));

        const batch = writeBatch(firestore);
        const newDocRef = doc(collection(firestore, `users/${user.uid}/posts`));
        batch.set(newDocRef, {
          userId: user.uid,
          authorEmail: user.email,
          authorDisplayName: user.displayName,
          title: `${sourcePost.title} × ${targetPost.title}`,
          mood: sourcePost.mood,
          genre: sourcePost.genre,
          tempo: sourcePost.tempo,
          score: JSON.stringify(combinedParts),
          createdAt: serverTimestamp(),
          isPublic: false,
          tags: Array.from(new Set([...(sourcePost.tags || []), ...(targetPost.tags || [])])),
          likeCount: 0,
          likedBy: [],
        });

        await batch.commit();
        toast({ title: '成功', description: '楽曲を結合しました。' });
      } catch (mergeError) {
        console.error(mergeError);
        toast({ variant: 'destructive', title: '結合に失敗しました', description: '後でもう一度お試しください。' });
      }
    },
    [firestore, safePosts, toast, user]
  );

  const deletePost = useCallback(
    async (postToDelete: any) => {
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
        toast({ title: '削除完了', description: '楽曲を削除しました。' });
      } catch (deleteError) {
        console.error(deleteError);
        toast({ variant: 'destructive', title: '削除に失敗しました', description: '権限またはネットワークを確認してください。' });
      }
    },
    [firestore, toast, user]
  );

  const toggleLike = useCallback(
    async (post: any, _showAuthor: boolean) => {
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
            throw new Error('Document does not exist');
          }

          const data = postDoc.data();
          const likedBy = data.likedBy || [];
          const hasLiked = likedBy.includes(user.uid);

          const newLikedBy = hasLiked ? arrayRemove(user.uid) : arrayUnion(user.uid);
          const newLikeCount = likedBy.length + (hasLiked ? -1 : 1);

          transaction.update(postRef, {
            likedBy: newLikedBy,
            likeCount: newLikeCount,
          });

          if (data.isPublic) {
            transaction.update(publicPostRef, {
              likedBy: newLikedBy,
              likeCount: newLikeCount,
            });
          }
        });
      } catch (likeError) {
        console.error(likeError);
        const permissionError = new FirestorePermissionError({
          path: postRef.path,
          operation: 'update',
          requestResourceData: { like: !post.likedBy?.includes(user.uid) },
        });
        errorEmitter.emit('permission-error', permissionError);
      }
    },
    [firestore, toast, user]
  );

  const updatePreference = useCallback((key: 'dark' | 'auto' | 'public', value: boolean) => {
    switch (key) {
      case 'dark':
        setIsDarkTheme(value);
        localStorage.setItem('sousou-theme-dark', JSON.stringify(value));
        break;
      case 'auto':
        setIsAutoPlay(value);
        localStorage.setItem('sousou-pref-auto', JSON.stringify(value));
        break;
      case 'public':
        setIsPublicDefault(value);
        localStorage.setItem('sousou-pref-public', JSON.stringify(value));
        break;
      default:
        break;
    }
  }, []);

  if (isUserLoading || !user) {
    return (
      <div className="flex h-screen w-full flex-col items-center justify-center">
        <div className="h-12 w-12 animate-spin rounded-full border-b-2 border-primary" />
        <p className="mt-4 text-sm text-muted-foreground">プロフィールを読み込み中...</p>
      </div>
    );
  }

  const safeUser = user;

  const getDisplayName = () => {
    if (safeUser.displayName) return safeUser.displayName;
    if (safeUser.email) return safeUser.email.split('@')[0];
    return '匿名ユーザー';
  };

  const handleAccordionChange = useCallback(
    (value: string) => {
      if (openPostId && openPostId !== value) {
        postRefs.current[openPostId]?.stopPlayer?.();
      }

      if (!value) {
        if (openPostId) {
          postRefs.current[openPostId]?.stopPlayer?.();
        }
        setOpenPostId(undefined);
        return;
      }

      setOpenPostId(value);
    },
    [openPostId]
  );

  const settingsContent = (
    <motion.div
      key="settings"
      initial={{ opacity: 0, x: 30 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -30 }}
      transition={{ duration: 0.3 }}
      className="space-y-6"
    >
      <Card className="border-white/10 bg-white/5 p-5 backdrop-blur">
        <CardContent className="space-y-4 p-0">
          <div className="flex items-center justify-between">
            <div className="space-y-1">
              <p className="text-sm font-medium text-white/90">テーマ</p>
              <p className="text-xs text-white/60">アプリ全体のカラーモードを切り替えます。</p>
            </div>
            <div className="flex items-center gap-3 text-white/80">
              <SunMedium className="h-4 w-4" />
              <Switch checked={isDarkTheme} onCheckedChange={(checked) => updatePreference('dark', Boolean(checked))} />
              <MoonStar className="h-4 w-4" />
            </div>
          </div>
          <Separator className="bg-white/10" />
          <div className="flex items-center justify-between">
            <div className="space-y-1">
              <p className="text-sm font-medium text-white/90">自動再生</p>
              <p className="text-xs text-white/60">フィードで次の楽曲へ自動遷移します。</p>
            </div>
            <Switch checked={isAutoPlay} onCheckedChange={(checked) => updatePreference('auto', Boolean(checked))} />
          </div>
          <Separator className="bg-white/10" />
          <div className="flex items-center justify-between">
            <div className="space-y-1">
              <p className="text-sm font-medium text-white/90">公開デフォルト</p>
              <p className="text-xs text-white/60">作曲時に公開設定をデフォルトでオンにします。</p>
            </div>
            <Switch checked={isPublicDefault} onCheckedChange={(checked) => updatePreference('public', Boolean(checked))} />
          </div>
        </CardContent>
      </Card>

      <Card className="border-white/10 bg-white/5 p-5 backdrop-blur">
        <CardContent className="space-y-4 p-0">
          <div className="space-y-1">
            <p className="text-sm font-medium text-white/90">プロフィール</p>
            <p className="text-xs text-white/60">表示名・画像・パスワードをアップデートします。</p>
          </div>
          <Dialog>
            <DialogTrigger asChild>
              <Button className="w-full justify-between rounded-2xl bg-white/90 text-black">
                プロフィールを編集
                <ChevronRight className="h-4 w-4" />
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[430px]">
              <DialogHeader>
                <DialogTitle>プロフィール設定</DialogTitle>
              </DialogHeader>
              <ProfileEditor />
            </DialogContent>
          </Dialog>
        </CardContent>
      </Card>

      <Card className="border-white/10 bg-white/5 p-5 backdrop-blur">
        <CardContent className="flex flex-col gap-3 p-0">
          <p className="text-sm font-medium text-white/90">アカウント</p>
          <Button
            variant="ghost"
            onClick={handleLogout}
            className="flex w-full items-center justify-between rounded-2xl border border-white/10 bg-black/20 px-4 py-3 text-sm text-white/80 hover:bg-black/30"
          >
            <span className="flex items-center gap-2">
              <LogOut className="h-4 w-4" />
              ログアウト
            </span>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </CardContent>
      </Card>
    </motion.div>
  );

  const libraryContent = (
    <div className="space-y-4">
      {isLoadingPosts && (
        <div className="flex items-center justify-center rounded-3xl border border-white/10 bg-black/20 py-10 text-white/70">
          <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-primary" />
          <span className="ml-4 text-sm">楽曲を読み込んでいます...</span>
        </div>
      )}

      {hasPosts && (
        <Accordion
          type="single"
          collapsible
          value={openPostId}
          onValueChange={handleAccordionChange}
          className="space-y-3"
        >
          {safePosts.map((post: any) => (
            <AccordionItem key={post.id} value={post.id} className="overflow-hidden rounded-3xl border border-white/10 bg-white/5 backdrop-blur">
              <AccordionTrigger className="px-4 py-3 text-left text-base font-medium text-white/90">
                <div className="flex w-full flex-col gap-1 text-left">
                  <span>{post.title || '無題のトラック'}</span>
                  <span className="text-xs text-white/60">
                    {post.createdAt?.toDate ? new Date(post.createdAt.toDate()).toLocaleString() : '日時未設定'}
                  </span>
                </div>
              </AccordionTrigger>
              <AccordionContent className="px-2 pb-2">
                <UserPost
                  ref={(node) => {
                    postRefs.current[post.id] = node;
                  }}
                  post={post}
                  value={post.id}
                  onDelete={deletePost}
                  onCombine={mergePosts}
                  onLikeToggle={toggleLike}
                  isCombineActionAvailable={safePosts.length > 1}
                  otherPosts={safePosts.filter((other: any) => other.id !== post.id)}
                />
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      )}

      {isEmpty && (
        <div className="rounded-3xl border border-dashed border-white/20 bg-black/10 py-12 text-center text-white/70">
          <p className="text-sm">まだ保存した楽曲がありません。</p>
          <Button onClick={() => (window.location.href = '/craft')} className="mt-4 rounded-full bg-white px-6 text-black">
            楽曲を作成する
          </Button>
        </div>
      )}

      {error && (
        <div className="rounded-3xl border border-destructive/40 bg-destructive/10 p-4 text-center text-sm text-destructive">
          楽曲の読み込みで問題が発生しました。時間を置いてから再度お試しください。
        </div>
      )}
    </div>
  );

  const activityContent = (
    <motion.div
      key="activity"
      initial={{ opacity: 0, x: 30 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -30 }}
      transition={{ duration: 0.3 }}
      className="space-y-4"
    >
      {/* Activity content will be implemented here */}
    </motion.div>
  );

  return (
    <AppShell>
      <Tabs
        value={activeTab}
        onValueChange={(value: string) => setActiveTab(value as PreferenceTab)}
        className="flex h-screen w-full flex-col bg-background"
      >
        <header className="flex items-center justify-between p-4">
          <Avatar className="h-10 w-10 rounded-full">
            <AvatarImage src={user?.photoURL || undefined} alt={getDisplayName()} />
            <AvatarFallback>
              <UserRound className="h-10 w-10" />
            </AvatarFallback>
          </Avatar>
          <TabsList className="flex gap-2 rounded-full bg-white/5 p-1 text-white/70 backdrop-blur">
            {PRIMARY_PREFS.map((pref) => (
              <TabsTrigger
                key={pref.key}
                value={pref.key}
                className="flex items-center gap-2 rounded-full px-4 py-2 text-xs font-medium transition data-[state=active]:bg-white data-[state=active]:text-black"
              >
                <pref.icon className="h-4 w-4" />
                <span className="hidden sm:inline">{pref.label}</span>
              </TabsTrigger>
            ))}
          </TabsList>
        </header>
        <div className="flex-1 overflow-y-auto px-4 pb-32">
          <TabsContent value="library" className="h-full">
            {libraryContent}
          </TabsContent>
          <TabsContent value="activity" className="h-full">
            {activityContent}
          </TabsContent>
          <TabsContent value="settings" className="h-full">
            {settingsContent}
          </TabsContent>
        </div>
      </Tabs>
    </AppShell>
  );
}