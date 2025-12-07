import {genkit} from 'genkit';
import {googleAI} from '@genkit-ai/google-genai';
import {groq} from 'genkitx-groq';
import { llama3 } from 'genkitx-groq/models';

export const ai = genkit({
  plugins: [
    googleAI(),
    groq({
      apiKey: process.env.GROQ_API_KEY,
    }),
  ],
  models: [
    llama3,
  ],
  model: 'googleai/gemini-2.5-flash',
});
