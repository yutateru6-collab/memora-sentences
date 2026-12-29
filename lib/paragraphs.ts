import type { TranscriptEntry } from '../types';

// Keep the original sentence indices for notes, audio, word lookups and the pacer.
// Older materials have no paragraph boundaries, so their continuous view is one block.
export const paragraphIndices = (transcript: TranscriptEntry[]): number[][] => {
  const groups: number[][] = [];
  transcript.forEach((entry, index) => {
    if (!index || (entry.paragraph ?? 1) !== (transcript[index - 1].paragraph ?? 1)) groups.push([]);
    groups[groups.length - 1].push(index);
  });
  return groups;
};
