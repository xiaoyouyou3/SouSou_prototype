'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { useState, useTransition } from 'react';

import { Button } from '@/components/ui/button';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { moods, genres, durations, generatorTypes, tempos, instrumentCounts } from '@/lib/sousou-data';
import { WandSparkles } from 'lucide-react';
import { Textarea } from '../ui/textarea';
import { generateFeelingDescription } from '@/ai/flows/generate-feeling-description';
import { useToast } from '@/hooks/use-toast';

export type GenerateSheetMusicInput = {
  mood: string;
  genre: string;
  tempo: string;
  instrumentCount: string;
  feeling?: string;
  duration?: string;
  segmentIndex?: number;
  totalSegments?: number;
  generatorType?: string;
};

type Note = {
  time: string;
  note: string;
  duration: string;
};

export type InstrumentPart = {
  instrument: string;
  notes: Note[];
};

export type GenerateSheetMusicOutput = {
  title: string;
  parts: InstrumentPart[];
};


const FormSchema = z.object({
  mood: z.string({ required_error: '気分を選択してください。' }),
  genre: z.string({ required_error: 'ジャンルを選択してください。' }),
  duration: z.string({ required_error: '再生時間を選択してください。'}),
  tempo: z.string({ required_error: 'テンポを選択してください。'}),
  instrumentCount: z.string({ required_error: '楽器の数を選択してください。'}).default('1'),
  feeling: z.string().optional(),
  generatorType: z.string().default('emopia-lakh'),
});

export type FormValues = z.infer<typeof FormSchema>;

interface MoodGenreFormProps {
  defaultValues?: Partial<FormValues>;
  isGenerating: boolean;
  onSubmit: (values: FormValues) => void;
}

export function MoodGenreForm({ defaultValues, isGenerating, onSubmit }: MoodGenreFormProps) {
  const [isGeneratingFeeling, startFeelingGeneration] = useTransition();
  const { toast } = useToast();

  const form = useForm<FormValues>({
    resolver: zodResolver(FormSchema),
    defaultValues: {
      mood: 'happy',
      genre: 'pop',
      duration: '15-30',
      tempo: 'normal',
      instrumentCount: '1',
      feeling: '',
      generatorType: 'emopia-lakh',
      ...defaultValues,
    },
  });

  const watchedMood = form.watch('mood');
  const watchedGenre = form.watch('genre');

  const handleGenerateFeeling = () => {
    const { mood, genre } = form.getValues();
    if (!mood || !genre) {
      toast({
        variant: 'destructive',
        title: 'エラー',
        description: '「気分」と「ジャンル」を選択してください。',
      });
      return;
    }

    startFeelingGeneration(() => {
      generateFeelingDescription({ mood, genre })
        .then(feelingText => {
          form.setValue('feeling', feelingText);
        })
        .catch(e => {
          console.error(e);
          toast({
            variant: 'destructive',
            title: 'エラー',
            description: '気持ちの生成に失敗しました。',
          });
        });
    });
  };


  return (
    <Card className="w-full shadow-lg">
      <CardHeader>
        <CardTitle className="text-2xl font-headline">曲を作成</CardTitle>
      </CardHeader>
      <CardContent>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 md:grid-cols-3">
              <FormField
                control={form.control}
                name="mood"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>気分</FormLabel>
                    <Select onValueChange={field.onChange} defaultValue={field.value} value={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="どんな気分ですか？" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {moods.map(({ value, label, Icon }) => (
                          <SelectItem key={value} value={value}>
                            <div className="flex items-center gap-2">
                              <Icon className="h-4 w-4 text-muted-foreground" />
                              <span>{label}</span>
                            </div>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="genre"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>ジャンル</FormLabel>
                    <Select onValueChange={field.onChange} defaultValue={field.value} value={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="音楽のスタイルを選択" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {genres.map(({ value, label, Icon }) => (
                           <SelectItem key={value} value={value}>
                            <div className="flex items-center gap-2">
                              <Icon className="h-4 w-4 text-muted-foreground" />
                              <span>{label}</span>
                            </div>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
               <FormField
                control={form.control}
                name="tempo"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>テンポ</FormLabel>
                    <Select onValueChange={field.onChange} defaultValue={field.value} value={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="曲の速さを選択" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {tempos.map(({ value, label, Icon }) => (
                          <SelectItem key={value} value={value}>
                            <div className="flex items-center gap-2">
                              <Icon className="h-4 w-4 text-muted-foreground" />
                              <span>{label}</span>
                            </div>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              {/*
               <FormField
                control={form.control}
                name="instrumentCount"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>楽器の数</FormLabel>
                    <Select onValueChange={field.onChange} defaultValue={field.value} value={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="楽器の数を選択" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {instrumentCounts.map(({ value, label, Icon }) => (
                          <SelectItem key={value} value={value}>
                            <div className="flex items-center gap-2">
                              <Icon className="h-4 w-4 text-muted-foreground" />
                              <span>{label}</span>
                            </div>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              */}
            </div>
            <div className="grid grid-cols-1 gap-6">
              {/*
               <FormField
                control={form.control}
                name="generatorType"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>AIモデル</FormLabel>
                    <Select onValueChange={field.onChange} defaultValue={field.value} value={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="AIモデルを選択" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {generatorTypes.map(({ value, label, Icon }) => (
                          <SelectItem key={value} value={value}>
                            <div className="flex items-center gap-2">
                              <Icon className="h-4 w-4 text-muted-foreground" />
                              <span>{label}</span>
                            </div>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              */}
               <FormField
                control={form.control}
                name="duration"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>再生時間</FormLabel>
                    <Select onValueChange={field.onChange} defaultValue={field.value} value={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="再生時間を選択" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {durations.map(({ value, label, Icon }) => (
                          <SelectItem key={value} value={value}>
                            <div className="flex items-center gap-2">
                              <Icon className="h-4 w-4 text-muted-foreground" />
                              <span>{label}</span>
                            </div>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <FormField
              control={form.control}
              name="feeling"
              render={({ field }) => (
                <FormItem>
                  <div className="flex items-center justify-between">
                    <FormLabel>今の気持ち（オプション）</FormLabel>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={handleGenerateFeeling}
                      disabled={isGeneratingFeeling || !watchedMood || !watchedGenre}
                      className="gap-2"
                    >
                      <WandSparkles className="h-4 w-4" />
                      {isGeneratingFeeling ? '生成中...' : 'AIにおまかせ'}
                    </Button>
                  </div>
                  <FormControl>
                    <Textarea
                      placeholder="例：雨上がりの虹を見つけた時のような、晴れやかな気持ち"
                      className="resize-none"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <Button type="submit" disabled={isGenerating || isGeneratingFeeling} className="w-full">
              <WandSparkles className="mr-2 h-4 w-4" />
              {isGenerating ? '作曲中...' : '作曲する'}
            </Button>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}
