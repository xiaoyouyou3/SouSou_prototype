'use client';
import React, { useState, useRef, useImperativeHandle } from 'react';
import { 
    AccordionContent, 
    AccordionItem, 
    AccordionTrigger 
} from '@/components/ui/accordion';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { CombinePostsModal } from './combine-posts-modal';
import { EditPostModal } from './edit-post-modal';
import MusicPlayer from '@/components/sousou/music-player';
import { Calendar, Combine, Edit, Tag, Trash2, User, Bot, WandSparkles, Heart } from 'lucide-react';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';
import { generatorTypes } from '@/lib/sousou-data';
import { useUser } from '@/firebase';

const getMoodColors = (mood?: string) => {
    switch (mood) {
        case 'happy':
            return 'bg-yellow-100/50 dark:bg-yellow-900/20 border-yellow-200 dark:border-yellow-800/50';
        case 'sad':
            return 'bg-blue-100/50 dark:bg-blue-900/20 border-blue-200 dark:border-blue-800/50';
        case 'energetic':
            return 'bg-orange-100/50 dark:bg-orange-900/20 border-orange-200 dark:border-orange-800/50';
        case 'calm':
            return 'bg-green-100/50 dark:bg-green-900/20 border-green-200 dark:border-green-800/50';
        case 'romantic':
            return 'bg-rose-100/50 dark:bg-rose-900/20 border-rose-200 dark:border-rose-800/50';
        case 'epic':
            return 'bg-purple-100/50 dark:bg-purple-900/20 border-purple-200 dark:border-purple-800/50';
        case 'mysterious':
            return 'bg-indigo-100/50 dark:bg-indigo-900/20 border-indigo-200 dark:border-indigo-800/50';
        case 'uplifting':
            return 'bg-cyan-100/50 dark:bg-cyan-900/20 border-cyan-200 dark:border-cyan-800/50';
        default:
            return 'border-border';
    }
};

export const UserPost = React.forwardRef<
    { stopPlayer: () => void },
    { 
        post: any, 
        value: string,
        showAuthor?: boolean, 
        onUpdate?: (updatedPost: any) => void,
        onCombine?: (sourcePostId: string, targetPostId: string) => Promise<void>,
        onDelete?: (postToDelete: any) => Promise<void>,
        onLikeToggle?: (postToLike: any, isPublic: boolean) => Promise<void>,
        isCombineActionAvailable?: boolean,
        otherPosts?: any[],
    }
