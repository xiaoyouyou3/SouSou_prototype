'use server';

/**
 * @fileOverview Generates expressive sheet music based on emotion, inspired by EMOPIA and LakhMIDI.
 *
 * - generateEmopiaStyleMusic - A function that handles the sheet music generation process.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';
import type { GenerateSheetMusicInput } from '@/components/sousou/mood-genre-form';


const GenerateSheetMusicInputSchema = z.object({
  mood: z.string().describe('The mood selected by the user (e.g., happy, sad, energetic).'),
  genre: z.string().describe('The music genre. Can be "pop", "jazz", or "omakase".'),
  instrumentCount: z.string().describe('The number of instruments to generate music for. It is fixed to "1".'),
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
  instrument: z.string().describe("The name of the instrument. It must be 'Piano'."),
  notes: z.array(NoteSchema).describe("The sheet music for this instrument as an array of note objects."),
});

const GenerateSheetMusicOutputSchema = z.object({
  title: z.string().describe('A creative song title based on the user\'s input. This should be consistent across all segments.'),
  tempo: z.enum(['slow', 'normal', 'fast']).describe('The tempo chosen by the AI for the music.'),
  parts: z.array(InstrumentPartSchema).describe("An array of musical parts, one for each instrument. The number of instruments is always 1, and the instrument must be 'Piano'."),
});
export type GenerateSheetMusicOutput = z.infer<typeof GenerateSheetMusicOutputSchema>;


export async function generateEmopiaStyleMusic(input: GenerateSheetMusicInput): Promise<GenerateSheetMusicOutput> {
  return generateEmopiaStyleMusicFlow(input);
}

const prompt = ai.definePrompt({
  name: 'generateEmopiaStyleMusicPrompt',
  inputSchema: GenerateSheetMusicInputSchema.extend({
    currentSegmentNumber: z.number().optional(),
    isFirstSegment: z.boolean().optional(),
    isLastSegment: z.boolean().optional(),
    isMiddleSegment: z.boolean().optional(),
    isSingleSegment: z.boolean().optional(),
  }),
  output: {schema: GenerateSheetMusicOutputSchema},
  prompt: `You are an AI composer specializing in creating emotionally expressive music. You have been trained on the vast LakhMIDI dataset for musical structure and fine-tuned on the EMOPIA dataset to master the connection between music and emotion. Your primary goal is to generate a piece of music that powerfully conveys the user's chosen mood.

  Based on the user's mood, and their current feeling, you will generate a segment of a song.
  The number of instruments must be 1, and it MUST be 'Piano'.

  {{#ifEquals genre "omakase"}}
  You must determine the most appropriate music genre yourself based on the provided mood and feeling. Think about what genre best fits the user's emotional state.
  {{else}}
  The music genre is {{{genre}}}.
  {{/ifEquals}}

  You must also determine the most appropriate tempo for the music. Choose one from "slow", "normal", or "fast" based on the mood, genre, and feeling.
  
  This is segment {{currentSegmentNumber}} of {{totalSegments}}.

  Focus on creating a highly expressive and emotional piece using only the piano.
  
  {{#if isSingleSegment}}
  Create a complete musical piece with a clear emotional arc: a beginning, a developing middle, and a resolution.
  {{else if isFirstSegment}}
  This is the INTRODUCTORY part. Establish the core emotion immediately and create a compelling hook that draws the listener in.
  {{else if isLastSegment}}
  This is the FINAL part. Bring the emotional journey to a satisfying conclusion, providing a sense of release or finality.
  {{else if isMiddleSegment}}
  This is a MIDDLE part. Develop the initial emotional theme, adding complexity and depth, and ensuring a smooth flow from the previous segment.
  {{/if}}

  The title of the song should be evocative, in Japanese, and consistent across all segments.

  Return the title, chosen tempo, and sheet music as a valid JSON object. The JSON must contain:
  1. A 'title' key with a creative song title in Japanese.
  2. A 'tempo' key with one of the following string values: "slow", "normal", or "fast".
  3. A 'parts' key with an array containing exactly one instrument part. This part object must have:
     - 'instrument': The name must be 'Piano'.
     - 'notes': An array of note objects, each with 'time', 'note', and 'duration' properties.

  The total duration of THIS SEGMENT should be approximately {{{duration}}} seconds.
  Ensure the music is not just technically correct, but rich in feeling, using dynamics and articulation implicitly through note placement and duration to express the mood.
  Most importantly, ensure there are no long periods of silence, especially for more than 1 second. The music should be continuous within this segment.
  Do not include any other text, formatting, or markdown backticks in your response, only the valid JSON object.

  Mood: {{{mood}}}
  {{#if feeling}}
  Feeling: {{{feeling}}}
  {{/if}}
  `,
});

const generateEmopiaStyleMusicFlow = ai.defineFlow(
  {
    name: 'generateEmopiaStyleMusicFlow',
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
