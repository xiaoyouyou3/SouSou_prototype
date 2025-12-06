'use server';

/**
 * @fileOverview Generates highly expressive sheet music based on a combination of EMOPIA, PMEMO, and LakhMIDI datasets.
 *
 * - generateMultiEmotionStyleMusic - A function that handles the sheet music generation process.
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


export async function generateMultiEmotionStyleMusic(input: GenerateSheetMusicInput): Promise<GenerateSheetMusicOutput> {
  return generateMultiEmotionStyleMusicFlow(input);
}

const prompt = ai.definePrompt({
  name: 'generateMultiEmotionStyleMusicPrompt',
  inputSchema: GenerateSheetMusicInputSchema.extend({
    currentSegmentNumber: z.number().optional(),
    isFirstSegment: z.boolean().optional(),
    isLastSegment: z.boolean().optional(),
    isMiddleSegment: z.boolean().optional(),
    isSingleSegment: z.boolean().optional(),
  }),
  output: {schema: GenerateSheetMusicOutputSchema},
  prompt: `You are an exceptionally skilled AI composer. You have been pre-trained on the vast LakhMIDI dataset to understand musical structure, then fine-tuned on both the EMOPIA and PMEMO datasets. This gives you an unparalleled ability to generate music that is not only structurally sound but also deeply and complexly emotional.

  - LakhMIDI gave you the grammar of music.
  - EMOPIA taught you to link music to core emotions.
  - PMEMO taught you to express a wide spectrum of nuanced emotions through piano performance.

  Your task is to generate a segment of a song that powerfully conveys the user's chosen mood, genre, and specific feelings.
  The desired tempo is {{{tempo}}}.
  This is segment {{currentSegmentNumber}} of {{totalSegments}}.

  Focus on creating a highly expressive and nuanced piece. The piano should be the central instrument, acting as the primary emotional voice, reflecting the training on EMOPIA and PMEMO.
  
  {{#if isSingleSegment}}
  Create a complete musical piece with a clear and sophisticated emotional arc: a beginning that sets a nuanced tone, a middle that develops and perhaps contrasts emotions, and a satisfying resolution.
  {{else if isFirstSegment}}
  This is the INTRODUCTORY part. Establish the core emotion immediately, but with a hint of the complexity to come. Create a compelling hook that draws the listener into the emotional world of the piece.
  {{else if isLastSegment}}
  This is the FINAL part. Bring the emotional journey to a deeply satisfying conclusion. It should feel like a natural and earned resolution of all previous emotional themes.
  {{else if isMiddleSegment}}
  This is a MIDDLE part. Develop the initial emotional theme, adding layers of complexity, nuance, and dynamic contrast. Ensure a smooth yet engaging transition from the previous segment.
  {{/if}}

  The title of the song should be evocative, in Japanese, and consistent across all segments.
  The number of instruments must be strictly {{{instrumentCount}}}. If using multiple instruments, ensure the Piano remains the lead voice, carrying the main emotional weight.

  Return the title and sheet music as a valid JSON object. The JSON must contain:
  1. A 'title' key with a creative song title in Japanese.
  2. A 'parts' key with an array of instrument parts. The length of this array must be exactly {{{instrumentCount}}}. Each part object must have:
     - 'instrument': The name of the instrument.
     - 'notes': An array of note objects, each with 'time', 'note', and 'duration' properties.

  The total duration of THIS SEGMENT should be approximately {{{duration}}} seconds.
  Ensure the music is rich in feeling, implicitly using dynamics and articulation through note placement, velocity (implied), and duration to express the specified mood. The result should be more than just notes; it should be a performance.
  Most importantly, ensure there are no long periods of silence, especially for more than 1 second. The music should be continuous within this segment.
  Do not include any other text, formatting, or markdown backticks in your response, only the valid JSON object.

  Mood: {{{mood}}}
  Genre: {{{genre}}}
  {{#if feeling}}
  Feeling: {{{feeling}}}
  {{/if}}
  `
});

const generateMultiEmotionStyleMusicFlow = ai.defineFlow(
  {
    name: 'generateMultiEmotionStyleMusicFlow',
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
