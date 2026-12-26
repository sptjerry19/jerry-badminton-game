/** What decides whether move assist may act on court. Bots, free practice, friend rooms, normal queue and tournaments all allow it. */
export interface AssistCase {
  /** The profile's own switch. */
  setting: boolean;
  doubles: boolean;
  /** A match that changes the rank. */
  ranked: boolean;
  /** Academy and beginner lessons mark footwork and many kinds of stroke. */
  lesson: boolean;
}

/** Whether the player may be moved by the game (C09-03). */
export const assistAllowed = (c: AssistCase): boolean => c.setting && !c.ranked && !c.doubles && !c.lesson;

/** Why the player has to run by themselves although the switch is on; null when the assist runs or is not wanted. */
export const assistOffText = (c: AssistCase): string | null => !c.setting ? null
  : c.ranked ? 'Hỗ trợ di chuyển tắt trong xếp hạng'
    : c.doubles ? 'Hỗ trợ di chuyển chưa có trong đánh đôi'
      : c.lesson ? 'Hỗ trợ di chuyển tắt trong bài học' : null;
