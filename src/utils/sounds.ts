const SOUND_PATHS = {
  buzz: "/sounds/buzz.wav",
  correct: "/sounds/open.wav",
  wrong: "/sounds/mistake.wav",
} as const;

export type SoundName = keyof typeof SOUND_PATHS;

const audioCache = new Map<SoundName, HTMLAudioElement>();

/** Проигрывает звук; ошибки (нет файла, autoplay-политика) не роняют приложение */
export function playSound(name: SoundName): void {
  try {
    let audio = audioCache.get(name);
    if (!audio) {
      audio = new Audio(SOUND_PATHS[name]);
      audioCache.set(name, audio);
    }
    audio.currentTime = 0;
    audio.play().catch((playError) => {
      console.log("Звук не воспроизведён:", playError);
    });
  } catch (error) {
    console.log("Звук недоступен:", error);
  }
}
