'use client';

import { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useFirestore, useUser, errorEmitter, FirestorePermissionError } from '@/firebase';
import { doc, writeBatch } from 'firebase/firestore';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';
import { X } from 'lucide-react';
import { Badge } from '../ui/badge';

const FormSchema = z.object({
  title: z.string().min(1, { message: 'タイトルは必須です。' }),
  isPublic: z.boolean(),
  tags: z.array(z.string()),
});

type FormValues = z.infer<typeof FormSchema>;

interface EditPostModalProps {
  isOpen: boolean;
  onClose: () => void;
  post: any;
  onPostUpdate: (updatedData: Partial<FormValues>) => void;
}

export function EditPostModal({ isOpen, onClose, post, onPostUpdate }: EditPostModalProps) {
  const firestore = useFirestore();
  const { user } = useUser();
  const { toast } = useToast();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [tagInput, setTagInput] = useState('');

  const form = useForm<FormValues>({
    resolver: zodResolver(FormSchema),
    defaultValues: {
      title: '',
      isPublic: false,
      tags: [],
    },
  });

  useEffect(() => {
    if (post) {
      form.reset({
        title: post.title || '',
        isPublic: post.isPublic || false,
        tags: post.tags || [],
      });
    }
  }, [post, form]);

  const handleTagKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && tagInput.trim() !== '') {
      e.preventDefault();
      const currentTags = form.getValues('tags');
      if (!currentTags.includes(tagInput.trim())) {
        form.setValue('tags', [...currentTags, tagInput.trim()]);
        setTagInput('');
      }
    }
  };

  const removeTag = (tagToRemove: string) => {
    const currentTags = form.getValues('tags');
    form.setValue('tags', currentTags.filter(tag => tag !== tagToRemove));
  };


  const onSubmit = async (values: FormValues) => {
    if (!user || !post) return;
    setIsSubmitting(true);

    const updatedData = {
      title: values.title,
      isPublic: values.isPublic,
      tags: values.tags,
    };
    
    const batch = writeBatch(firestore);
    const userPostRef = doc(firestore, `users/${user.uid}/posts`, post.id);
    batch.update(userPostRef, updatedData);

    const publicPostRef = doc(firestore, `public_posts`, post.id);
    if (values.isPublic) {
      // Ensure authorEmail is included when making a post public
      const publicPostData = { ...post, ...updatedData, authorEmail: user.email };
      batch.set(publicPostRef, publicPostData, { merge: true });
    } else {
      batch.delete(publicPostRef);
    }

    batch.commit().then(() => {
      toast({
        title: '成功',
        description: '楽曲情報を更新しました。',
      });
      onPostUpdate(values);
      onClose();
      setIsSubmitting(false);
    }).catch(serverError => {
        // Handle user post update error
        const userPostPermissionError = new FirestorePermissionError({
          path: userPostRef.path,
          operation: 'update',
          requestResourceData: updatedData,
        });
        errorEmitter.emit('permission-error', userPostPermissionError);

        // Handle public post operation error
        if (values.isPublic) {
            const publicPostPermissionError = new FirestorePermissionError({
              path: publicPostRef.path,
              operation: 'write', // Could be create or update, 'write' is a safe generalization
              requestResourceData: { ...post, ...updatedData, authorEmail: user.email },
            });
            errorEmitter.emit('permission-error', publicPostPermissionError);
        } else {
            const publicPostPermissionError = new FirestorePermissionError({
              path: publicPostRef.path,
              operation: 'delete',
            });
            errorEmitter.emit('permission-error', publicPostPermissionError);
        }

        setIsSubmitting(false);
    });
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>楽曲情報の編集</DialogTitle>
          <DialogDescription>楽曲のタイトル、タグ、公開設定を変更できます。</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            <FormField
              control={form.control}
              name="title"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>タイトル</FormLabel>
                  <FormControl>
                    <Input {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormItem>
                <FormLabel>タグ</FormLabel>
                <FormControl>
                    <Input 
                        placeholder="タグを追加してEnter"
                        value={tagInput}
                        onChange={(e) => setTagInput(e.target.value)}
                        onKeyDown={handleTagKeyDown}
                    />
                </FormControl>
                 <div className="flex flex-wrap gap-2 mt-2">
                    {form.watch('tags').map(tag => (
                        <Badge key={tag} variant="secondary">
                            {tag}
                            <button type="button" onClick={() => removeTag(tag)} className="ml-1 rounded-full outline-none ring-offset-background focus:ring-2 focus:ring-ring focus:ring-offset-2">
                                <X className="h-3 w-3" />
                            </button>
                        </Badge>
                    ))}
                </div>
            </FormItem>


            <FormField
              control={form.control}
              name="isPublic"
              render={({ field }) => (
                <FormItem className="flex flex-row items-center justify-between rounded-lg border p-4">
                  <div className="space-y-0.5">
                    <FormLabel className="text-base">楽曲を公開する</FormLabel>
                    <p className="text-sm text-muted-foreground">
                      オンにすると「発見」ページで他のユーザーに表示されます。
                    </p>
                  </div>
                  <FormControl>
                    <Switch
                      checked={field.value}
                      onCheckedChange={field.onChange}
                    />
                  </FormControl>
                </FormItem>
              )}
            />

            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
                キャンセル
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? '更新中...' : '更新する'}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
