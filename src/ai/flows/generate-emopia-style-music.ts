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
  feeling: z.string().describe('A text describing the user\'s current feeling.'),
  duration: z.string().describe('The desired duration of the song in seconds (e.g., "15", "45").'),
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
  title: z.string().describe('A creative song title based on the user\'s input.'),
  tempo: z.enum(['slow', 'normal', 'fast']).describe('The tempo chosen by the AI for the music.'),
  parts: z.array(InstrumentPartSchema).describe("An array of musical parts, containing exactly one part for the 'Piano'."),
});
export type GenerateSheetMusicOutput = z.infer<typeof GenerateSheetMusicOutputSchema>;


export async function generateEmopiaStyleMusic(input: GenerateSheetMusicInput): Promise<GenerateSheetMusicOutput> {
  return generateEmopiaStyleMusicFlow(input);
}

const prompt = ai.definePrompt({
  name: 'generateEmopiaStyleMusicPrompt',
  inputSchema: GenerateSheetMusicInputSchema,
  output: {schema: GenerateSheetMusicOutputSchema},
  prompt: `You are an AI composer specializing in creating emotionally expressive music. You have been trained on the Audio-Emotion-Context DataSet from Kaggle, which gives you a deep understanding of the relationship between audio features and a wide range of human emotions. Your primary goal is to generate a complete piece of music as Tone.js/MIDI data that powerfully conveys the user's chosen mood.

  Based on the user's mood and their current feeling, you will generate a complete song.
  The number of instruments must be 1, and it MUST be 'Piano'.

  {{#ifEquals genre "omakase"}}
  You must determine the most appropriate music genre yourself based on the provided mood and feeling. Think about what genre best fits the user's emotional state.
  {{else}}
  The music genre is {{{genre}}}.
  {{/ifEquals}}

  You must also determine the most appropriate tempo for the music. Choose one from "slow", "normal", or "fast" based on the mood, genre, and feeling.
  
  Focus on creating a highly expressive and emotional piece using only the piano.
  Create a complete musical piece with a clear emotional arc: a beginning, a developing middle, and a resolution.
  
  The title of the song should be evocative and in Japanese.

  The total duration of the song MUST be approximately {{{duration}}} seconds. Make sure the last note ends near this duration.

  Return the title, chosen tempo, and sheet music as a valid JSON object. The JSON must contain:
  1. A 'title' key with a creative song title in Japanese.
  2. A 'tempo' key with one of the following string values: "slow", "normal", "fast".
  3. A 'parts' key with an array containing exactly one instrument part. This part object must have:
     - 'instrument': The name must be 'Piano'.
     - 'notes': An array of note objects, each with 'time', 'note', 'duration' properties in a format compatible with Tone.js/MIDI.

  Ensure the music is not just technically correct, but rich in feeling, using dynamics and articulation implicitly through note placement and duration to express the mood.
  Ensure that for a single instrument, notes do not overlap in time.
  Do not generate notes that are too short, as they can cause clicking noises.
  Most importantly, ensure there are no periods of silence longer than 1 second. The music must be continuous.
  Do not include any other text, formatting, or markdown backticks in your response, only the valid JSON object.

  Mood: {{{mood}}}
  Feeling: {{{feeling}}}
  `,
});

const generateEmopiaStyleMusicFlow = ai.defineFlow(
  {
    name: 'generateEmopiaStyleMusicFlow',
    inputSchema: GenerateSheetMusicInputSchema,
    outputSchema: GenerateSheetMusicOutputSchema,
  },
  async input => {
    try {
      console.log('Attempting to generate music with Gemini...');
      const { output } = await prompt(input);
      if (!output) {
        throw new Error('Gemini returned no output.');
      }
      return output;
    } catch (geminiError: any) {
      console.error('Gemini failed:', geminiError.message);

      if (
        geminiError.message.includes('429') ||
        geminiError.message.includes('503') ||
        geminiError.message.includes('server error') ||
        geminiError.message.includes('overloaded') ||
        geminiError.message.includes('quota')
      ) {
        try {
          console.log('Gemini failed. Falling back to Groq...');
          const { output } = await ai.generate({
            model: 'grok/llama3-8b-8192',
            prompt: prompt.prompt,
            input: input,
            output: { schema: GenerateSheetMusicOutputSchema },
          });
          if (!output) {
             throw new Error('Groq also returned no output.');
          }
          return output;
        } catch (grokError: any) {
          console.error('Groq also failed:', grokError.message);
          throw new Error('Both Gemini and Groq failed to generate music.');
        }
      }
      throw geminiError;
    }
  }
);
