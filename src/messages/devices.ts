/**
 * The devices screen's words.
 *
 * A scan's labels are here rather than in the page because they are vocabulary like everything else: the Scan button
 * and the thing it produced are the same word.
 */
export const devices = {
  title: 'Devices',
  loading: 'Loading devices…',
  scan: 'Scan for devices',
  scanning: 'Scanning',
  scanProgress: 'Found',
  scanElapsed: 'Elapsed',
  /**
   * ★ A scan reports three facts, so it has three labels. Folding elapsed and total into one line ("1200 ms of
   * 3000 ms") is the join R21 retires — the separator is what an author reaches for when the parts have no names —
   * and a number with no label is one the reader has to guess at.
   */
  scanTotal: 'Total',
  empty: 'No device has been found yet.',
  missingTarget: 'This device is no longer in the list. Scan to find it again.',
  showDevices: 'Show devices',
  diagnostics: 'See diagnostics',
  cancelScan: 'Cancel scan',
  paired: 'Paired',
  nearby: 'Nearby devices',
  previouslySeen: 'Previously seen',
  blockedDevices: 'Blocked devices',
  details: 'Details',
  detailsFor: (name: string): string => `Show details for ${name}`,
  name: 'Name',
  deviceId: 'Device ID',
  address: 'Address',
  lastSeen: 'Last seen',
  unknownTime: 'Not available',
  blocked: 'Blocked',
  scanDetails: 'Scan details',
  scanId: 'Scan ID',
  scanFinished: 'Scan finished.',
  scanStopped: 'Scan stopped.',
  scanStopping: 'Waiting for the scan to stop.',
  scanCached: 'Discovery is unavailable. Showing known devices.',
  scanFailedKnown: 'Showing previously known devices. This scan did not complete.',
  scanEmpty: 'No nearby devices found. Check that both devices are on the same network, then scan again.',
  refresh: 'Refresh devices',
  knownOnly: 'Showing the last successfully loaded device information.',
  forgotten: (name: string): string => `Forgot ${name}.`,
  unblocked: (name: string): string => `Removed the block on ${name}.`,
  unpaired: 'Not paired',
  /** Undoes a relationship. Confirmed inline because the next send to that device is a first contact again. */
  forget: 'Forget',
  unblock: 'Remove block',
  forgetTitle: (name: string): string => `Forget ${name}?`,
  forgetHelp: 'This device will be treated as new the next time it is reached. Automatic acceptance for this sender will also be removed.',
  unblockTitle: (name: string): string => `Remove the block on ${name}?`,
  unblockHelp: 'This device will be allowed to appear again, but it will not become paired automatically.',
  forgetCancel: 'Keep',
  /** One person reads this number to another; it is not identity verification. */
  pairing: 'Pair',
  pairingWith: (name: string): string => `Pair with ${name}`,
  pairingCode: 'Pairing code',
  pairingWaiting: (name: string): string => `Read this code to the person at ${name}.`,
  pairingWaitingHelp: 'They will see the same six digits. Two minutes at most.',
  pairingWithdraw: 'Withdraw',
  pairingClose: 'Close',
  viewPlugins: 'View plugins',
  pairingPaired: (name: string): string => `Paired with ${name}.`,
  pairingRefused: (name: string): string => `${name} did not accept.`,
  pairingCancelled: 'Withdrew the pairing request.',
  pairingExpired: 'Nobody answered in time.',
  pairingUnreachable: 'Could not reach that device. Check that it is on the same network and try again.',
  pairingAsk: (name: string): string => `${name} wants to pair. Is the code on that device`,
  pairingAccept: 'Accept',
  pairingRefuse: 'Refuse',
  pairingBlock: 'Block',
  online: 'Reachable',
  offline: 'Not reachable'
} as const
