<script>
  import { onMount } from 'svelte';
  import { toast } from 'svelte-sonner';
  import Plus from '@lucide/svelte/icons/plus';
  import Wrench from '@lucide/svelte/icons/wrench';

  import * as AlertDialog from '$lib/components/ui/alert-dialog/index.js';
  import { Button } from '$lib/components/ui/button/index.js';
  import * as Card from '$lib/components/ui/card/index.js';
  import * as Table from '$lib/components/ui/table/index.js';
  import { Callout, EmptyState, PageHeader, StatusDot } from '$lib/components/dashboard/index.js';
  import user from '$lib/store/user.js';
  import { cfetch, cn } from '$lib/utils.js';
  import { counts, endsAt, ordered, phase, phaseLabel, phaseTone } from './maintenance.js';
  import WindowDialog from './window-dialog.svelte';
  import WindowRow from './window-row.svelte';

  /**
   * @typedef {import('./maintenance.js').Window} Window
   * @typedef {'all' | import('./maintenance.js').Phase} Filter
   */

  /** @type {{ value: Filter, label: string, tone?: import('$lib/components/dashboard/tones.js').Tone }[]} */
  const chips = [
    { value: 'all', label: 'All' },
    { value: 'active', label: phaseLabel.active, tone: phaseTone.active },
    { value: 'upcoming', label: phaseLabel.upcoming, tone: phaseTone.upcoming },
    { value: 'past', label: phaseLabel.past, tone: phaseTone.past }
  ];

  /** @type {Record<Filter, string>} */
  const emptyChip = {
    all: '',
    active: 'No maintenance in progress.',
    upcoming: 'No upcoming maintenance.',
    past: 'No past maintenance.'
  };

  /** @type {Window[]} */
  let windows = $state([]);
  /** @type {{ id: number, name: string }[]} */
  let services = $state([]);
  let loading = $state(true);
  let now = $state(Date.now());
  /** @type {Filter} */
  let filter = $state('all');

  /** @type {ReturnType<typeof WindowDialog> | undefined} */
  let dialog = $state();
  /** @type {Window | null} */
  let deleting = $state(null);

  let canEdit = $derived($user?.role === 'admin' || $user?.role === 'editor');
  let serviceNames = $derived(new Map(services.map((s) => [s.id, s.name])));

  let tally = $derived(counts(windows, now));
  let sorted = $derived(ordered(windows, now));
  let active = $derived(sorted.filter((w) => phase(w, now) === 'active'));
  let shown = $derived(filter === 'all' ? sorted : sorted.filter((w) => phase(w, now) === filter));

  /**
   * @param {string} path
   * @param {RequestInit} [options]
   */
  async function request(path, options) {
    const res = await cfetch(path, { credentials: 'same-origin', ...options });
    const data = await res.json().catch(() => null);
    if (!res.ok) throw new Error(data?.message ?? data?.error ?? res.statusText);
    return data;
  }

  /** @param {unknown} e */
  const errorText = (e) => (e instanceof Error ? e.message : `${e}`);

  async function load() {
    try {
      const [maintenance, serviceData] = await Promise.all([
        request('/maintenance'),
        request('/services')
      ]);
      windows = maintenance.maintenance;
      services = serviceData.services;
      now = Date.now();
    } catch (e) {
      toast.error(`Could not load maintenance: ${errorText(e)}`);
    } finally {
      loading = false;
    }
  }

  onMount(() => {
    load();
    // Keep the phases, time left and progress bars current.
    const timer = setInterval(() => (now = Date.now()), 30_000);
    return () => clearInterval(timer);
  });

  /**
   * @param {import('./maintenance.js').Body} body
   * @param {Window | null} editing
   */
  async function save(body, editing) {
    try {
      await request(editing ? `/maintenance/${editing.id}` : '/maintenance', {
        method: editing ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
    } catch (e) {
      toast.error(`Error: ${errorText(e)}`);
      throw e;
    }
    toast.success(editing ? 'Maintenance updated' : 'Maintenance scheduled');
    await load();
  }

  async function confirmDelete() {
    if (!deleting) return;
    const window = deleting;
    deleting = null;
    try {
      await request(`/maintenance/${window.id}`, { method: 'DELETE' });
      toast.success(`"${window.title}" deleted`);
    } catch (e) {
      toast.error(`Error: ${errorText(e)}`);
    }
    await load();
  }

  /**
   * "mail-relay isn't checked until 15:00. Status pages show it as under maintenance."
   * @param {Window} window
   */
  function calloutText(window) {
    const until = endsAt(window, now);
    if (window.apply_to_all) {
      return `No service is checked until ${until}. Status pages show every service as under maintenance.`;
    }
    const names = window.service_ids.map((id) => serviceNames.get(id) ?? `#${id}`);
    if (names.length === 0) return `It ends at ${until}.`;
    const many = names.length > 1;
    return `${names.join(', ')} ${many ? "aren't" : "isn't"} checked until ${until}. Status pages show ${many ? 'them' : 'it'} as under maintenance.`;
  }
</script>

<div class="flex flex-col gap-6">
  <PageHeader
    label="Infrastructure"
    title="Maintenance"
    description="Planned downtime isn't checked, doesn't alert and doesn't count against uptime."
  >
    {#snippet actions()}
      {#if canEdit}
        <Button onclick={() => dialog?.show(null)}>
          <Plus />
          Schedule maintenance
        </Button>
      {/if}
    {/snippet}
  </PageHeader>

  {#each active as window (window.id)}
    <Callout tone="maintenance" icon={Wrench} title="{window.title} is in progress">
      {calloutText(window)}
    </Callout>
  {/each}

  {#if !loading && windows.length === 0}
    <EmptyState
      icon={Wrench}
      message="No maintenance scheduled. Plan downtime so it doesn't alert or count against uptime."
    >
      {#if canEdit}
        <Button onclick={() => dialog?.show(null)}>
          <Plus />
          Schedule maintenance
        </Button>
      {/if}
    </EmptyState>
  {:else}
    <div class="flex flex-col gap-4">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex flex-wrap gap-2" role="group" aria-label="Filter by status">
          {#each chips as chip (chip.value)}
            <button
              type="button"
              aria-pressed={filter === chip.value}
              onclick={() => (filter = chip.value)}
              class={cn(
                'inline-flex h-8 items-center gap-1.5 rounded-full border bg-background px-3 text-sm font-medium transition-colors duration-160 ease-in-out hover:bg-surface',
                filter === chip.value && 'border-primary bg-primary/5 text-primary'
              )}
            >
              {#if chip.tone}
                <StatusDot tone={chip.tone} size="sm" />
              {/if}
              {chip.label}
              <span class="font-mono text-xs text-muted-foreground tabular-nums">
                {tally[chip.value]}
              </span>
            </button>
          {/each}
        </div>
        <p class="hidden text-sm text-muted-foreground md:block">
          Times are in your local time zone.
        </p>
      </div>

      <Card.Root class="gap-0 py-0">
        {#if loading}
          <p class="px-5 py-8 text-center text-sm text-muted-foreground">Loading maintenance…</p>
        {:else if shown.length === 0}
          <p class="px-5 py-8 text-center text-sm text-muted-foreground">{emptyChip[filter]}</p>
        {:else}
          <!-- Table from md up -->
          <div class="hidden md:block">
            <Table.Root>
              <Table.Header>
                <Table.Row class="bg-surface hover:bg-surface">
                  <Table.Head class="w-32">Status</Table.Head>
                  <Table.Head>Maintenance</Table.Head>
                  <Table.Head>When</Table.Head>
                  <Table.Head>Services</Table.Head>
                  {#if canEdit}
                    <Table.Head><span class="sr-only">Actions</span></Table.Head>
                  {/if}
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {#each shown as window (window.id)}
                  <WindowRow
                    variant="row"
                    {window}
                    {now}
                    {serviceNames}
                    {canEdit}
                    onedit={() => dialog?.show(window)}
                    ondelete={() => (deleting = window)}
                  />
                {/each}
              </Table.Body>
            </Table.Root>
          </div>

          <!-- Cards below md -->
          <ul class="divide-y md:hidden">
            {#each shown as window (window.id)}
              <WindowRow
                variant="card"
                {window}
                {now}
                {serviceNames}
                {canEdit}
                onedit={() => dialog?.show(window)}
                ondelete={() => (deleting = window)}
              />
            {/each}
          </ul>
        {/if}
      </Card.Root>
    </div>
  {/if}
</div>

<WindowDialog bind:this={dialog} {services} onsave={save} />

<AlertDialog.Root
  open={deleting !== null}
  onOpenChange={(/** @type {boolean} */ open) => !open && (deleting = null)}
>
  <AlertDialog.Content>
    <AlertDialog.Header>
      <AlertDialog.Title>Delete maintenance</AlertDialog.Title>
      <AlertDialog.Description>
        Delete "{deleting?.title}"? Covered services are checked normally again.
      </AlertDialog.Description>
    </AlertDialog.Header>
    <AlertDialog.Footer>
      <AlertDialog.Cancel>Cancel</AlertDialog.Cancel>
      <AlertDialog.Action variant="destructive" onclick={confirmDelete}>
        Yes, delete
      </AlertDialog.Action>
    </AlertDialog.Footer>
  </AlertDialog.Content>
</AlertDialog.Root>
