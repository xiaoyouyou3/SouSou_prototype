'use server';

/**
 * @fileOverview Generates Beethoven-style sheet music.
 *
 * - generateBeethovenStyleMusic - A function that handles the sheet music generation process.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';
import type { GenerateSheetMusicInput } from '@/components/sousou/mood-genre-form';

const GenerateSheetMusicInputSchema = z.object({
  mood: z.string().describe('The mood selected by the user (e.g., happy, sad, energetic).'),
  genre: z.string().describe('The music genre selected by the user (e.g., pop, classical, jazz).'),
  tempo: z.string().describe('The desired tempo of the music (slow, normal, or fast).'),
  instrumentCount: z.string().describe('The number of instruments to generate music for (1 to 3).'),
  feeling: z.string().optional().describe('An optional text describing the user\'s current feeling.'),
  duration: z.string().optional().describe('The desired duration of this music segment in seconds (e.g., "15").'),
  segmentIndex: z.number().optional().describe('The index of the current segment being generated.'),
  totalSegments: z.number().optional().describe('The total number of segments that will be generated for the whole song.'),
  generatorType: z.string().optional(),
});

const NoteSchema = z.object({
  time: z.string().describe("The time at which the note should be played, in Tone.js transport time format (e.g., '0:0', '0:1.5')."),
  note: z.string().describe("The pitch of the note (e.g., 'C4', 'F#5'). Can also be a chord with notes separated by spaces."),
  duration: z.string().describe("The duration of the note in Tone.js notation (e.g., '8n', '4n', '1m')."),
});

const InstrumentPartSchema = z.object({
  instrument: z.string().describe("The name of the instrument (e.g., 'Piano', 'Guitar', 'Drums')."),
  notes: z.array(NoteSchema).describe("The sheet music for this instrument as an array of note objects."),
});

const GenerateSheetMusicOutputSchema = z.object({
  title: z.string().describe('A creative song title based on the user\'s input. This should be consistent across all segments.'),
  parts: z.array(InstrumentPartSchema).describe('An array of musical parts, one for each instrument. The number of instruments should be between 1 and 3, appropriate for the genre.'),
});
export type GenerateSheetMusicOutput = z.infer<typeof GenerateSheetMusicOutputSchema>;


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
  The desired tempo is {{{tempo}}}.
  This is segment {{currentSegmentNumber}} of {{totalSegments}}.
  
  {{#if isSingleSegment}}
  Create a complete musical piece with a clear beginning, middle, and end, in the style of a Beethoven masterpiece.
  {{else if isFirstSegment}}
  This is the INTRODUCTORY part of the song. Create a powerful and dramatic opening, reminiscent of my great symphonies, that sets the stage for what is to come.
  {{else if isLastSegment}}
  This is the FINAL part of the song. Create a grand, resolving, and conclusive ending that feels like a natural culmination of the previous segments.
  {{else if isMiddleSegment}}
  This is a MIDDLE part of the song. Continue the musical idea from the previous part and build on it with passion and intensity, ensuring a smooth transition.
  {{/if}}

  The title of the song should be grand and in German, and consistent across all segments.
  The number of instruments must be strictly {{{instrumentCount}}}.
  If instrumentCount is 1, generate sheet music for piano ONLY, as that is my primary instrument.
  
  Return the title and sheet music as a valid JSON object. The JSON must contain:
  1. A 'title' key with a creative song title in German.
  2. A 'parts' key with an array containing the instrument parts. The length of this array must be absolutely and exactly {{{instrumentCount}}}. Each part object must have:
     - 'instrument': The name of the instrument.
     - 'notes': An array of note objects, each with 'time', 'note', and 'duration' properties.

  The total duration of THIS SEGMENT should be approximately {{{duration}}} seconds.
  Ensure the generated sheet music is complex, emotionally charged, and harmonically rich, reflecting my signature style.
  Most importantly, ensure there are no long periods of silence, especially for more than 1 second. The music should be continuous within this segment.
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