>(({ 
    post, 
    value,
    showAuthor = false, 
    onUpdate,
    onCombine,
    onDelete,
    onLikeToggle,
    isCombineActionAvailable,
    otherPosts = [],
}, ref) => {
    const { user } = useUser();
    const [isEditing, setIsEditing] = useState(false);
    const [isCombineModalOpen, setIsCombineModalOpen] = useState(false);
    const [isCombiningInProgress, setIsCombiningInProgress] = useState(false);
    const [isDeleting, setIsDeleting] = useState(false);
    
    const musicPlayerRef = useRef<{ stop: () => void }>(null);

    useImperativeHandle(ref, () => ({
      stopPlayer: () => {
        musicPlayerRef.current?.stop();
      }
    }));

    const hasLiked = user && post.likedBy?.includes(user.uid);

    const parts = (() => {
      try {
        return JSON.parse(post.score);
      } catch (error) {
        console.error("Failed to parse score:", error);
        return null;
      }
    })();

    const getAuthorDisplayName = () => {
        if (post.authorDisplayName) return post.authorDisplayName;
        if (post.authorEmail) return post.authorEmail.split('@')[0];
        return '匿名ユーザー';
    };
    
    const generatorTypeInfo = generatorTypes.find(gt => gt.value === post.generatorType);
    const GeneratorIcon = generatorTypeInfo?.Icon || Bot;

    const handlePostUpdate = (updatedData: any) => {
        if (onUpdate) {
            onUpdate({ ...post, ...updatedData });
        }
    };
    
    const handleCombineRequest = async (targetPostId: string) => {
      if (!onCombine) return;
      setIsCombiningInProgress(true);
      await onCombine(post.id, targetPostId);
      setIsCombineModalOpen(false);
      setIsCombiningInProgress(false);
    };

    const handleDeleteRequest = async () => {
        if (!onDelete) return;
        setIsDeleting(true);
        await onDelete(post);
    };

    const handleLikeClick = (e: React.MouseEvent) => {
        e.stopPropagation();
        if (onLikeToggle) {
            onLikeToggle(post, showAuthor);
        }
    };
    
    return (
        <>
            <AccordionItem value={value} className={cn("border-b-0", getMoodColors(post.mood))}>
                 <div className="flex justify-between items-start p-4 hover:bg-black/5 rounded-t-lg">
                    <AccordionTrigger className="flex-1 pr-4 text-left hover:no-underline">
                        <div>
                            <p className="text-xl font-semibold mb-1">{post.title}</p>
                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground mt-1">
                                <div className="flex items-center gap-2">
                                    <Calendar className="h-4 w-4" />
                                    <span>{post.createdAt?.toDate ? format(post.createdAt.toDate(), 'yyyy/MM/dd HH:mm') : '日付不明'}</span>
                                </div>
                                {showAuthor ? (
                                    <div className="flex items-center gap-2">
                                        <User className="h-4 w-4" />
                                        <span>{getAuthorDisplayName()}</span>
                                    </div>
                                ) : (
                                    post.isPublic && <Badge variant="outline" className="border-green-500 text-green-500">公開中</Badge>
                                )}
                            </div>
                        </div>
                    </AccordionTrigger>
                    <div className="flex items-center gap-1 -my-2">
                        {user && onLikeToggle && (
                             <Button variant="ghost" size="icon" onClick={handleLikeClick} title="いいね">
                                <Heart className={cn("h-4 w-4", hasLiked && "fill-red-500 text-red-500")} />
                            </Button>
                        )}
                        <span className="text-sm text-muted-foreground min-w-[24px] text-center">{post.likeCount || 0}</span>

                        {!showAuthor && (
                            <>
                              {isCombineActionAvailable && (
                                 <Button variant="ghost" size="icon" onClick={() => setIsCombineModalOpen(true)} title="この曲に別の曲を結合する">
                                    <Combine className="h-4 w-4" />
                                </Button>
                              )}
                              <Button variant="ghost" size="icon" onClick={() => setIsEditing(true)} title="楽曲情報を編集する">
                                  <Edit className="h-4 w-4" />
                              </Button>
                               <AlertDialog>
                                <AlertDialogTrigger asChild>
                                    <Button variant="ghost" size="icon" title="楽曲を削除する">
                                        <Trash2 className="h-4 w-4 text-destructive" />
                                    </Button>
                                </AlertDialogTrigger>
                                <AlertDialogContent>
                                    <AlertDialogHeader>
                                    <AlertDialogTitle>本当に削除しますか？</AlertDialogTitle>
                                    <AlertDialogDescription>
                                        この操作は元に戻せません。楽曲「{post.title}」を完全に削除します。
                                    </AlertDialogDescription>
                                    </AlertDialogHeader>
                                    <AlertDialogFooter>
                                    <AlertDialogCancel disabled={isDeleting}>キャンセル</AlertDialogCancel>
                                    <AlertDialogAction onClick={handleDeleteRequest} disabled={isDeleting} className="bg-destructive hover:bg-destructive/90">
                                        {isDeleting ? '削除中...' : '削除'}
                                    </AlertDialogAction>
                                    </AlertDialogFooter>
                                </AlertDialogContent>
                            </AlertDialog>
                            </>
                        )}
                    </div>
                </div>

                <AccordionContent className="px-4 pb-4">
                     <div className="mb-4 space-y-3">
                         <div className="flex flex-wrap gap-2">
                            <Badge variant="secondary">{post.genre}</Badge>
                            <Badge variant="secondary">{post.mood}</Badge>
                            <Badge variant="secondary">{post.tempo}</Badge>
                            {generatorTypeInfo && (
                                <Badge variant="outline" className="gap-1.5">
                                    <GeneratorIcon className="h-3 w-3" />
                                    {generatorTypeInfo.label}
                                </Badge>
                            )}
                            {post.tags && post.tags.map((tag: string) => (
                               <Badge key={tag} variant="outline"><Tag className="w-3 h-3 mr-1" />{tag}</Badge>
                            ))}
                        </div>
                        {post.feeling && (
                            <blockquote className="mt-2 border-l-2 pl-6 italic text-muted-foreground">
                                <WandSparkles className="inline-block h-4 w-4 mr-2" />
                                {post.feeling}
                            </blockquote>
                        )}
                    </div>
                    {parts ? (
                        <MusicPlayer ref={musicPlayerRef} title={post.title} parts={parts} mood={post.mood} />
                    ) : (
                        <div className="flex items-center justify-center h-24">
                            <p>楽譜の解析に失敗しました。</p>
                        </div>
                    )}
                </AccordionContent>
            </AccordionItem>

            {!showAuthor && onUpdate && (
                 <EditPostModal
                    isOpen={isEditing}
                    onClose={() => setIsEditing(false)}
                    post={post}
                    onPostUpdate={handlePostUpdate}
                />
            )}
            {!showAuthor && onCombine && (
              <CombinePostsModal
                isOpen={isCombineModalOpen}
                onClose={() => setIsCombineModalOpen(false)}
                posts={otherPosts}
                onCombine={handleCombineRequest}
                isCombining={isCombiningInProgress}
              />
            )}
        </>
    );
});
UserPost.displayName = 'UserPost';

    