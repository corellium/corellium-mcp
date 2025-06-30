import { Corellium } from 'corellium-typescript';
import { CORELLIUM_API_KEY, CORELLIUM_API_HOST, maskKey } from './config';

console.error(`Starting server with API key ${maskKey(CORELLIUM_API_KEY)} on host ${CORELLIUM_API_HOST}`);

export const corellium = new Corellium(CORELLIUM_API_KEY, {
  endpoint: CORELLIUM_API_HOST,
}); 