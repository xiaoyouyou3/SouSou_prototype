'use server';

/**
 * @fileOverview Generates a profile icon using a text-to-image model.
 *
 * - generateProfileIcon - A function that handles the icon generation process.
 */
import { ai } from '@/ai/genkit';
import { z } from 'zod';

const GenerateProfileIconInputSchema = z.string().describe('A text prompt to generate an icon from, such as a username.');
export type GenerateProfileIconInput = z.infer<typeof GenerateProfileIconInputSchema>;

const GenerateProfileIconOutputSchema = z.string().url().describe('The data URI of the generated image.');
export type GenerateProfileIconOutput = z.infer<typeof GenerateProfileIconOutputSchema>;

export async function generateProfileIcon(promptText: GenerateProfileIconInput): Promise<GenerateProfileIconOutput> {
  return generateProfileIconFlow(promptText);
}

const generateProfileIconFlow = ai.defineFlow(
  {
    name: 'generateProfileIconFlow',
    inputSchema: GenerateProfileIconInputSchema,
    outputSchema: GenerateProfileIconOutputSchema,
  },
  async (promptText) => {
    const { media } = await ai.generate({
      model: 'googleai/gemini-pro-vision',
      prompt: `Generate a visually appealing and abstract artistic profile icon. The design should be modern, clean, and suitable for a social profile. The icon should be based on the theme or name: "${promptText}". Do not include any text in the image. The output should be a circular image with a simple, pleasant background.`,
      config: {
        // aspectRatio is not supported by gemini-pro-vision, so it's removed.
      }
    });

    if (!media.url) {
      throw new Error('Image generation failed to return a URL.');
    }

    return media.url;
  }
);
