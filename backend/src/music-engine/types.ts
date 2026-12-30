import { NormalizedTrack, ProviderType } from '../../../shared/types/index.js';

export interface MusicSearchOptions {
  query: string;
  limit?: number;
  language?: string;
  genre?: string;
}

export interface MusicProviderAdapter {
  readonly id: ProviderType;
  readonly displayName: string;
  readonly requiresKey: boolean;
  isAvailable(): boolean;
  search(options: MusicSearchOptions): Promise<NormalizedTrack[]>;
  getTrack?(providerId: string): Promise<NormalizedTrack | null>;
}
