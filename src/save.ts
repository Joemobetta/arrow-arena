// Browser save for progression. One localStorage record holds the level, XP, skill points,
// spent skill tree nodes, unlocked perks, story progress and the small stats record.
// It survives reloads and browser restarts. Piece 2 story saves (arrow-arena-story) are migrated once.
import { freshProgress, sanitizeProgress, type Progress } from "./shared/progress";

export const SAVE_KEY = "arrow-arena-save";
const LEGACY_STORY_KEY = "arrow-arena-story";

function load(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function store(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* storage can be blocked; the game still works */
  }
}

export function loadProgress(): Progress {
  const raw = load(SAVE_KEY);
  if (raw !== null) {
    try {
      return sanitizeProgress(JSON.parse(raw));
    } catch {
      /* a broken save starts fresh; the legacy story save is not brought back */
      return freshProgress();
    }
  }
  const legacy = load(LEGACY_STORY_KEY);
  if (legacy !== null) {
    try {
      const data = JSON.parse(legacy) as { cleared?: unknown };
      const migrated = sanitizeProgress({ storyCleared: data?.cleared });
      saveProgress(migrated);
      return migrated;
    } catch {
      /* ignore a broken legacy save */
    }
  }
  return freshProgress();
}

export function saveProgress(progress: Progress): void {
  store(SAVE_KEY, JSON.stringify(sanitizeProgress(progress)));
}

/** Wipe the save back to level 1 with nothing spent and no cleared stages. */
export function clearProgress(): Progress {
  const fresh = freshProgress();
  store(SAVE_KEY, JSON.stringify(fresh));
  return fresh;
}
