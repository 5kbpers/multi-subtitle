import type { PlatformAdapter } from './adapter';
import { netflixAdapter } from './netflix';
import {
  disneyAdapter,
  maxAdapter,
  appletvAdapter,
  paramountAdapter,
  peacockAdapter,
} from './hls-platform';
import { primeAdapter } from './prime';
import { youtubeAdapter } from './youtube';
import { crunchyrollAdapter } from './crunchyroll';
import { vikiAdapter } from './viki';
import { huluAdapter } from './hulu';

export const ADAPTERS: PlatformAdapter[] = [
  netflixAdapter,
  disneyAdapter,
  maxAdapter,
  appletvAdapter,
  primeAdapter,
  youtubeAdapter,
  crunchyrollAdapter,
  vikiAdapter,
  huluAdapter,
  paramountAdapter,
  peacockAdapter,
];

export function adapterForHost(host: string): PlatformAdapter | undefined {
  return ADAPTERS.find((a) => a.matches(host));
}
