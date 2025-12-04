'use client';

import { useState, useTransition } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useUser, useAuth } from '@/firebase';
import { updateProfile, updatePassword, reauthenticateWithCredential, EmailAuthProvider } from 'firebase/auth';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Separator } from '@/components/ui/separator';
import { DialogContent, DialogHeader, DialogTitle, DialogDescription, Dialog, DialogFooter, DialogTrigger } from '@/components/ui/dialog';
import { User, KeyRound, Image as ImageIcon, Eye, EyeOff, WandSparkles } from 'lucide-react';
import { FirebaseError } from 'firebase/app';
import { Label } from '@/components/ui/label';
import { generateProfileIcon } from '@/ai/flows/generate-profile-icon';

const profileFormSchema = z.object({
  displayName: z.string().max(50, { message: '50文字以内で入力してください。' }).optional(),
  photoURL: z.string().url({ message: '有効なURLを入力してください。' }).or(z.literal('')).optional(),
});

const passwordFormSchema = z.object({
  newPassword: z.string().min(6, { message: '新しいパスワードは6文字以上で入力してください。' }),
  confirmPassword: z.string().min(6, { message: '確認用パスワードは6文字以上で入力してください。' }),
}).refine(data => data.newPassword === data.confirmPassword, {
  message: '新しいパスワードが一致しません。',
  path: ['confirmPassword'],
});

type ProfileFormValues = z.infer<typeof profileFormSchema>;
type PasswordFormValues = z.infer<typeof passwordFormSchema>;

