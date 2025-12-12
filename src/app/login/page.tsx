'use client';

import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useRouter } from 'next/navigation';
import { onAuthStateChanged } from 'firebase/auth';
import { FirebaseError } from 'firebase/app';

import { AppShell } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAuth } from '@/firebase';
import { initiateEmailSignIn, initiateEmailSignUp } from '@/firebase/non-blocking-login';
import { Eye, EyeOff, Lock, Mail, Music, ShieldAlert } from 'lucide-react';
import Image from 'next/image';

const passwordRegex = /^[0-9A-Za-z@*\-+!?#$%&\uFFE5]+$/;

const signInSchema = z.object({
  email: z.string().email({ message: '有効なメールアドレスを入力してください。' }),
  password: z
    .string()
    .min(8, { message: 'パスワードは8文字以上で入力してください。' })
    .max(32, { message: 'パスワードは32文字以内で入力してください。' })
    .regex(passwordRegex, { message: '許可された文字（英数字と @ * - + ! ? # $ % & ￥）のみ使用できます。' }),
});

const signUpSchema = signInSchema.extend({
  passwordConfirm: z.string().min(1, { message: 'パスワード（確認）を入力してください。' }),
}).refine(({ password, passwordConfirm }) => password === passwordConfirm, {
  path: ['passwordConfirm'],
  message: 'パスワードが一致しません。',
});

type SignInValues = z.infer<typeof signInSchema>;
type SignUpValues = z.infer<typeof signUpSchema>;

export default function LoginPage() {
  const auth = useAuth();
  const router = useRouter();

  const [activeTab, setActiveTab] = useState<'signin' | 'signup'>('signin');
  const [authError, setAuthError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [signInPasswordVisible, setSignInPasswordVisible] = useState(false);
  const [signUpPasswordVisible, setSignUpPasswordVisible] = useState(false);
  const [signUpConfirmVisible, setSignUpConfirmVisible] = useState(false);

  const signInForm = useForm<SignInValues>({
    resolver: zodResolver(signInSchema),
    defaultValues: {
      email: '',
      password: '',
    },
    mode: 'onChange',
  });

  const signUpForm = useForm<SignUpValues>({
    resolver: zodResolver(signUpSchema),
    defaultValues: {
      email: '',
      password: '',
      passwordConfirm: '',
    },
    mode: 'onChange',
  });

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (user) {
        router.replace('/');
      } else {
        setIsLoading(false);
      }
    });

    return () => unsubscribe();
  }, [auth, router]);

  const handleAuthError = (error: FirebaseError) => {
    switch (error.code) {
      case 'auth/user-not-found':
        setAuthError('このメールアドレスのユーザーは見つかりませんでした。');
        break;
      case 'auth/wrong-password':
        setAuthError('パスワードが間違っています。');
        break;
      case 'auth/email-already-in-use':
        setAuthError('このメールアドレスは既に使用されています。');
        break;
      case 'auth/invalid-email':
        setAuthError('無効なメールアドレスです。');
        break;
      case 'auth/weak-password':
        setAuthError('パスワードポリシーを満たしていません。');
        break;
      default:
        setAuthError('エラーが発生しました。もう一度お試しください。');
        break;
    }
  };

  const handleSignIn = async (values: SignInValues) => {
    setIsSubmitting(true);
    setAuthError(null);
    try {
      await initiateEmailSignIn(auth, values.email, values.password);
    } catch (error) {
      if (error instanceof FirebaseError) {
        handleAuthError(error);
      } else {
        setAuthError('予期せぬエラーが発生しました。');
      }
      setIsSubmitting(false);
    }
  };

  const handleSignUp = async (values: SignUpValues) => {
    setIsSubmitting(true);
    setAuthError(null);
    try {
      await initiateEmailSignUp(auth, values.email, values.password);
    } catch (error) {
      if (error instanceof FirebaseError) {
        handleAuthError(error);
      } else {
        setAuthError('予期せぬエラーが発生しました。');
      }
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex h-screen w-full flex-col items-center justify-center">
        <div className="h-12 w-12 animate-spin rounded-full border-b-2 border-primary"></div>
        <p className="mt-6 text-sm text-muted-foreground">サインイン状態を確認しています...</p>
      </div>
    );
  }

  return (
    <AppShell showBottomNav={false} className="flex items-center justify-center">
      <div className="relative w-full max-w-md space-y-10">
        <header className="space-y-3 text-center">
          <div className="mx-auto h-20 w-20">
            <Image
              src="/logo_new.png"
              alt="SouSou ロゴ"
              width={80}
              height={80}
              className="h-20 w-20 object-contain"
              priority
            />
          </div>
          <div className="space-y-1">
            <p className="text-sm uppercase tracking-[0.4em] text-white/60">音でつながるSNS</p>
            <h1 className="whitespace-nowrap font-headline text-3xl font-semibold text-white sm:text-4xl">
               SouSou
             </h1>
          </div>
        </header>

        <Card className="border-white/5 bg-surface/80 backdrop-blur-2xl shadow-glow">
          <CardHeader className="pb-2 text-left">
            <CardTitle className="text-xl text-white">メールアドレスで認証</CardTitle>
            <CardDescription className="text-xs text-white/70">
              パスワードは英数字と指定記号のみ使用できます（8〜32文字）。
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Tabs value={activeTab} onValueChange={(value) => setActiveTab(value as 'signin' | 'signup')}>
              <TabsList className="grid w-full grid-cols-2 rounded-full bg-white/10 p-1 text-white/70">
                <TabsTrigger
                  value="signin"
                  className="rounded-full px-3 py-2 data-[state=active]:bg-white data-[state=active]:text-background"
                >
                  ログイン
                </TabsTrigger>
                <TabsTrigger
                  value="signup"
                  className="rounded-full px-3 py-2 data-[state=active]:bg-white data-[state=active]:text-background"
                >
                  新規登録
                </TabsTrigger>
              </TabsList>

              <TabsContent value="signin" className="mt-6">
                <Form {...signInForm}>
                  <form onSubmit={signInForm.handleSubmit(handleSignIn)} className="space-y-5">
                    <FormField
                      control={signInForm.control}
                      name="email"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-white/80">メールアドレス</FormLabel>
                          <div className="relative">
                            <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/40" />
                            <FormControl>
                              <Input
                                type="email"
                                className="bg-white/5 pl-10 text-sm text-white placeholder:text-white/40"
                                placeholder="email@example.com"
                                autoComplete="email"
                                {...field}
                              />
                            </FormControl>
                          </div>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={signInForm.control}
                      name="password"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-white/80">パスワード</FormLabel>
                          <div className="relative">
                            <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/40" />
                            <FormControl>
                              <Input
                                type={signInPasswordVisible ? 'text' : 'password'}
                                className="bg-white/5 pl-10 pr-10 text-sm text-white placeholder:text-white/40"
                                placeholder="パスワード"
                                autoComplete="current-password"
                                {...field}
                              />
                            </FormControl>
                            <button
                              type="button"
                              onClick={() => setSignInPasswordVisible((prev) => !prev)}
                              className="absolute inset-y-0 right-0 flex items-center pr-3 text-white/60"
                              aria-label="パスワードの表示切り替え"
                            >
                              {signInPasswordVisible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                            </button>
                          </div>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    {authError && activeTab === 'signin' && (
                      <p className="flex items-center gap-2 text-xs font-medium text-destructive">
                        <ShieldAlert className="h-4 w-4" />
                        {authError}
                      </p>
                    )}

                    <Button
                      type="submit"
                      className="w-full rounded-full bg-primary text-sm font-semibold text-primary-foreground shadow-glow hover:bg-primary/90"
                      disabled={isSubmitting || !signInForm.formState.isValid}
                    >
                      {isSubmitting ? '処理中...' : 'ログイン'}
                    </Button>
                  </form>
                </Form>
              </TabsContent>

              <TabsContent value="signup" className="mt-6">
                <Form {...signUpForm}>
                  <form onSubmit={signUpForm.handleSubmit(handleSignUp)} className="space-y-5">
                    <FormField
                      control={signUpForm.control}
                      name="email"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-white/80">メールアドレス</FormLabel>
                          <div className="relative">
                            <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/40" />
                            <FormControl>
                              <Input
                                type="email"
                                className="bg-white/5 pl-10 text-sm text-white placeholder:text-white/40"
                                placeholder="email@example.com"
                                autoComplete="email"
                                {...field}
                              />
                            </FormControl>
                          </div>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={signUpForm.control}
                      name="password"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-white/80">パスワード</FormLabel>
                          <div className="relative">
                            <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/40" />
                            <FormControl>
                              <Input
                                type={signUpPasswordVisible ? 'text' : 'password'}
                                className="bg-white/5 pl-10 pr-10 text-sm text-white placeholder:text-white/40"
                                placeholder="パスワード"
                                autoComplete="new-password"
                                {...field}
                              />
                            </FormControl>
                            <button
                              type="button"
                              onClick={() => setSignUpPasswordVisible((prev) => !prev)}
                              className="absolute inset-y-0 right-0 flex items-center pr-3 text-white/60"
                              aria-label="パスワードの表示切り替え"
                            >
                              {signUpPasswordVisible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                            </button>
                          </div>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={signUpForm.control}
                      name="passwordConfirm"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-white/80">パスワード（確認用）</FormLabel>
                          <div className="relative">
                            <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/40" />
                            <FormControl>
                              <Input
                                type={signUpConfirmVisible ? 'text' : 'password'}
                                className="bg-white/5 pl-10 pr-10 text-sm text-white placeholder:text-white/40"
                                placeholder="もう一度入力してください"
                                autoComplete="new-password"
                                {...field}
                              />
                            </FormControl>
                            <button
                              type="button"
                              onClick={() => setSignUpConfirmVisible((prev) => !prev)}
                              className="absolute inset-y-0 right-0 flex items-center pr-3 text-white/60"
                              aria-label="パスワードの表示切り替え"
                            >
                              {signUpConfirmVisible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                            </button>
                          </div>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <div className="rounded-lg border border-white/10 bg-white/5 p-4 text-xs text-white/70">
                      <p className="mb-2 font-semibold text-white/80">パスワードポリシー</p>
                      <ul className="space-y-1">
                        <li>・8〜32文字で設定してください。</li>
                        <li>・使用可能な文字：英数字 + @ * - + ! ? # $ % & ￥</li>
                        <li>・半角スペースなどのその他の記号は使用できません。</li>
                      </ul>
                    </div>

                    {authError && activeTab === 'signup' && (
                      <p className="flex items-center gap-2 text-xs font-medium text-destructive">
                        <ShieldAlert className="h-4 w-4" />
                        {authError}
                      </p>
                    )}

                    <Button
                      type="submit"
                      className="w-full rounded-full bg-secondary text-sm font-semibold text-secondary-foreground shadow-glow hover:bg-secondary/90"
                      disabled={isSubmitting || !signUpForm.formState.isValid}
                    >
                      {isSubmitting ? '処理中...' : 'アカウントを作成'}
                    </Button>
                  </form>
                </Form>
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>

        <footer className="text-center text-[11px] text-white/50">
          このサービスは Firebase 認証を利用しています。<br/>入力された情報は安全に取り扱われます。
        </footer>
      </div>
    </AppShell>
  );
}
