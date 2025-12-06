'use server';
import { config } from 'dotenv';
config();

import '@/ai/flows/generate-sheet-music-from-mood-and-genre.ts';
import '@/ai/flows/generate-beethoven-style-music.ts';
import '@/ai/flows/generate-feeling-description.ts';
import '@/ai/flows/generate-combined-song-title.ts';
import '@/ai/flows/generate-emopia-style-music.ts';
import '@/ai/flows/generate-multi-emotion-style-music.ts';
import '@/ai/flows/generate-pmemo-style-music.ts';

// This file is used to register all AI flows for development.
