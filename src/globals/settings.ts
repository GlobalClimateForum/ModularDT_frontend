import { ref } from 'vue'
import { getSettings, type Settings } from '@/services/settings_service';
import { updatePrimaryPalette } from '@primeuix/themes';
import palettes from '@/assets/palettes.json'

export const settings = ref<Settings>({
  cs_url: 'http://127.0.0.1:8002',
  number_of_screens: 4,
  show_screen_id: false,
  background_monitor_slide: -1,
  background_monitor_slide_on_welcome_screens: true,
  background_participant_slide: -1,
  background_participant_slide_on_welcome_screens: true,
  language: 'en',
  avatar_style: 'glyphs',
  palette: 'indigo',
  theme: 'system',
  carto_api_key: '',
  event_id: null,
  dev_mode: false,
  pin_set: false,
  pin_length: 4
})

// This function returns always the SAME instance
export function useSettings() {
  return settings
}

export async function fetchSettings() {
  try {
    const response = await getSettings();
    settings.value = { ...settings.value, ...response.data.settings };
  } catch (error) {
    console.error("Error fetching settings:", error);
  }
}

function setIfChanged(target, source) {
  for (const key in source) {
    const newVal = source[key]
    if (target[key] !== newVal) {
      target[key] = newVal
    }
  }
}

export function settingsFromJSON(data) {
  setIfChanged(settings.value, data.settings)
  const palette = palettes[settings.value.palette as keyof typeof palettes];
  if (palette) updatePrimaryPalette(palette);
  
}
