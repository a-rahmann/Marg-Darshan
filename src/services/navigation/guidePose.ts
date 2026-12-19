export type GuidePose =
  | 'LEFT'
  | 'RIGHT'
  | 'STRAIGHT'
  | 'TURN_BACK_LEFT'
  | 'TURN_BACK_RIGHT'
  | 'STOP';

export const GUIDE_POSE_ORDER: GuidePose[] = [
  'STOP',
  'LEFT',
  'RIGHT',
  'STRAIGHT',
  'TURN_BACK_LEFT',
  'TURN_BACK_RIGHT',
];

export const GUIDE_POSE_META: Record<
  GuidePose,
  { label: string; icon: 'arrow-back' | 'arrow-forward' | 'arrow-up' | 'return-up-back' | 'return-up-forward' | 'hand-left-outline' }
> = {
  LEFT: { label: 'Left', icon: 'arrow-back' },
  RIGHT: { label: 'Right', icon: 'arrow-forward' },
  STRAIGHT: { label: 'Straight', icon: 'arrow-up' },
  TURN_BACK_LEFT: { label: 'Back Left', icon: 'return-up-back' },
  TURN_BACK_RIGHT: { label: 'Back Right', icon: 'return-up-forward' },
  STOP: { label: 'Stop', icon: 'hand-left-outline' },
};

/**
 * Infers the 3D guide character pose from a navigation instruction string
 * and optional active-navigation context flags.
 */
export function inferGuidePose(
  instruction?: string,
  options?: {
    isArrived?: boolean;
    isWrongDirection?: boolean;
    isStopped?: boolean;
  }
): GuidePose {
  if (options?.isArrived || options?.isStopped) {
    return 'STOP';
  }
  if (options?.isWrongDirection) {
    return 'TURN_BACK_LEFT';
  }

  const text = (instruction ?? '').toLowerCase().trim();
  if (!text) return 'STOP';

  // Explicit stop / arrival / wait / blocked instructions
  if (
    /\b(arrive|arrived|destination reached|reached your destination|stop|wait|blocked|closed|do not proceed)\b/.test(
      text
    )
  ) {
    return 'STOP';
  }

  // Turn back / U-turn instructions (check directional back turns before generic left/right)
  if (
    /\b(u-?turn|turn around|turn back|reverse|head back|go back|backwards?)\b/.test(
      text
    )
  ) {
    if (/\bright\b/.test(text)) {
      return 'TURN_BACK_RIGHT';
    }
    return 'TURN_BACK_LEFT';
  }

  // Standard left / right turns
  const mentionsLeft =
    /\b(turn left|keep left|bear left|slight left|sharp left|head left|take the left|exit left|to your left|on your left|left onto|left toward|left at|left\b)/.test(
      text
    );
  const mentionsRight =
    /\b(turn right|keep right|bear right|slight right|sharp right|head right|take the right|exit right|to your right|on your right|right onto|right toward|right at|right\b)/.test(
      text
    );

  if (mentionsLeft && !mentionsRight) return 'LEFT';
  if (mentionsRight && !mentionsLeft) return 'RIGHT';
  if (mentionsLeft && mentionsRight) {
    return text.indexOf('left') < text.indexOf('right') ? 'LEFT' : 'RIGHT';
  }

  // Forward / straight movement
  if (
    /\b(straight|forward|ahead|continue|proceed|follow|walk|cross|head|start|depart|board)\b/.test(
      text
    )
  ) {
    return 'STRAIGHT';
  }

  return 'STRAIGHT';
}
