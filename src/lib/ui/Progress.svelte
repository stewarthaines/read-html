<!--
  How far a download has got, for the status line that says what is happening
  (docs/SPEC.md, progress indicators). A bar on its own for a known size; for an
  unknown one a moving bar and the amount read so far, since the bar alone looks
  the same whether or not anything is arriving. Hidden from assistive
  technology: the status text is announced once, not every step.
-->
<script lang="ts">
  import { formatAmount, type FetchProgress } from '../catalog/fetch-progress'
  import { locale } from '../i18n/index.svelte'

  let { progress }: { progress: FetchProgress } = $props()
</script>

<span class="progress" aria-hidden="true">
  {#if progress.total === null}
    <progress></progress>
    {#if progress.loaded > 0}
      <span class="amount">{formatAmount(progress.loaded, locale())}</span>
    {/if}
  {:else}
    <progress max="1" value={progress.loaded / progress.total}></progress>
  {/if}
</span>

<style>
  .progress {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    min-inline-size: 0;
    inline-size: var(--progress-size, auto);
  }

  progress {
    flex: 0 1 var(--progress-size, 10rem);
    min-inline-size: 2rem;
    block-size: 0.5rem;
  }

  /* Equal-width digits and room for "128.5 MB", so the bar stays put. */
  .amount {
    min-inline-size: 8ch;
    font-size: 0.85rem;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
</style>
