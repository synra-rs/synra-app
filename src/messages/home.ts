export const home = {
  title: 'Home',
  loading: 'Loading activity…',
  empty: 'Tasks, transfers and received files will appear here.',
  workspace: {
    favorites: 'Favorite plugins',
    review: (name: string) => `Review permissions for ${name}`,
    unfavorite: (name: string) => `Remove ${name} from favorites`,
    pair: {
      title: 'Connect another device',
      help: 'Open Synra on both devices, connect them to the same network, then pair them.',
      action: 'Find devices'
    },
    install: {
      title: 'Install a plugin to get started',
      help: 'Choose a package from this device or browse a configured plugin source.',
      action: 'Go to plugins'
    },
    offline: {
      title: 'Paired devices are offline',
      help: 'Check that Synra is running on the other device and both devices are on the same network.',
      action: 'View devices'
    },
    finish: {
      title: 'Finish setting up a plugin',
      help: 'Check permissions and enable the plugins you want to use.',
      action: 'Manage plugins'
    }
  },

  inFlight: {
    title: 'In flight',
    sending: 'Sending',
    receiving: 'Receiving',
    cancel: 'Cancel',
    confirm: 'Abandon this transfer?',
    abandon: 'Abandon',
    keep: 'Continue transfer',
    progress: '{done} of {total}',
    /**
     * ★ The row used to print `transfer.state` raw, so a Chinese screen said "active" and "offered". Those are wire names,
     * not words: `active` is a transfer with bytes moving, `offered` is a question the receiver has not answered yet.
     * No `satisfies Record<string, string>` here: it would widen the keys to `string` and the caller's `keyof` lookup
     * would stop being checked against these two names.
     */
    states: {
      active: 'In progress',
      offered: 'Waiting for the other device'
    }
  },

  received: {
    title: 'Recent tasks',
    attention: 'Needs attention',
    ongoing: 'Tasks in progress',
    accept: 'Accept',
    choosePlugin: 'Choose a plugin',
    selectPlugin: 'Select plugin',
    thisDevice: 'This device',
    decline: 'Decline',
    submitting: 'Submitting…',
    offline: 'offline',
    /** The board's camelCase states, as words rather than as the engine spells them. */
    states: {
      matching: 'Finding a handler',
      choosing: 'Choose a device',
      confirming: 'Confirm',
      dispatching: 'Running',
      succeeded: 'Done',
      failed: 'Failed',
      noHandler: 'No handler',
      timedOut: 'Timed out',
      refused: 'Refused',
      cancelled: 'Cancelled'
    },
    /** The id a person pastes into `synra logs --trace` to follow one action across devices. */
    trace: 'Trace',
    details: 'Details',
    detailsTitle: 'Task details',
    startedAt: 'Started',
    /** The button copies the id alone — a label pasted into a command line would break it. */
    copy: 'Copy',
    copied: 'Copied',
    /** The clipboard refused; the id is selected instead, so the next keystroke can still copy it. */
    selectInstead: 'Selected — press Ctrl+C',
    /** A dispatch nobody has answered is being sent again; the numbers are this process's effort, not the action's. */
    retrying: 'Retrying ({attempts}/{max})',
    /** The same, with the clock time of the next attempt — an absolute time, so it stays true between events. */
    retryingAt: 'Retrying ({attempts}/{max}), next try at {time}',
    /** The retry bound was reached; the intent is still dispatching and the next start tries again. */
    noAnswer: 'No answer yet. It will try again the next time the app starts.'
  },

  /** The files in the inbox — the history an in-flight row cannot be. */
  receivedFiles: {
    title: 'Received files',
    /**
     * `receivedAtMs` is the last write, not the start — [05 §5](../../design-docs/05-home-and-activity.md) forbids
     * labelling one as the other.
     */
    receivedAt: 'Received'
  }
} as const
