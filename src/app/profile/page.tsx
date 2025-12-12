'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';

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
import { Switch } from '@/components/ui/switch';
import MusicPlayer from '@/components/sousou/music-player';

import {
  useUser,
  useFirestore,
  useCollection,
  useMemoFirebase,
  errorEmitter,
  FirestorePermissionError,
  useAuth,
} from '@/firebase';

type PreferenceTab = 'library' | 'settings';

const PRIMARY_PREFS: { key: PreferenceTab; label: string; icon: LucideIcon }[] = [
  { key: 'library', label: 'ライブラリ', icon: Music4 },
  { key: 'settings', label: '設定', icon: SlidersHorizontal },
];

export default function ProfilePage() {
  const { user, isUserLoading } = useUser();
  const auth = useAuth();
  const firestore = useFirestore();
  const { toast } = useToast();

  const [activeTab, setActiveTab] = useState<PreferenceTab>('library');
  const [isDarkTheme, setIsDarkTheme] = useState(true);
  const [isAutoPlay, setIsAutoPlay] = useState(true);
  const [isPublicDefault, setIsPublicDefault] = useState(true);
  const [selectedPostIndex, setSelectedPostIndex] = useState<number | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  useEffect(() => {
    if (!isUserLoading && !user) {
      window.location.href = '/login';
    }
  }, [isUserLoading, user]);

  useEffect(() => {
    const storedDark = localStorage.getItem('sousou-theme-dark');
    const storedAutoPlay = localStorage.getItem('sousou-pref-auto');
    const storedPublic = localStorage.getItem('sousou-pref-public');

    if (storedDark !== null) {
      const isDark = JSON.parse(storedDark);
      setIsDarkTheme(isDark);
      if (isDark) {
        document.documentElement.classList.add('dark');
      } else {
        document.documentElement.classList.remove('dark');
      }
    }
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
  const currentPost = selectedPostIndex !== null ? safePosts[selectedPostIndex] : null;
  const currentParts = useMemo(() => {
    if (!currentPost) return null;
    try {
      return JSON.parse(currentPost.score);
    } catch (error) {
      console.error('Failed to parse score:', error);
      return null;
    }
  }, [currentPost]);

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
        if (value) {
          document.documentElement.classList.add('dark');
        } else {
          document.documentElement.classList.remove('dark');
        }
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
    return 'Anonymous User';
  };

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

      <Button
        variant="ghost"
        onClick={handleLogout}
        className="w-full justify-center rounded-full text-sm font-semibold text-red-400 hover:bg-transparent hover:text-red-300"
      >
        ログアウト
      </Button>
    </motion.div>
  );

  const openModal = useCallback(
    (index: number) => {
      setSelectedPostIndex(index);
      setIsModalOpen(true);
    },
    []
  );

  const closeModal = useCallback(() => {
    setIsModalOpen(false);
    setSelectedPostIndex(null);
  }, []);

  const handleNextInModal = useCallback(() => {
    if (selectedPostIndex === null) return;
    const nextIndex = (selectedPostIndex + 1) % safePosts.length;
    setSelectedPostIndex(nextIndex);
  }, [safePosts.length, selectedPostIndex]);

  const handlePrevInModal = useCallback(() => {
    if (selectedPostIndex === null) return;
    const prevIndex = (selectedPostIndex - 1 + safePosts.length) % safePosts.length;
    setSelectedPostIndex(prevIndex);
  }, [safePosts.length, selectedPostIndex]);

  const libraryContent = (
    <div className="space-y-6">
      {hasPosts && (
        <>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {safePosts.map((post: any, index: number) => (
              <button
                key={post.id}
                onClick={() => openModal(index)}
                className="group relative aspect-square overflow-hidden rounded-2xl border border-white/10 bg-white/5 text-left shadow-glow transition hover:-translate-y-1 hover:shadow-lg"
              >
                <div className="absolute inset-0 bg-gradient-to-b from-white/10 via-black/10 to-black/50 opacity-80 group-hover:opacity-100" />
                <div className="absolute inset-0 flex items-end p-3">
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-white line-clamp-3">
                      {post.title || '無題のトラック'}
                    </p>
                  </div>
                </div>
              </button>
            ))}
          </div>

          <Dialog open={isModalOpen} onOpenChange={(open) => (open ? setIsModalOpen(true) : closeModal())}>
            <DialogContent className="w-full max-w-4xl border-white/10 bg-background/90 p-0 text-white shadow-2xl backdrop-blur">
              {currentPost && (
                <div className="flex flex-col gap-4 p-4 sm:p-6">
                  <DialogHeader className="sr-only">
                    <DialogTitle>保存した楽曲</DialogTitle>
                  </DialogHeader>
                  <div className="flex items-center justify-between">
                    <div className="space-y-1">
                      <p className="text-xs uppercase tracking-[0.3em] text-white/60">My Track</p>
                      <h2 className="text-xl font-headline text-white sm:text-2xl">
                        {currentPost.title || '無題のトラック'}
                      </h2>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={handlePrevInModal}
                        className="h-10 w-10 rounded-full border border-white/10 text-white/80"
                        disabled={safePosts.length <= 1}
                      >
                        ←
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={handleNextInModal}
                        className="h-10 w-10 rounded-full border border-white/10 text-white/80"
                        disabled={safePosts.length <= 1}
                      >
                        →
                      </Button>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                    {currentParts ? (
                      <MusicPlayer title={currentPost.title} parts={currentParts} mood={currentPost.mood} />
                    ) : (
                      <div className="flex h-32 items-center justify-center text-sm text-white/70">
                        楽譜データの読み込みに失敗しました。
                      </div>
                    )}
                  </div>
                </div>
              )}
            </DialogContent>
          </Dialog>
        </>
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