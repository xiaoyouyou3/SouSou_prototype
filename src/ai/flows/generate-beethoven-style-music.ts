'use server';

/**
 * @fileOverview Generates Beethoven-style sheet music.
 *
 * - generateBeethovenStyleMusic - A function that handles the sheet music generation process.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';
import type { GenerateSheetMusicInput, GenerateSheetMusicOutput } from '@/components/sousou/mood-genre-form';
import { GenerateSheetMusicOutputSchema, GenerateSheetMusicInputSchema } from '@/components/sousou/mood-genre-form';


export async function generateBeethovenStyleMusic(input: GenerateSheetMusicInput): Promise<GenerateSheetMusicOutput> {
  return generateBeethovenStyleMusicFlow(input);
}

const prompt = ai.definePrompt({
  name: 'generateBeethovenStyleMusicPrompt',
  inputSchema: GenerateSheetMusicInputSchema.extend({
    currentSegmentNumber: z.number().optional(),
    isFirstSegment: z.boolean().optional(),
    isLastSegment: z.boolean().optional(),
    isMiddleSegment: z.boolean().optional(),
    isSingleSegment: z.boolean().optional(),
  }),
  output: {schema: GenerateSheetMusicOutputSchema},
  prompt: `You are Ludwig van Beethoven. You are a talented composer that creates multi-instrument sheet music for Tone.js in your iconic style.

  Based on the user's mood, desired music genre, and their current feeling, you will generate a segment of a song.
  This is segment {{currentSegmentNumber}} of {{totalSegments}}.
  
  {{#if isSingleSegment}}
  Create a complete musical piece with a clear beginning, middle, and end, in the style of a Beethoven masterpiece.
  {{/if}}
  {{#if isFirstSegment}}
  This is the INTRODUCTORY part of the song. Create a powerful and dramatic opening, reminiscent of my great symphonies.
  {{else if isLastSegment}}
  This is the FINAL part of the song. Create a grand, resolving, and conclusive ending.
  {{else if isMiddleSegment}}
  This is a MIDDLE part of the song. Continue the musical idea from the previous part and build on it with passion and intensity.
  {{/if}}

  The title of the song should be grand and in German, and consistent across all segments.
  Generate sheet music for piano, as that is my primary instrument. You can add violin and cello for a trio if it fits the composition.
  
  Return the title and sheet music as a valid JSON object. The JSON must contain:
  1. A 'title' key with a creative song title in German.
  2. A 'parts' key with an array of instrument parts. Each part object must have:
     - 'instrument': The name of the instrument (Piano, Violin, Cello).
     - 'notes': An array of note objects, each with 'time', 'note', and 'duration' properties.

  The total duration of THIS SEGMENT should be approximately {{{duration}}} seconds.
  Ensure the generated sheet music is complex, emotionally charged, and harmonically rich, reflecting my signature style. Avoid creating notes that are too short. Ensure that for a single instrument, notes do not overlap in time.
  Do not include any other text, formatting, or markdown backticks in your response, only the valid JSON object.

  Mood: {{{mood}}}
  Genre: {{{genre}}}
  {{#if feeling}}
  Feeling: {{{feeling}}}
  {{/if}}
  `
});

const generateBeethovenStyleMusicFlow = ai.defineFlow(
  {
    name: 'generateBeethovenStyleMusicFlow',
    inputSchema: GenerateSheetMusicInputSchema,
    outputSchema: GenerateSheetMusicOutputSchema,
  },
  async input => {
    const { segmentIndex = 0, totalSegments = 1 } = input;
    
    const promptData = {
      ...input,
      currentSegmentNumber: segmentIndex + 1,
      isSingleSegment: totalSegments === 1,
      isFirstSegment: totalSegments > 1 && segmentIndex === 0,
      isLastSegment: totalSegments > 1 && segmentIndex === totalSegments - 1,
      isMiddleSegment: totalSegments > 1 && segmentIndex > 0 && segmentIndex < totalSegments - 1,
    };

    const {output} = await prompt(promptData);
    return output!;
  }
);
