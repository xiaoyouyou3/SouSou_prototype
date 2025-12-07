'use client';
import { useState } from 'react';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { CombinePostsModal } from './combine-posts-modal';
import { EditPostModal } from './edit-post-modal';
import MusicPlayer from '@/components/sousou/music-player';
import { Midi } from '@tonejs/midi';
import { Calendar, Combine, Download, Edit, Tag, Trash2, User, Bot, WandSparkles, Heart, ChevronDown } from 'lucide-react';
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

export function UserPost({ 
    post, 
    showAuthor = false, 
    onUpdate,
    onCombine,
    onDelete,
    onLikeToggle,
    isCombineActionAvailable,
    otherPosts = []
}: { 
    post: any, 
    showAuthor?: boolean, 
    onUpdate?: (updatedPost: any) => void,
    onCombine?: (sourcePostId: string, targetPostId: string) => Promise<void>,
    onDelete?: (postToDelete: any) => Promise<void>,
    onLikeToggle?: (postToLike: any, isPublic: boolean) => Promise<void>,
    isCombineActionAvailable?: boolean,
    otherPosts?: any[]
}) {
    const { user } = useUser();
    const [parts, setParts] = useState<any[] | null>(null);
    const [isEditing, setIsEditing] = useState(false);
    const [isCombineModalOpen, setIsCombineModalOpen] = useState(false);
    const [isCombiningInProgress, setIsCombiningInProgress] = useState(false);
    const [isDeleting, setIsDeleting] = useState(false);
    const [accordionValue, setAccordionValue] = useState<string | undefined>(undefined);

    const hasLiked = user && post.likedBy?.includes(user.uid);

    const handleAccordionToggle = (value: string) => {
        const isOpen = !!value;
        setAccordionValue(isOpen ? value : undefined);
        if (isOpen && !parts) {
            try {
                setParts(JSON.parse(post.score));
            } catch (error) {
                console.error("Failed to parse score:", error);
            }
        }
    };

    const getAuthorDisplayName = () => {
        if (!post.authorEmail) return '匿名ユーザー';
        return post.authorEmail.split('@')[0];
    };
    
    const generatorTypeInfo = generatorTypes.find(gt => gt.value === post.generatorType);
    const GeneratorIcon = generatorTypeInfo?.Icon || Bot;


    const handleDownloadMidi = (e: React.MouseEvent) => {
        e.stopPropagation();
        if (!parts) return;

        try {
            const midi = new Midi();
            const tempo = post.tempo === 'slow' ? 80 : post.tempo === 'fast' ? 160 : 120;
            midi.header.setTempo(tempo);
            
            const instrumentMap = new Map<string, number>();

            parts.forEach(partData => {
                const track = midi.addTrack();
                let instrumentNumber = 0; // Default to acoustic grand piano
                if (instrumentMap.has(partData.instrument)) {
                    instrumentNumber = instrumentMap.get(partData.instrument)!;
                } else {
                    switch (partData.instrument.toLowerCase()) {
                        case 'piano': instrumentNumber = 0; break;
                        case 'electric piano': instrumentNumber = 4; break;
                        case 'synth': instrumentNumber = 81; break;
                        case 'guitar': instrumentNumber = 25; break;
                        case 'bass': instrumentNumber = 33; break;
                        case 'drums': instrumentNumber = 118; break;
                        case 'pad': instrumentNumber = 89; break;
                        default: instrumentNumber = 0;
                    }
                    instrumentMap.set(partData.instrument, instrumentNumber);
                }

                track.instrument.number = instrumentNumber;

                partData.notes.forEach((note: any) => {
                    try {
                        const noteNames = note.note.split(' ');
                        track.addNote({
                            name: noteNames,
                            time: note.time,
                            duration: note.duration,
                        });
                    } catch (e) {
                        console.warn(`Skipping invalid note for MIDI conversion: ${'\'\''}${note.note}${'\'\''}`, e);
                    }
                });
            });
    
            const blob = new Blob([midi.toArray()], { type: 'audio/midi' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `${post.title.replace(/ /g, '_')}.mid`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);

        } catch (error) {
            console.error("Failed to create or download MIDI file:", error);
        }
    };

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
            <Accordion type="single" collapsible value={accordionValue} onValueChange={handleAccordionToggle}>
                <AccordionItem value={post.id} className="border-b-0">
                     <div 
                        data-state={accordionValue === post.id ? 'open' : 'closed'}
                        className={cn(
                            "relative rounded-lg border p-4 transition-all",
                            getMoodColors(post.mood)
                        )}
                    >
                        <div className="flex items-center justify-between">
                            <div className="flex w-full flex-col items-start justify-between gap-2 text-left sm:flex-row sm:items-center">
                                <div className="flex flex-col pr-28">
                                    <h3 className="font-semibold text-lg">{post.title}</h3>
                                    <div className="flex items-center gap-2 text-sm text-muted-foreground mt-1">
                                        <Calendar className="h-4 w-4" />
                                        {post.createdAt?.toDate ? format(post.createdAt.toDate(), 'yyyy/MM/dd HH:mm') : '日付不明'}
                                    </div>
                                </div>
                                {showAuthor ? (
                                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                                        <User className="h-4 w-4" />
                                        <span>{getAuthorDisplayName()}</span>
                                    </div>
                                ) : (
                                    <div className="flex items-center gap-2">
                                        {post.isPublic && <Badge variant="outline" className="border-green-500 text-green-500">公開中</Badge>}
                                    </div>
                                )}
                            </div>

                             <div className="absolute top-4 right-2 flex items-center gap-1">
                                {user && onLikeToggle && (
                                    <Button variant="ghost" size="icon" onClick={handleLikeClick} title="いいね">
                                        <Heart className={cn("h-4 w-4", hasLiked && "fill-red-500 text-red-500")} />
                                    </Button>
                                )}
                                <span className="text-sm text-muted-foreground min-w-[24px] text-center">{post.likeCount || 0}</span>

                                {!showAuthor && (
                                    <>
                                      {isCombineActionAvailable && (
                                         <Button variant="ghost" size="icon" onClick={(e) => { e.stopPropagation(); setIsCombineModalOpen(true); }} title="この曲に別の曲を結合する">
                                            <Combine className="h-4 w-4" />
                                        </Button>
                                      )}
                                      <Button variant="ghost" size="icon" onClick={(e) => { e.stopPropagation(); setIsEditing(true); }} title="楽曲情報を編集する">
                                          <Edit className="h-4 w-4" />
                                      </Button>
                                       <AlertDialog>
                                        <AlertDialogTrigger asChild>
                                            <Button variant="ghost" size="icon" onClick={(e) => e.stopPropagation()} title="楽曲を削除する">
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
                                <Button variant="ghost" size="icon" onClick={handleDownloadMidi} disabled={!parts} title="MIDIファイルをダウンロード">
                                    <Download className="h-4 w-4" />
                                </Button>
                                 <AccordionTrigger>
                                    <div className="p-2">
                                        <ChevronDown className="h-4 w-4 shrink-0 transition-transform duration-200" />
                                    </div>
                                 </AccordionTrigger>
                            </div>
                        </div>

                    </div>
                    <AccordionContent className="p-4">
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
                            <MusicPlayer title={post.title} parts={parts} mood={post.mood} />
                        ) : (
                            <div className="flex items-center justify-center h-24">
                                <p>楽曲を読み込み中...</p>
                            </div>
                        )}
                    </AccordionContent>
                </AccordionItem>
            </Accordion>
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
}
