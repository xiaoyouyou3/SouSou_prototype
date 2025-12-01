'use server';

/**
 * @fileOverview Generates a descriptive sentence for a feeling based on mood and genre.
 *
 * - generateFeelingDescription - A function that handles the feeling generation process.
 */

import { ai } from '@/ai/genkit';
import { z } from 'zod';

const GenerateFeelingInputSchema = z.object({
  mood: z.string().describe('The mood selected by the user (e.g., happy, sad, energetic).'),
  genre: z.string().describe('The music genre selected by the user (e.g., pop, classical, jazz).'),
});
export type GenerateFeelingInput = z.infer<typeof GenerateFeelingInputSchema>;

const GenerateFeelingOutputSchema = z.string().describe('A descriptive sentence of the feeling in Japanese.');
export type GenerateFeelingOutput = z.infer<typeof GenerateFeelingOutputSchema>;

export async function generateFeelingDescription(input: GenerateFeelingInput): Promise<GenerateFeelingOutput> {
  return generateFeelingDescriptionFlow(input);
}

const prompt = ai.definePrompt({
  name: 'generateFeelingPrompt',
  inputSchema: GenerateFeelingInputSchema,
  output: { schema: GenerateFeelingOutputSchema },
  prompt: `ユーザーが選択した「気分」と「音楽ジャンル」に基づいて、その時の気持ちを表す詩的で美しい短い一文を日本語で生成してください。

例:
気分: 「ハッピー」、ジャンル: 「ポップ」
出力: 「晴れた春の日に日差しを浴びながら散歩しているような、心躍る気持ち」

気分: 「悲しい」、ジャンル: 「クラシック」
出力: 「静かな雨の日に窓の外を眺めながら、過ぎ去った思い出に浸るような、切ない気持ち」

あなたの回答は、生成した一文のみを含めてください。余計な説明や前置きは不要です。もし文章が生成できない場合は、空の文字列を返してください。

気分: {{{mood}}}
ジャンル: {{{genre}}}
`,
});

const generateFeelingDescriptionFlow = ai.defineFlow(
  {
    name: 'generateFeelingDescriptionFlow',
    inputSchema: GenerateFeelingInputSchema,
    outputSchema: GenerateFeelingOutputSchema,
  },
  async input => {
    if (!input.mood || !input.genre) {
      return '気分とジャンルを選択してください。';
    }
    const { output } = await prompt(input);
    return output ?? '';
  }
);
