'use server';

/**
 * @fileOverview AI に感情・現在の気持ちから最適なジャンルを選択させるヘルパー。
 */

import { ai } from '@/ai/genkit';
import { z } from 'genkit';

const ChooseGenreInputSchema = z.object({
  mood: z.string().describe('ユーザーが選択した感情'),
  feeling: z.string().describe('ユーザーが入力した現在の気持ち'),
});

const ChooseGenreOutputSchema = z.object({
  genre: z.enum(['classical', 'jazz', 'pops']).describe('感情と気持ちに基づく最適なジャンル'),
});

/**
 * 感情と現在の気持ちから最適なジャンルを 3 択で返す。
 * フロントエンドでジャンルが「おまかせ」の場合に利用。
 */
export async function chooseGenreFromFeeling(input: z.infer<typeof ChooseGenreInputSchema>) {
  const { output } = await ai.generate({
    model: 'google/gemini-1.5-flash',
    input,
    output: { schema: ChooseGenreOutputSchema },
    prompt: `
あなたは音楽キュレーターです。以下の情報から「クラシック」「ジャズ」「ポップス」の中で最適なジャンルを1つ選び、JSONで返してください。
- mood: ユーザーが選んだ感情
- feeling: ユーザーが入力した今の気持ち

必ず { "genre": "<classical|jazz|pops>" } 形式のみを返してください。余計なテキストは出力しないでください。
`,
  });

  if (!output) {
    throw new Error('ジャンルの自動選択に失敗しました');
  }

  return output;
}