export function ProfileEditor() {
  const { user } = useUser();
  const auth = useAuth();
  const { toast } = useToast();

  const [isProfileSubmitting, setIsProfileSubmitting] = useState(false);
  const [isPasswordSubmitting, setIsPasswordSubmitting] = useState(false);
  const [reauthPassword, setReauthPassword] = useState('');
  const [isReauthDialogOpen, setIsReauthDialogOpen] = useState(false);
  const [pendingPasswordForm, setPendingPasswordForm] = useState<PasswordFormValues | null>(null);
  const [reauthError, setReauthError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [isGeneratingIcon, startIconGeneration] = useTransition();


  const profileForm = useForm<ProfileFormValues>({
    resolver: zodResolver(profileFormSchema),
    defaultValues: {
      displayName: user?.displayName || '',
      photoURL: user?.photoURL || '',
    },
  });

  const passwordForm = useForm<PasswordFormValues>({
    resolver: zodResolver(passwordFormSchema),
    defaultValues: { newPassword: '', confirmPassword: '' },
  });
  
  const handleGenerateIcon = () => {
    const displayName = profileForm.getValues('displayName');
    if (!displayName) {
        toast({
            variant: 'destructive',
            title: 'エラー',
            description: 'アイコンを生成するには、まず表示名を入力してください。'
        });
        return;
    }
    startIconGeneration(async () => {
        try {
            const imageUrl = await generateProfileIcon(displayName);
            profileForm.setValue('photoURL', imageUrl);
            toast({ title: '成功', description: '新しいアイコンを生成しました。' });
        } catch (e: any) {
            console.error(e);
            toast({ variant: 'destructive', title: 'エラー', description: `アイコンの生成に失敗しました: ${e.message}` });
        }
    });
  };

  const onProfileSubmit = async (values: ProfileFormValues) => {
    if (!user) return;
    setIsProfileSubmitting(true);
    try {
      await updateProfile(user, {
        displayName: values.displayName,
        photoURL: values.photoURL,
      });
      toast({ title: '成功', description: 'プロフィールを更新しました。' });
      // Force a reload to reflect changes in header, etc.
      window.location.reload();
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'エラー', description: `プロフィールの更新に失敗しました: ${error.message}` });
    } finally {
      setIsProfileSubmitting(false);
    }
  };

  const onPasswordSubmit = (values: PasswordFormValues) => {
    setPendingPasswordForm(values);
    setIsReauthDialogOpen(true);
  };
  
  const handleReauthAndChangePassword = async () => {
    if (!user || !user.email || !pendingPasswordForm) return;

    setIsPasswordSubmitting(true);
    setReauthError(null);

    try {
      const credential = EmailAuthProvider.credential(user.email, reauthPassword);
      await reauthenticateWithCredential(user, credential);
      
      await updatePassword(user, pendingPasswordForm.newPassword);
      
      toast({ title: '成功', description: 'パスワードを更新しました。' });
      setIsReauthDialogOpen(false);
      setPendingPasswordForm(null);
      setReauthPassword('');
      passwordForm.reset();

    } catch (error: any) {
        if (error instanceof FirebaseError) {
            if (error.code === 'auth/wrong-password') {
                setReauthError('現在のパスワードが間違っています。');
            } else {
                setReauthError(`再認証に失敗しました: ${error.message}`);
            }
        } else {
            setReauthError('予期せぬエラーが発生しました。');
        }
    } finally {
      setIsPasswordSubmitting(false);
    }
  };

  return (
    <>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>プロフィール設定</DialogTitle>
          <DialogDescription>
            表示名、プロフィール画像、パスワードを変更できます。
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 py-4">
          <Form {...profileForm}>
            <form onSubmit={profileForm.handleSubmit(onProfileSubmit)} className="space-y-4">
              <FormField
                control={profileForm.control}
                name="displayName"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>表示名</FormLabel>
                    <FormControl>
                      <Input placeholder="新しい表示名" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={profileForm.control}
                name="photoURL"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>プロフィール画像URL</FormLabel>
                    <div className="flex items-center gap-2">
                        <FormControl>
                          <Input placeholder="https://example.com/image.png" {...field} />
                        </FormControl>
                        <Button type="button" variant="outline" size="icon" onClick={handleGenerateIcon} disabled={isGeneratingIcon}>
                            <WandSparkles className={isGeneratingIcon ? 'animate-spin' : ''}/>
                        </Button>
                    </div>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <Button type="submit" disabled={isProfileSubmitting || isGeneratingIcon}>
                {isProfileSubmitting ? '更新中...' : 'プロフィールを更新'}
              </Button>
            </form>
          </Form>

          <Separator className="my-4" />

          <div>
             <h3 className="text-lg font-medium flex items-center gap-2">
                <KeyRound />
                パスワード変更
            </h3>
             <p className="text-sm text-muted-foreground mt-1">
                セキュリティのため、パスワード変更時には現在のパスワードの入力が必要です。
            </p>
          </div>
          <Form {...passwordForm}>
            <form onSubmit={passwordForm.handleSubmit(onPasswordSubmit)} className="mt-4 space-y-4">
               <div className="relative">
                <FormField
                    control={passwordForm.control}
                    name="newPassword"
                    render={({ field }) => (
                    <FormItem>
                        <FormLabel>新しいパスワード</FormLabel>
                         <FormControl>
                            <Input type={showPassword ? 'text' : 'password'} placeholder="••••••" {...field} />
                        </FormControl>
                        <FormMessage />
                    </FormItem>
                    )}
                />
              </div>
               <div className="relative">
                <FormField
                    control={passwordForm.control}
                    name="confirmPassword"
                    render={({ field }) => (
                    <FormItem>
                        <FormLabel>新しいパスワード（確認用）</FormLabel>
                        <FormControl>
                            <Input type={showPassword ? 'text' : 'password'} placeholder="••••••" {...field} />
                        </FormControl>
                        <FormMessage />
                    </FormItem>
                    )}
                />
               </div>
                <div className="flex items-center space-x-2">
                    <button type="button" onClick={() => setShowPassword(p => !p)} className="text-sm text-muted-foreground hover:text-foreground flex items-center gap-2">
                        {showPassword ? <EyeOff /> : <Eye />}
                        {showPassword ? 'パスワードを隠す' : 'パスワードを表示'}
                    </button>
                </div>

              <Button type="submit">
                パスワードを変更する
              </Button>
            </form>
          </Form>
        </div>
      </DialogContent>

      <Dialog open={isReauthDialogOpen} onOpenChange={setIsReauthDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>本人確認</DialogTitle>
            <DialogDescription>
              セキュリティのため、現在のパスワードを再度入力してください。
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
             <div className="space-y-2">
                <Label htmlFor="reauth-password">現在のパスワード</Label>
                <Input 
                    id="reauth-password"
                    type="password"
                    value={reauthPassword}
                    onChange={(e) => setReauthPassword(e.target.value)}
                    placeholder="••••••"
                />
            </div>
            {reauthError && <p className="text-sm text-destructive">{reauthError}</p>}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsReauthDialogOpen(false)} disabled={isPasswordSubmitting}>
              キャンセル
            </Button>
            <Button onClick={handleReauthAndChangePassword} disabled={isPasswordSubmitting || !reauthPassword}>
              {isPasswordSubmitting ? '処理中...' : '確認してパスワードを変更'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
