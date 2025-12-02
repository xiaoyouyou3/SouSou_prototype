'use client';
import { useState } from 'react';
import MusicPlayer from '@/components/sousou/music-player';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Badge } from '@/components/ui/badge';
import { Calendar, Tag } from 'lucide-react';
import { format } from 'date-fns';

export function UserPost({ post }: { post: any }) {
    const [parts, setParts] = useState<any[] | null>(null);

    const handleAccordionToggle = (isOpen: boolean) => {
        if (isOpen && !parts) {
            try {
                // Parse the score only when the accordion is opened
                setParts(JSON.parse(post.score));
            } catch (error) {
                console.error("Failed to parse score:", error);
            }
        }
    };

    return (
        <Accordion type="single" collapsible onValueChange={(value) => handleAccordionToggle(!!value)}>
            <AccordionItem value={post.id}>
                <AccordionTrigger>
                    <div className="flex flex-col items-start text-left">
                        <h3 className="font-semibold text-lg text-primary">{post.title}</h3>
                        <div className="flex items-center gap-2 text-sm text-muted-foreground mt-1">
                            <Calendar className="h-4 w-4" />
                            {post.createdAt ? format(post.createdAt.toDate(), 'yyyy/MM/dd HH:mm') : '日付不明'}
                        </div>
                    </div>
                </AccordionTrigger>
                <AccordionContent>
                   <div className="flex flex-wrap gap-2 mb-4">
                        <Badge variant="secondary">{post.genre}</Badge>
                        <Badge variant="secondary">{post.mood}</Badge>
                        <Badge variant="secondary">{post.tempo}</Badge>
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
    );
}
