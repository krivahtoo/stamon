<script>
  import CalendarIcon from '@lucide/svelte/icons/calendar';
  import Trash2 from '@lucide/svelte/icons/trash-2';

  import { Badge } from '$lib/components/ui/badge/index.js';
  import { Button } from '$lib/components/ui/button/index.js';
  import * as Table from '$lib/components/ui/table/index.js';
  import { StatusPill } from '$lib/components/dashboard/index.js';
  import { cn } from '$lib/utils.js';
  import {
    dayLabel,
    phase,
    phaseLabel,
    phaseTone,
    progress,
    relative,
    timeRange
  } from './maintenance.js';

  /**
   * @typedef {Object} Props
   * @property {import('./maintenance.js').Window} window
   * @property {number} now
   * @property {Map<number, string>} serviceNames
   * @property {boolean} canEdit
   * @property {'row' | 'card'} variant - A table row from md up, a card below that.
   * @property {() => void} onedit
   * @property {() => void} ondelete
   */

  /** @type {Props} */
  let { window, now, serviceNames, canEdit, variant, onedit, ondelete } = $props();

  let current = $derived(phase(window, now));
  let names = $derived(window.service_ids.map((id) => serviceNames.get(id) ?? `#${id}`));
  // Past windows are muted, and time left shows in the maintenance colour.
  let past = $derived(current === 'past');
  let relativeClass = $derived(
    cn('text-xs text-muted-foreground', current === 'active' && 'text-status-maintenance')
  );
</script>

{#snippet pill()}
  <StatusPill tone={phaseTone[current]}>{phaseLabel[current]}</StatusPill>
{/snippet}

{#snippet details()}
  <div class="flex min-w-0 flex-col gap-0.5">
    <span class={cn('font-semibold', past && 'font-normal text-muted-foreground')}>
      {window.title}
    </span>
    {#if window.description}
      <span class="text-sm text-muted-foreground">{window.description}</span>
    {/if}
  </div>
{/snippet}

{#snippet bar()}
  {#if current === 'active'}
    <div
      class="flex h-1 w-full overflow-hidden rounded-full bg-raised"
      role="progressbar"
      aria-label="Time passed"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(progress(window, now) * 100)}
    >
      <div class="bg-status-maintenance" style:width="{progress(window, now) * 100}%"></div>
    </div>
  {/if}
{/snippet}

{#snippet badges()}
  <div class="flex flex-wrap gap-1">
    {#if window.apply_to_all}
      <Badge variant="secondary">All services</Badge>
    {:else}
      {#each names as name, i (i)}
        <Badge variant="outline" class="font-mono font-normal">{name}</Badge>
      {/each}
    {/if}
  </div>
{/snippet}

{#snippet actions()}
  <Button variant="outline" size="sm" onclick={onedit}>Edit</Button>
  <Button
    variant="ghost"
    size="icon-sm"
    class="text-muted-foreground hover:text-destructive"
    aria-label="Delete {window.title}"
    onclick={ondelete}
  >
    <Trash2 />
  </Button>
{/snippet}

{#if variant === 'row'}
  <Table.Row class="last:border-b-0">
    <Table.Cell class="py-4">{@render pill()}</Table.Cell>
    <Table.Cell class="py-4 whitespace-normal">{@render details()}</Table.Cell>
    <Table.Cell class="py-4">
      <div class="flex w-40 flex-col gap-1">
        <span class={cn('text-sm font-semibold', past && 'font-normal text-muted-foreground')}>
          {dayLabel(new Date(window.starts_at), now)}
        </span>
        <span class="font-mono text-xs text-muted-foreground tabular-nums">
          {timeRange(window)}
        </span>
        {@render bar()}
        <span class={relativeClass}>{relative(window, now)}</span>
      </div>
    </Table.Cell>
    <Table.Cell class="py-4 whitespace-normal">{@render badges()}</Table.Cell>
    {#if canEdit}
      <Table.Cell class="w-0 py-4">
        <div class="flex items-center justify-end gap-1">{@render actions()}</div>
      </Table.Cell>
    {/if}
  </Table.Row>
{:else}
  <li class="flex flex-col gap-2.5 px-4 py-4">
    <div class="flex items-center justify-between gap-2">
      {@render pill()}
      <span class={relativeClass}>{relative(window, now)}</span>
    </div>
    {@render details()}
    <p class="flex items-center gap-1.5 text-xs text-muted-foreground">
      <CalendarIcon class="size-3.5 shrink-0" aria-hidden="true" />
      {dayLabel(new Date(window.starts_at), now)} ·
      <span class="font-mono tabular-nums">{timeRange(window)}</span>
    </p>
    {@render bar()}
    {@render badges()}
    {#if canEdit}
      <div class="flex items-center justify-end gap-1 border-t pt-3">{@render actions()}</div>
    {/if}
  </li>
{/if}
