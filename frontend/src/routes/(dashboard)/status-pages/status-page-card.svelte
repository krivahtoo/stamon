<script>
  import { toast } from 'svelte-sonner';
  import Copy from '@lucide/svelte/icons/copy';
  import ExternalLink from '@lucide/svelte/icons/external-link';
  import Globe from '@lucide/svelte/icons/globe';
  import Link from '@lucide/svelte/icons/link';
  import Pencil from '@lucide/svelte/icons/pencil';
  import Trash2 from '@lucide/svelte/icons/trash-2';

  import { Button } from '$lib/components/ui/button/index.js';
  import * as Card from '$lib/components/ui/card/index.js';
  import { StatusDot, StatusPill } from '$lib/components/dashboard/index.js';
  import { domainUrl, overall, publicPath, serviceStatus } from './status-pages.js';

  /**
   * @typedef {Object} Props
   * @property {import('./status-pages.js').StatusPage} page
   * @property {Map<number, import('./status-pages.js').PageService>} services - Every service, by ID.
   * @property {boolean} servicesLoaded - False until `services` has loaded; until then it's empty.
   * @property {boolean} canEdit
   * @property {() => void} onedit
   * @property {() => void} ondelete
   */

  /** @type {Props} */
  let { page, services, servicesLoaded, canEdit, onedit, ondelete } = $props();

  let shown = $derived(
    page.service_ids.flatMap((id) => {
      const service = services.get(id);
      return service ? [service] : [];
    })
  );
  // Before services load, the page's own IDs give the count.
  let count = $derived(servicesLoaded ? shown.length : page.service_ids.length);
  let summary = $derived(overall(shown));
  // The app always uses a trailing slash.
  let href = $derived(`${publicPath(page.slug)}/`);

  async function copy() {
    try {
      await navigator.clipboard.writeText(new URL(href, window.location.origin).href);
      toast.success('Link copied');
    } catch {
      toast.error('Could not copy the link');
    }
  }
</script>

<Card.Root class="gap-0 py-0">
  <div class="flex flex-col gap-3 p-5">
    <div class="flex items-start justify-between gap-3">
      <div class="flex min-w-0 flex-col gap-0.5">
        <h2 class="truncate font-bold">{page.title}</h2>
        {#if page.description}
          <p class="text-sm text-muted-foreground">{page.description}</p>
        {/if}
      </div>
      <StatusPill tone={page.published ? 'up' : 'neutral'}>
        {page.published ? 'Published' : 'Unpublished'}
      </StatusPill>
    </div>

    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex min-w-0 flex-wrap items-center gap-2">
        <button
          type="button"
          onclick={copy}
          class="inline-flex max-w-full items-center gap-1.5 rounded-md bg-raised px-2 py-1 font-mono text-xs text-muted-foreground transition-colors duration-160 ease-in-out hover:text-foreground"
        >
          <Link class="size-3.5 shrink-0" aria-hidden="true" />
          <span class="truncate">{publicPath(page.slug)}</span>
          <Copy class="size-3.5 shrink-0" aria-hidden="true" />
          <span class="sr-only">Copy link</span>
        </button>
        {#if page.domain}
          <a
            href={domainUrl(page.domain)}
            target="_blank"
            rel="noreferrer"
            class="inline-flex max-w-full items-center gap-1.5 rounded-md bg-raised px-2 py-1 font-mono text-xs text-muted-foreground transition-colors duration-160 ease-in-out hover:text-foreground"
          >
            <Globe class="size-3.5 shrink-0" aria-hidden="true" />
            <span class="truncate">{page.domain}</span>
          </a>
        {/if}
      </div>
      {#if shown.length > 0}
        <span class="inline-flex items-center gap-1.5 text-xs font-semibold">
          <StatusDot tone={summary.tone} />
          {summary.label}
        </span>
      {/if}
    </div>

    <div class="flex flex-col gap-1">
      <p class="text-xs font-bold tracking-[0.08em] text-muted-foreground uppercase">
        {count}
        {count === 1 ? 'service' : 'services'}, in display order
      </p>
      {#if !servicesLoaded && count > 0}
        <p class="py-2 text-sm text-muted-foreground">Loading services…</p>
      {:else if shown.length === 0}
        <p class="py-2 text-sm text-muted-foreground">No services on this page yet.</p>
      {:else}
        <ul class="divide-y">
          {#each shown as service (service.id)}
            {@const status = serviceStatus(service)}
            <li class="flex items-center justify-between gap-3 py-2">
              <span class="flex min-w-0 items-center gap-2.5">
                <StatusDot tone={status.tone} />
                <span class="truncate font-mono text-sm">{service.name}</span>
              </span>
              <span class="shrink-0 text-xs text-muted-foreground">{status.label}</span>
            </li>
          {/each}
        </ul>
      {/if}
    </div>
  </div>

  <div class="flex items-center gap-2 border-t px-5 py-3">
    {#if page.published}
      <Button variant="outline" size="sm" {href} target="_blank" rel="noreferrer">
        <ExternalLink />
        View page
      </Button>
    {:else}
      <Button variant="outline" size="sm" disabled title="Publish the page to view it">
        <ExternalLink />
        View page
      </Button>
    {/if}
    {#if canEdit}
      <Button variant="outline" size="sm" onclick={onedit}>
        <Pencil />
        Edit
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        class="ml-auto text-muted-foreground hover:text-destructive"
        aria-label="Delete {page.title}"
        onclick={ondelete}
      >
        <Trash2 />
      </Button>
    {/if}
  </div>
</Card.Root>
