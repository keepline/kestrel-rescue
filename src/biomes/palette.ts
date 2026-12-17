import { hex } from '../core/color'

export const palettes = {
  grass: ['#426849', '#294731', '#0b1a11', '#1f323b', '#3a4350', '#ff665d', '#e34f79'],
  desert: ['#cdb28c', '#9b846a', '#8f7657', '#29231a', '#ad848d', '#653f4d'],
  arctic: ['#192b71', '#383779', '#b2c8e4', '#8aadbd', '#efe6f0', '#ff562f'],
} as const
export type Biome = keyof typeof palettes
export const grass = palettes.grass.map(hex)
export const desert = palettes.desert.map(hex)
export const arctic = palettes.arctic.map(hex)
