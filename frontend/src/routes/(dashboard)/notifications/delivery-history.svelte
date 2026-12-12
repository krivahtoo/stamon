<script>
  import * as Card from '$lib/components/ui/card/index.js';
  import * as Table from '$lib/components/ui/table/index.js';
  import { StatusPill } from '$lib/components/dashboard/index.js';
  import { eventOf, when } from './notifications.js';

  /**
   * @typedef {Object} Props
   * @property {import('./notifications.js').Delivery[]} history
   * @property {boolean} loading
   */

  /** @type {Props} */
  let { history, loading } = $props();
</script>

{#snippet event(/** @type {import('./notifications.js').Delivery} */ delivery)}
  {@const known = eventOf(delivery.title)}
  {#if known}
    <StatusPill tone={known.tone}>{known.label}</StatusPill>
  {:else}
    <span class="text-sm">{delivery.title}</span>
  {/if}
{/snippet}

{#snippet message(/** @type {import('./notifications.js').Delivery} */ delivery)}
  {#if delivery.message}
    <p class="max-w-xs text-xs whitespace-normal text-muted-foreground">{delivery.message}</p>
  {/if}
{/snippet}

{#snippet status(/** @type {import('./notifications.js').Delivery} */ delivery)}
  {#if delivery.status === 'sent'}
    <StatusPill tone="up">Sent</StatusPill>
  {:else}
    <StatusPill tone="down">Failed</StatusPill>
  {/if}
{/snippet}

{#snippet error(/** @type {import('./notifications.js').Delivery} */ delivery)}
  {#if delivery.status === 'failed' && delivery.error}
    <p class="max-w-xs text-xs whitespace-normal text-muted-foreground">{delivery.error}</p>
  {/if}
{/snippet}

<Card.Root class="gap-0 py-0">
  <div class="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 px-5 py-4">
    <h2 class="font-bold">History</h2>
    <p class="text-sm text-muted-foreground">The latest alerts and whether they were delivered.</p>
  </div>

  {#if loading}
    <p class="border-t px-5 py-8 text-center text-sm text-muted-foreground">Loading history…</p>
  {:else if history.length === 0}
    <p class="border-t px-5 py-8 text-center text-sm text-muted-foreground">No alerts sent yet.</p>
  {:else}
    <!-- Table from md up -->
    <div class="hidden border-t md:block">
      <Table.Root>
        <Table.Header>
          <Table.Row class="bg-surface hover:bg-surface">
            <Table.Head>Channel</Table.Head>
            <Table.Head>Service</Table.Head>
            <Table.Head>Event</Table.Head>
            <Table.Head>Delivery</Table.Head>
            <Table.Head class="text-right">Sent at</Table.Head>
          </Table.Row>
        </Table.Header>
        <Table.Body>
          {#each history as delivery (delivery.id)}
            <Table.Row class="last:border-b-0">
              <Table.Cell class="font-semibold">
                {delivery.channel_name ?? 'Deleted channel'}
              </Table.Cell>
              <Table.Cell class="font-mono text-sm text-muted-foreground">
                {delivery.service_name ?? '—'}
              </Table.Cell>
              <Table.Cell>
                <div class="flex flex-col items-start gap-1 py-1">
                  {@render event(delivery)}
                  {@render message(delivery)}
                </div>
              </Table.Cell>
              <Table.Cell>
                <div class="flex flex-col gap-1 py-1">
                  {@render status(delivery)}
                  {@render error(delivery)}
                </div>
              </Table.Cell>
              <Table.Cell class="text-right text-muted-foreground tabular-nums">
                {when(delivery.sent_at, { seconds: true })}
              </Table.Cell>
            </Table.Row>
          {/each}
        </Table.Body>
      </Table.Root>
    </div>

    <!-- A list below md -->
    <ul class="divide-y border-t md:hidden">
      {#each history as delivery (delivery.id)}
        <li class="flex flex-col gap-1.5 px-4 py-3">
          <div class="flex items-center justify-between gap-2">
            <span class="truncate font-semibold">{delivery.channel_name ?? 'Deleted channel'}</span>
            {@render status(delivery)}
          </div>
          <div class="flex min-w-0 items-center gap-2">
            {@render event(delivery)}
            {#if delivery.service_name}
              <span class="truncate font-mono text-xs text-muted-foreground">
                {delivery.service_name}
              </span>
            {/if}
          </div>
          {@render message(delivery)}
          {@render error(delivery)}
          <span class="text-xs text-muted-foreground tabular-nums">
            {when(delivery.sent_at, { seconds: true })}
          </span>
        </li>
      {/each}
    </ul>
  {/if}
</Card.Root>
