'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

import { Button } from '@/components/ui/button';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { moods, genres, durations } from '@/lib/sousou-data';
import { WandSparkles, BrainCircuit, Bot } from 'lucide-react';
import { Textarea } from '../ui/textarea';
import { RadioGroup, RadioGroupItem } from '../ui/radio-group';


export type GenerateSheetMusicInput = {
  mood: string;
  genre: string;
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

type InstrumentPart = {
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
  feeling: z.string().optional(),
  generatorType: z.string({ required_error: 'AIモデルを選択してください。' }),
});

export type FormValues = z.infer<typeof FormSchema>;

interface MoodGenreFormProps {
  defaultValues?: Partial<FormValues>;
  isGenerating: boolean;
  onSubmit: (values: FormValues) => void;
}

export function MoodGenreForm({ defaultValues, isGenerating, onSubmit }: MoodGenreFormProps) {
  const form = useForm<FormValues>({
    resolver: zodResolver(FormSchema),
    defaultValues: {
      mood: '',
      genre: '',
      duration: '15-30',
      feeling: '',
      generatorType: 'standard',
      ...defaultValues,
    },
  });

  return (
    <Card className="w-full shadow-lg">
      <CardHeader>
        <CardTitle className="text-2xl font-headline">曲を作成</CardTitle>
      </CardHeader>
      <CardContent>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            <FormField
              control={form.control}
              name="generatorType"
              render={({ field }) => (
                <FormItem className="space-y-3">
                  <FormLabel>AIモデルを選択</FormLabel>
                  <FormControl>
                    <RadioGroup
                      onValueChange={field.onChange}
                      defaultValue={field.value}
                      className="grid grid-cols-1 sm:grid-cols-2 gap-4"
                    >
                      <FormItem>
                        <FormControl>
                          <RadioGroupItem value="standard" id="standard-ai" className="sr-only" />
                        </FormControl>
                        <FormLabel htmlFor="standard-ai" className="flex flex-col items-center justify-center rounded-md border-2 border-muted bg-popover p-4 hover:bg-accent hover:text-accent-foreground peer-data-[state=checked]:border-primary [&:has([data-state=checked])]:border-primary cursor-pointer">
                          <BrainCircuit className="mb-3 h-6 w-6" />
                          楽譜生成AI
                        </FormLabel>
                      </FormItem>
                       <FormItem>
                        <FormControl>
                          <RadioGroupItem value="beethoven" id="beethoven-ai" className="sr-only"/>
                        </FormControl>
                        <FormLabel htmlFor="beethoven-ai" className="flex flex-col items-center justify-center rounded-md border-2 border-muted bg-popover p-4 hover:bg-accent hover:text-accent-foreground peer-data-[state=checked]:border-primary [&:has([data-state=checked])]:border-primary cursor-pointer">
                          <Bot className="mb-3 h-6 w-6" />
                          ベートーベンAI
                        </FormLabel>
                      </FormItem>
                    </RadioGroup>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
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
            </div>
             <FormField
              control={form.control}
              name="duration"
              render={({ field }) => (
                <FormItem className="space-y-3">
                  <FormLabel>再生時間</FormLabel>
                  <FormControl>
                    <RadioGroup
                      onValueChange={field.onChange}
                      defaultValue={field.value}
                      className="grid grid-cols-1 sm:grid-cols-2 gap-4"
                    >
                      {durations.map(({ value, label, Icon }) => (
                        <FormItem key={value}>
                          <FormControl>
                            <RadioGroupItem value={value} id={value} className="sr-only" />
                          </FormControl>
                          <FormLabel htmlFor={value} className="flex items-center justify-center gap-2 rounded-md border-2 border-muted bg-popover p-4 hover:bg-accent hover:text-accent-foreground peer-data-[state=checked]:border-primary [&:has([data-state=checked])]:border-primary cursor-pointer">
                            <Icon className="h-5 w-5" />
                            {label}
                          </FormLabel>
                        </FormItem>
                      ))}
                    </RadioGroup>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="feeling"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>今の気持ち（オプション）</FormLabel>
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
            <Button type="submit" disabled={isGenerating} className="w-full">
              <WandSparkles className="mr-2 h-4 w-4" />
              {isGenerating ? '生成中...' : '作曲する'}
            </Button>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}
