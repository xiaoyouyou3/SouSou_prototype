'use server';

/**
 * @fileOverview Generates a creative song title by combining two existing songs.
 *
 * - generateCombinedSongTitle - A function that handles the title generation process.
 */

import { ai } from '@/ai/genkit';
import { z } from 'zod';

const GenerateCombinedTitleInputSchema = z.object({
  song1: z.object({
    title: z.string().describe('Title of the first song.'),
    mood: z.string().describe('Mood of the first song.'),
    genre: z.string().describe('Genre of the first song.'),
  }),
  song2: z.object({
    title: z.string().describe('Title of the second song.'),
    mood: z.string().describe('Mood of the second song.'),
    genre: z.string().describe('Genre of the second song.'),
  }),
});

export type GenerateCombinedTitleInput = z.infer<typeof GenerateCombinedTitleInputSchema>;

const GenerateCombinedTitleOutputSchema = z.object({
  newTitle: z.string().describe('A new, creative, and fitting title in Japanese that represents the combination of the two songs.'),
});

export type GenerateCombinedTitleOutput = z.infer<typeof GenerateCombinedTitleOutputSchema>;

export async function generateCombinedSongTitle(input: GenerateCombinedTitleInput): Promise<GenerateCombinedTitleOutput> {
  return generateCombinedSongTitleFlow(input);
}

const prompt = ai.definePrompt({
  name: 'generateCombinedSongTitlePrompt',
  inputSchema: GenerateCombinedTitleInputSchema,
  output: { schema: GenerateCombinedTitleOutputSchema },
  prompt: `You are a creative producer who is great at naming songs.
  You will be given information about two different songs that are being combined into one.
  Your task is to generate a new, single, creative, and fitting title in Japanese that represents the fusion of these two songs.

  Consider the titles, moods, and genres of both songs to come up with a title that captures the essence of the combined piece.

  Song 1:
  - Title: {{{song1.title}}}
  - Mood: {{{song1.mood}}}
  - Genre: {{{song1.genre}}}

  Song 2:
  - Title: {{{song2.title}}}
  - Mood: {{{song2.mood}}}
  - Genre: {{{song2.genre}}}

  Generate a new title for the combined song. The title must be in Japanese.
  Return the result as a valid JSON object with a single key "newTitle". Do not include any other text or markdown.`,
});

const generateCombinedSongTitleFlow = ai.defineFlow(
  {
    name: 'generateCombinedSongTitleFlow',
    inputSchema: GenerateCombinedTitleInputSchema,
    outputSchema: GenerateCombinedTitleOutputSchema,
  },
  async input => {
    const { output } = await prompt(input);
    if (!output) {
      throw new Error('AI did not return a title.');
    }
    return output;
  }
);
