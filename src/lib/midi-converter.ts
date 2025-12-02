import { Midi } from '@tonejs/midi';

type NoteEvent = {
  time: string | number;
  note: string;
  duration: string;
};

type InstrumentPart = {
  instrument: string;
  notes: NoteEvent[];
};

// Map our instrument names to General MIDI program numbers.
const instrumentProgramMap: { [key: string]: number } = {
    'piano': 0,
    'electric piano': 4,
    'synth': 81, // Synth Lead
    'guitar': 27, // Electric Guitar (clean)
    'bass': 33, // Electric Bass (finger)
    'drums': 0, // Drums are on channel 9 (10 in MIDI spec)
    'pad': 89, // Pad 2 (warm)
    // Add other instruments as needed
};

const getProgramNumber = (instrumentName: string): number => {
    return instrumentProgramMap[instrumentName.toLowerCase()] || 0; // Default to Piano
};

export function convertPartsToMidi(parts: InstrumentPart[]): Uint8Array {
  const midi = new Midi();
  midi.header.setTempo(120); // You can make this dynamic if needed

  parts.forEach((part, index) => {
    const isDrums = part.instrument.toLowerCase() === 'drums';
    // In General MIDI, channel 9 (0-indexed) is reserved for percussion.
    const channel = isDrums ? 9 : index % 16;
    
    const track = midi.addTrack();
    track.name = part.instrument;
    track.channel = channel;
    track.instrument.number = getProgramNumber(part.instrument);

    part.notes.forEach(note => {
      try {
        const notesToPlay = note.note.split(' ');
        notesToPlay.forEach(n => {
            track.addNote({
                name: n,
                time: typeof note.time === 'number' ? note.time : note.time,
                duration: note.duration,
                velocity: 0.8 // A reasonable default velocity
            });
        });
      } catch (e) {
          console.warn(`Skipping invalid note: ${JSON.stringify(note)}`, e);
      }
    });
  });

  return midi.toArray();
}
