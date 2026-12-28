// The preset palettes come from tweakcn (https://github.com/jnsahaj/tweakcn, Apache-2.0), exported as
// shadcn registry items.
//
// The theme presets shared by the NETIX apps. Plain JSON and plain ESM on purpose: nothing here
// goes through the build, so dist/ carries no second copy. Each app keeps its own default theme.
import amber_minimal from './amber-minimal.json' with { type: 'json' }
import amethyst_haze from './amethyst-haze.json' with { type: 'json' }
import bold_tech from './bold-tech.json' with { type: 'json' }
import bubblegum from './bubblegum.json' with { type: 'json' }
import caffeine from './caffeine.json' with { type: 'json' }
import candyland from './candyland.json' with { type: 'json' }
import catppuccin from './catppuccin.json' with { type: 'json' }
import claude from './claude.json' with { type: 'json' }
import claymorphism from './claymorphism.json' with { type: 'json' }
import clean_slate from './clean-slate.json' with { type: 'json' }
import cosmic_night from './cosmic-night.json' with { type: 'json' }
import cyberpunk from './cyberpunk.json' with { type: 'json' }
import darkmatter from './darkmatter.json' with { type: 'json' }
import doom_64 from './doom-64.json' with { type: 'json' }
import elegant_luxury from './elegant-luxury.json' with { type: 'json' }
import graphite from './graphite.json' with { type: 'json' }
import kodama_grove from './kodama-grove.json' with { type: 'json' }
import midnight_bloom from './midnight-bloom.json' with { type: 'json' }
import mocha_mousse from './mocha-mousse.json' with { type: 'json' }
import modern_minimal from './modern-minimal.json' with { type: 'json' }
import mono from './mono.json' with { type: 'json' }
import nature from './nature.json' with { type: 'json' }
import neo_brutalism from './neo-brutalism.json' with { type: 'json' }
import northern_lights from './northern-lights.json' with { type: 'json' }
import notebook from './notebook.json' with { type: 'json' }
import ocean_breeze from './ocean-breeze.json' with { type: 'json' }
import pastel_dreams from './pastel-dreams.json' with { type: 'json' }
import perpetuity from './perpetuity.json' with { type: 'json' }
import quantum_rose from './quantum-rose.json' with { type: 'json' }
import retro_arcade from './retro-arcade.json' with { type: 'json' }
import sage_garden from './sage-garden.json' with { type: 'json' }
import soft_pop from './soft-pop.json' with { type: 'json' }
import solar_dusk from './solar-dusk.json' with { type: 'json' }
import starry_night from './starry-night.json' with { type: 'json' }
import sunset_horizon from './sunset-horizon.json' with { type: 'json' }
import supabase from './supabase.json' with { type: 'json' }
import t3_chat from './t3-chat.json' with { type: 'json' }
import tangerine from './tangerine.json' with { type: 'json' }
import twitter from './twitter.json' with { type: 'json' }
import vercel from './vercel.json' with { type: 'json' }
import vintage_paper from './vintage-paper.json' with { type: 'json' }
import violet_bloom from './violet-bloom.json' with { type: 'json' }

export const PRESET_THEMES = [
  amber_minimal,
  amethyst_haze,
  bold_tech,
  bubblegum,
  caffeine,
  candyland,
  catppuccin,
  claude,
  claymorphism,
  clean_slate,
  cosmic_night,
  cyberpunk,
  darkmatter,
  doom_64,
  elegant_luxury,
  graphite,
  kodama_grove,
  midnight_bloom,
  mocha_mousse,
  modern_minimal,
  mono,
  nature,
  neo_brutalism,
  northern_lights,
  notebook,
  ocean_breeze,
  pastel_dreams,
  perpetuity,
  quantum_rose,
  retro_arcade,
  sage_garden,
  soft_pop,
  solar_dusk,
  starry_night,
  sunset_horizon,
  supabase,
  t3_chat,
  tangerine,
  twitter,
  vercel,
  vintage_paper,
  violet_bloom,
]

/** The app's default theme followed by the presets, with lookups over that list. */
export function createThemeRegistry(defaultTheme) {
  const THEMES = [defaultTheme, ...PRESET_THEMES]
  const byName = new Map(THEMES.map((theme) => [theme.name, theme]))
  return {
    THEMES,
    getTheme: (name) => byName.get(name),
    isThemeId: (value) => byName.has(value),
  }
}

export function isThemeAppearanceSetting(value) {
  return value === 'light' || value === 'dark' || value === 'system'
}

export function resolveThemeAppearance(appearance, prefersDark) {
  if (appearance === 'system') return prefersDark ? 'dark' : 'light'
  return appearance
}
