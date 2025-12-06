'use server';

/**
 * @fileOverview Refines a user's description of their feeling into a more poetic sentence.
 *
 * - generateFeelingDescription - A function that handles the feeling refinement process.
 */

import { ai } from '@/ai/genkit';
import { z } from 'zod';

const GenerateFeelingInputSchema = z.object({
  mood: z.string().describe('The mood selected by the user (e.g., happy, sad, energetic).'),
  genre: z.string().describe('The music genre selected by the user (e.g., pop, classical, jazz).'),
  currentFeeling: z.string().describe('The user\'s current description of their feeling.'),
});
export type GenerateFeelingInput = z.infer<typeof GenerateFeelingInputSchema>;

// The final output is a string
export type GenerateFeelingOutput = string;

// Intermediate schema for the prompt to ensure object-based output from the LLM
const GenerateFeelingPromptOutputSchema = z.object({
  feeling: z.string().describe('A refined, descriptive sentence of the feeling in Japanese.'),
});

export async function generateFeelingDescription(input: GenerateFeelingInput): Promise<GenerateFeelingOutput> {
  return generateFeelingDescriptionFlow(input);
}

const prompt = ai.definePrompt({
  name: 'generateFeelingPrompt',
  inputSchema: GenerateFeelingInputSchema,
  output: { schema: GenerateFeelingPromptOutputSchema },
  prompt: `ユーザーが入力した「今の気持ち」の文章を、選択された「気分」と「音楽ジャンル」に合わせて、より音楽的で詩的な一文に書き換えてください。
ユーザーの元の意図を汲み取り、表現をより豊かにすることが目的です。

例:
元の文章: 「なんかいい感じ」
気分: 「ハッピー」、ジャンル: 「ポップ」
出力: 「晴れた春の日に日差しを浴びながら散歩しているような、心躍る気持ち」

元の文章: 「悲しいことがあった」
気分: 「悲しい」、ジャンル: 「クラシック」
出力: 「静かな雨の日に窓の外を眺めながら、過ぎ去った思い出に浸るような、切ない気持ち」

あなたの回答は、必ず "feeling" というキーを持つJSONオブジェクト形式にしてください。
例: { "feeling": "生成した一文" }
もし文章が生成できない場合は、 feeling の値を空の文字列にしてください。
例: { "feeling": "" }

元の文章: {{{currentFeeling}}}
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
    if (!input.currentFeeling) {
      return '';
    }
    const { output } = await prompt(input);
    // Safely access the 'feeling' property and provide a fallback.
    return output?.feeling ?? '';
  }
);
