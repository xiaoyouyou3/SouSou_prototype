'use client';
import { useState } from 'react';
import * as Tone from 'tone';
import MusicPlayer from '@/components/sousou/music-player';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Calendar, Download, Edit, Tag, User, Combine, Trash2 } from 'lucide-react';
import { format } from 'date-fns';
import { Midi } from '@tonejs/midi';
import { EditPostModal } from './edit-post-modal';
import { CombinePostsModal } from './combine-posts-modal';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';


export function UserPost({ 
    post: initialPost, 
    showAuthor = false, 
    onUpdate,
    onCombine,
    onDelete,
    isCombineActionAvailable,
    otherPosts = []
}: { 
    post: any, 
    showAuthor?: boolean, 
    onUpdate?: (updatedPost: any) => void,
    onCombine?: (sourcePostId: string, targetPostId: string) => Promise<void>,
    onDelete?: (postToDelete: any) => Promise<void>,
    isCombineActionAvailable?: boolean,
    otherPosts?: any[]
}) {
    const [post, setPost] = useState(initialPost);
    const [parts, setParts] = useState<any[] | null>(null);
    const [isEditing, setIsEditing] = useState(false);
    const [isCombineModalOpen, setIsCombineModalOpen] = useState(false);
    const [isCombiningInProgress, setIsCombiningInProgress] = useState(false);
    const [isDeleting, setIsDeleting] = useState(false);


    const handleAccordionToggle = (isOpen: boolean) => {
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

    const handleDownloadMidi = () => {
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
                        case 'synth': instrumentNumber = 81; break; // lead 2 (sawtooth)
                        case 'guitar': instrumentNumber = 25; break; // acoustic guitar (steel)
                        case 'bass': instrumentNumber = 33; break; // electric bass (finger)
                        case 'drums': instrumentNumber = 118; break; // synth drum
                        case 'pad': instrumentNumber = 89; break; // pad 2 (warm)
                        default: instrumentNumber = 0;
                    }
                    instrumentMap.set(partData.instrument, instrumentNumber);
                }

                track.instrument.number = instrumentNumber;

                partData.notes.forEach((note: any) => {
                    try {
                        const noteNames = note.note.split(' ');
                        noteNames.forEach((noteName: string) => {
                           track.addNote({
                                name: noteName,
                                time: note.time,
                                duration: note.duration,
                           });
                        });
                    } catch (e) {
                        console.warn(`Skipping invalid note for MIDI conversion: ${note.note}`, e);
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
        const updatedPost = { ...post, ...updatedData };
        setPost(updatedPost);
        if (onUpdate) {
            onUpdate(updatedPost);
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
        // The component will be unmounted by the parent, so no need to set isDeleting to false
    };

    return (
        <>
            <Accordion type="single" collapsible onValueChange={(value) => handleAccordionToggle(!!value)}>
                <AccordionItem value={post.id} className="border-b-0">
                    <div className="relative rounded-lg border p-4 transition-all hover:bg-muted/50">
                        <AccordionTrigger className="py-0 pr-36">
                            <div className="flex w-full flex-col items-start justify-between gap-2 text-left sm:flex-row sm:items-center">
                                <div className="flex flex-col">
                                    <h3 className="font-semibold text-lg text-primary">{post.title}</h3>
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
                        </AccordionTrigger>
                         <div className="absolute top-4 right-2 flex items-center gap-1">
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
                            <Button variant="ghost" size="icon" onClick={handleDownloadMidi} disabled={!parts} title="MIDIファイルをダウンロード">
                                <Download className="h-4 w-4" />
                            </Button>
                        </div>
                    </div>
                    <AccordionContent className="p-4">
                        <div className="flex flex-wrap gap-2 mb-4">
                            <Badge variant="secondary">{post.genre}</Badge>
                            <Badge variant="secondary">{post.mood}</Badge>
                            <Badge variant="secondary">{post.tempo}</Badge>
                            {post.tags && post.tags.map((tag: string) => (
                               <Badge key={tag} variant="outline"><Tag className="w-3 h-3 mr-1" />{tag}</Badge>
                            ))}
                        </div>
                        {parts ? (
                            <MusicPlayer title={post.title} parts={parts} />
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
            {!showAuthor && isCombineActionAvailable && onCombine && (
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
