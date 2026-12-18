<script>
  import { cn } from '$lib/utils.js';
  import * as Tooltip from '$lib/components/ui/tooltip/index.js';
  import { toneFill } from './tones.js';

  /**
   * @typedef {Object} Tick
   * @property {import('./tones.js').Tone} tone
   * @property {string} [label] - Shown in a tooltip, e.g. the check time.
   */

  /**
   * @typedef {Object} Props
   * @property {Tick[]} ticks - Oldest first.
   * @property {number} [uptime] - Percentage shown next to the ticks.
   * @property {boolean} [fit] - Fill the available width on one row with the newest ticks
   *   that fit, instead of wrapping.
   * @property {string} [class]
   */

  /** @type {Props} */
  let { ticks, uptime, fit = false, class: className } = $props();

  let width = $state(0);

  // Each tick is 3px wide with a 2px gap.
  let shown = $derived(fit && width ? ticks.slice(-Math.floor((width + 2) / 5)) : ticks);
</script>

<div data-slot="uptime-bar" class={cn('flex min-w-0 items-center gap-3', className)}>
  <!-- Ticks wrap onto a second row when there isn't room, e.g. on mobile. -->
  <div
    class={cn('flex min-w-30 gap-0.5', fit ? 'flex-1 overflow-hidden' : 'flex-wrap')}
    role="img"
    aria-label="Recent checks"
    bind:clientWidth={width}
  >
    {#each shown as tick, i (i)}
      {#if tick.label}
        <Tooltip.Root>
          <Tooltip.Trigger
            aria-label={tick.label}
            class={cn('block h-5 w-[3px] rounded-[1px]', toneFill[tick.tone])}
          />
          <Tooltip.Content>
            <p>{tick.label}</p>
          </Tooltip.Content>
        </Tooltip.Root>
      {:else}
        <span class={cn('block h-5 w-[3px] rounded-[1px]', toneFill[tick.tone])}></span>
      {/if}
    {/each}
  </div>
  {#if uptime !== undefined}
    <span class="shrink-0 font-mono text-sm font-bold tabular-nums">{uptime.toFixed(2)}%</span>
  {/if}
</div>
