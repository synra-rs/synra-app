import { installDialogApis } from '../src/testing/browser'

if (typeof HTMLDialogElement !== 'undefined')
  installDialogApis()
