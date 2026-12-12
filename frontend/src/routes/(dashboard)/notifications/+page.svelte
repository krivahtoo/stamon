<script>
  import { onMount } from 'svelte';
  import { toast } from 'svelte-sonner';
  import Bell from '@lucide/svelte/icons/bell';
  import Plus from '@lucide/svelte/icons/plus';

  import * as AlertDialog from '$lib/components/ui/alert-dialog/index.js';
  import { Button } from '$lib/components/ui/button/index.js';
  import { Callout, EmptyState, PageHeader } from '$lib/components/dashboard/index.js';
  import user from '$lib/store/user.js';
  import { cfetch } from '$lib/utils.js';
  import ChannelCard from './channel-card.svelte';
  import ChannelForm from './channel-form.svelte';
  import DeliveryHistory from './delivery-history.svelte';
  import { failing, latestByChannel, targetOf, when } from './notifications.js';

  /**
   * @typedef {import('./notifications.js').ChannelSummary} ChannelSummary
   * @typedef {import('./notifications.js').Delivery} Delivery
   */

  /** @type {ChannelSummary[]} */
  let channels = $state([]);
  /** @type {Delivery[]} */
  let history = $state([]);
  /**
   * Where each channel sends alerts, by ID. Only admins can read the configs.
   * @type {Record<number, string>}
   */
  let targets = $state({});
  // Bumped on each targets refresh, so a slower, older one can't overwrite a newer one.
  let targetGeneration = 0;
  let loading = $state(true);

  let formOpen = $state(false);
  /**
   * The full channel being edited, with its config, or null when adding.
   * @type {(ChannelSummary & { config: Record<string, any> }) | null}
   */
  let editing = $state(null);
  /** @type {ChannelSummary | null} */
  let deleting = $state(null);

  let isAdmin = $derived($user?.role === 'admin');
  let latest = $derived(latestByChannel(history));
  let failures = $derived(failing(channels, latest));

  /**
   * Fetch JSON from the API, throwing the API's message on failure.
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
      const [channelData, historyData] = await Promise.all([
        request('/channels'),
        request('/notifications?limit=50')
      ]);
      channels = channelData.channels;
      history = historyData.notifications;
    } catch (e) {
      toast.error(`Could not load notifications: ${errorText(e)}`);
    } finally {
      loading = false;
    }
    if (isAdmin) loadTargets();
  }

  /** Read each channel's config for its target. A failure just leaves it out. */
  async function loadTargets() {
    const generation = ++targetGeneration;
    const entries = await Promise.all(
      channels.map(async (channel) => {
        try {
          const { channel: full } = await request(`/channels/${channel.id}`);
          return [channel.id, targetOf(full.config)];
        } catch {
          return [channel.id, ''];
        }
      })
    );
    if (generation === targetGeneration) targets = Object.fromEntries(entries);
  }

  onMount(load);

  function add() {
    editing = null;
    formOpen = true;
  }

  /** @param {ChannelSummary} channel */
  async function edit(channel) {
    try {
      editing = (await request(`/channels/${channel.id}`)).channel;
      formOpen = true;
    } catch (e) {
      toast.error(errorText(e));
    }
  }

  /**
   * @param {ChannelSummary} channel
   * @param {boolean} active
   */
  async function setActive(channel, active) {
    try {
      await request(`/channels/${channel.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ active })
      });
      toast.success(`Channel "${channel.name}" ${active ? 'resumed' : 'paused'}`);
    } catch (e) {
      toast.error(errorText(e));
    }
    await load();
  }

  /** @param {ChannelSummary} channel */
  function test(channel) {
    toast.promise(request(`/channels/${channel.id}/test`, { method: 'POST' }).finally(load), {
      loading: `Sending a test alert to "${channel.name}"…`,
      success: 'Test alert sent',
      error: (e) => `Test failed: ${errorText(e)}`
    });
  }

  async function confirmDelete() {
    if (!deleting) return;
    const channel = deleting;
    deleting = null;
    try {
      await request(`/channels/${channel.id}`, { method: 'DELETE' });
      toast.success(`Channel "${channel.name}" deleted`);
    } catch (e) {
      toast.error(errorText(e));
    }
    await load();
  }
</script>

<div class="flex flex-col gap-6">
  <PageHeader
    label="Infrastructure"
    title="Notifications"
    count={loading ? undefined : channels.length}
    description="Alert channels Stamon uses when a service goes down and when it recovers."
  >
    {#snippet actions()}
      {#if isAdmin}
        <Button onclick={add}>
          <Plus />
          Add channel
        </Button>
      {/if}
    {/snippet}
  </PageHeader>

  {#each failures as { channel, delivery } (channel.id)}
    <Callout tone="down" title="{channel.name} failed to deliver">
      Failed {when(delivery.sent_at, { lower: true })}{delivery.error
        ? `: ${delivery.error.replace(/\.$/, '')}`
        : ''}.
      {#if isAdmin}Use Test to try it again.{/if}
    </Callout>
  {/each}

  {#if !loading && channels.length === 0}
    <EmptyState
      icon={Bell}
      message={isAdmin
        ? 'No alert channels yet. Add one to hear when a service goes down.'
        : 'No alert channels yet. Ask an admin to add one.'}
    >
      {#if isAdmin}
        <Button onclick={add}>
          <Plus />
          Add channel
        </Button>
      {/if}
    </EmptyState>
  {:else}
    <div class="grid gap-4 lg:grid-cols-2">
      {#each channels as channel (channel.id)}
        <ChannelCard
          {channel}
          latest={latest.get(channel.id)}
          target={targets[channel.id]}
          {isAdmin}
          ontoggle={(active) => setActive(channel, active)}
          ontest={() => test(channel)}
          onedit={() => edit(channel)}
          ondelete={() => (deleting = channel)}
        />
      {/each}
    </div>
  {/if}

  <DeliveryHistory {history} {loading} />
</div>

<ChannelForm bind:open={formOpen} channel={editing} onsaved={load} />

<AlertDialog.Root
  open={deleting !== null}
  onOpenChange={(/** @type {boolean} */ open) => !open && (deleting = null)}
>
  <AlertDialog.Content>
    <AlertDialog.Header>
      <AlertDialog.Title>Delete channel</AlertDialog.Title>
      <AlertDialog.Description>
        Delete "{deleting?.name}"? Services stop sending alerts to it. Its history is kept.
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
