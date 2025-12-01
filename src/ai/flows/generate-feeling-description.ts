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

// The final output is a string
export type GenerateFeelingOutput = string;

// Intermediate schema for the prompt to ensure object-based output from the LLM
const GenerateFeelingPromptOutputSchema = z.object({
  feeling: z.string().describe('A descriptive sentence of the feeling in Japanese.'),
});

export async function generateFeelingDescription(input: GenerateFeelingInput): Promise<GenerateFeelingOutput> {
  return generateFeelingDescriptionFlow(input);
}

const prompt = ai.definePrompt({
  name: 'generateFeelingPrompt',
  inputSchema: GenerateFeelingInputSchema,
  output: { schema: GenerateFeelingPromptOutputSchema },
  prompt: `ユーザーが選択した「気分」と「音楽ジャンル」に基づいて、その時の気持ちを表す詩的で美しい短い一文を日本語で生成してください。

例:
気分: 「ハッピー」、ジャンル: 「ポップ」
出力: 「晴れた春の日に日差しを浴びながら散歩しているような、心躍る気持ち」

気分: 「悲しい」、ジャンル: 「クラシック」
出力: 「静かな雨の日に窓の外を眺めながら、過ぎ去った思い出に浸るような、切ない気持ち」

あなたの回答は、必ず "feeling" というキーを持つJSONオブジェクト形式にしてください。
例: { "feeling": "生成した一文" }
もし文章が生成できない場合は、 feeling の値を空の文字列にしてください。
例: { "feeling": "" }

気分: {{{mood}}}
ジャンル: {{{genre}}}
`,
});

const generateFeelingDescriptionFlow = ai.defineFlow(
  {
    name: 'generateFeelingDescriptionFlow',
    inputSchema: GenerateFeelingInputSchema,
    outputSchema: z.string(), // The flow's final output is a simple string
  },
  async input => {
    if (!input.mood || !input.genre) {
      return '気分とジャンルを選択してください。';
    }
    const { output } = await prompt(input);
    // Safely access the 'feeling' property and provide a fallback.
    return output?.feeling ?? '';
  }
);
