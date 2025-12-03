'use client';

import { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Label } from '@/components/ui/label';

interface CombinePostsModalProps {
  isOpen: boolean;
  onClose: () => void;
  posts: any[];
  onCombine: (targetPostId: string) => void;
  isCombining: boolean;
}

export function CombinePostsModal({ isOpen, onClose, posts, onCombine, isCombining }: CombinePostsModalProps) {
  const [selectedPostId, setSelectedPostId] = useState<string | undefined>(undefined);

  const handleCombine = () => {
    if (selectedPostId) {
      onCombine(selectedPostId);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>楽曲を結合</DialogTitle>
          <DialogDescription>現在の楽曲の後ろに結合する曲を選択してください。</DialogDescription>
        </DialogHeader>
        <ScrollArea className="h-72 w-full rounded-md border">
            <RadioGroup 
                value={selectedPostId} 
                onValueChange={setSelectedPostId}
                className="p-4"
            >
                {posts.map(post => (
                    <div key={post.id} className="flex items-center space-x-2 p-2 rounded-md hover:bg-muted">
                        <RadioGroupItem value={post.id} id={post.id} />
                        <Label htmlFor={post.id} className="flex-1 cursor-pointer">{post.title}</Label>
                    </div>
                ))}
            </RadioGroup>
        </ScrollArea>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={isCombining}>
            キャンセル
          </Button>
          <Button type="button" onClick={handleCombine} disabled={!selectedPostId || isCombining}>
            {isCombining ? '結合中...' : '結合する'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
