import './lib/polyfills' // must run before any EPUB is parsed (older Safari)
import { mount } from 'svelte'
import './app.css'
import App from './App.svelte'
import { registerReaderWorker } from './lib/reader/reader-worker'

const target = document.getElementById('app')
if (!target) throw new Error('READ.html: #app mount point missing')

mount(App, { target })
// The host's worker (docs/PWA_MANIFEST.md); the dev server serves none.
if (!import.meta.env.DEV) registerReaderWorker()
