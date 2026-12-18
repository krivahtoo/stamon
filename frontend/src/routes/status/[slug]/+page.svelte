<script>
  import { onDestroy, onMount } from 'svelte';
  import { invalidateAll } from '$app/navigation';
  import Wrench from '@lucide/svelte/icons/wrench';

  import * as Card from '$lib/components/ui/card/index.js';
  import * as Tooltip from '$lib/components/ui/tooltip/index.js';
  import { Callout, StatusPill, toneFill } from '$lib/components/dashboard/index.js';
  import { cn } from '$lib/utils.js';
  import {
    banner,
    dayTone,
    formatUptime,
    formatWindow,
    isOlderDay,
    legend,
    RECENT_DAYS,
    serviceStatus
  } from './status-page.js';

  /**
   * @typedef {Object} Props
   * @property {import('./$types').PageData} data
   */

  /** @type {Props} */
  let { data } = $props();
  let page = $derived(data.page);
  let overall = $derived(banner(page.status, page.services));
  // Wide screens show the whole history, narrow ones only the last RECENT_DAYS.
  let historyDays = $derived(page.services[0]?.days.length ?? RECENT_DAYS);
  let recentDays = $derived(Math.min(historyDays, RECENT_DAYS));

  /** @param {string} time */
  const formatTime = (time) =>
    new Date(time).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });

  /** @param {string} date */
  const formatDate = (date) =>
    new Date(`${date}T00:00:00Z`).toLocaleDateString(undefined, { timeZone: 'UTC' });

  // Keep the page current for visitors who leave it open.
  /** @type {ReturnType<typeof setInterval> | undefined} */
  let refresh;
  onMount(() => {
    refresh = setInterval(() => invalidateAll(), 60000);
  });
  onDestroy(() => clearInterval(refresh));
</script>

<svelte:head>
  <title>{page.title}</title>
</svelte:head>

<main class="min-h-svh bg-surface px-4 pt-10 pb-12 sm:pt-16 sm:pb-20">
  <div class="mx-auto flex w-full max-w-[760px] flex-col gap-6">
    <header class="flex flex-col gap-1">
      <h1 class="text-[28px] font-bold tracking-[-0.015em] sm:text-[32px]">{page.title}</h1>
      {#if page.description}
        <p class="leading-[1.65] text-muted-foreground">{page.description}</p>
      {/if}
    </header>

    <Callout tone={overall.tone} title={overall.title}>
      {overall.body}
      Updated {formatTime(page.generated_at)}.
    </Callout>

    {#each page.maintenance as window, i (i)}
      <Callout tone="maintenance" icon={Wrench} title={window.title}>
        Scheduled maintenance: {formatWindow(window.starts_at, window.ends_at)}.
        {window.description ?? ''}
      </Callout>
    {/each}

    <Card.Root class="gap-0 bg-background py-0">
      <header class="flex items-center justify-between gap-3 border-b px-4 py-4 sm:px-5">
        <h2 class="text-base font-bold tracking-[-0.015em]">Services</h2>
        <p class="text-sm text-muted-foreground">
          <span class="sm:hidden">Uptime, last {recentDays} days</span>
          <span class="hidden sm:inline">Uptime, last {historyDays} days</span>
        </p>
      </header>

      {#each page.services as service, i (i)}
        {@const status = serviceStatus(service.status)}
        <section class="flex flex-col gap-2.5 border-b px-4 py-[18px] last:border-b-0 sm:px-5">
          <div class="flex items-center gap-3">
            <h3 class="min-w-0 flex-1 truncate text-base font-semibold">{service.name}</h3>
            <span
              class="shrink-0 font-mono text-sm font-bold text-muted-foreground tabular-nums sm:hidden"
            >
              {formatUptime(service.uptime_30d)}
            </span>
            <span
              class="hidden shrink-0 font-mono text-sm font-bold text-muted-foreground tabular-nums sm:inline"
            >
              {formatUptime(service.uptime)}
            </span>
            <StatusPill tone={status.tone}>{status.label}</StatusPill>
          </div>

          <div class="flex h-7 gap-0.5" role="group" aria-label={`Daily uptime of ${service.name}`}>
            {#each service.days as day, d (day.date)}
              <Tooltip.Root delayDuration={0}>
                <Tooltip.Trigger
                  class={cn(
                    'h-full min-w-0 flex-1 rounded',
                    isOlderDay(d, service.days.length) && 'hidden sm:block',
                    toneFill[dayTone(day.uptime)]
                  )}
                  aria-label={`${formatDate(day.date)}: ${formatUptime(day.uptime)}`}
                />
                <Tooltip.Content>
                  {formatDate(day.date)}: {formatUptime(day.uptime)}
                </Tooltip.Content>
              </Tooltip.Root>
            {/each}
          </div>

          <div class="flex justify-between text-xs text-muted-foreground">
            <span class="sm:hidden">{Math.min(service.days.length, RECENT_DAYS)} days ago</span>
            <span class="hidden sm:inline">{service.days.length} days ago</span>
            <span>Today</span>
          </div>
        </section>
      {:else}
        <p class="px-4 py-6 text-sm text-muted-foreground sm:px-5">No services on this page yet.</p>
      {/each}
    </Card.Root>

    <footer
      class="flex flex-col gap-4 text-xs text-muted-foreground sm:flex-row sm:items-start sm:justify-between"
    >
      <ul class="flex flex-wrap gap-x-4 gap-y-2" aria-label="Legend">
        {#each legend as key (key.label)}
          <li class="flex items-center gap-1.5">
            <span class={cn('size-2.5 rounded-[2px]', toneFill[key.tone])} aria-hidden="true"
            ></span>
            {key.label}
          </li>
        {/each}
      </ul>
      <p>Powered by Stamon</p>
    </footer>
  </div>
</main>
