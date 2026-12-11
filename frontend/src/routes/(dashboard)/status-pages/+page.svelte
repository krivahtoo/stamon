<script>
  import { onMount } from 'svelte';
  import { toast } from 'svelte-sonner';
  import Globe from '@lucide/svelte/icons/globe';
  import Plus from '@lucide/svelte/icons/plus';

  import * as AlertDialog from '$lib/components/ui/alert-dialog/index.js';
  import { Button } from '$lib/components/ui/button/index.js';
  import { EmptyState, PageHeader } from '$lib/components/dashboard/index.js';
  import services, { servicesLoaded } from '$lib/store/services.js';
  import user from '$lib/store/user.js';
  import { cfetch } from '$lib/utils.js';
  import StatusPageCard from './status-page-card.svelte';
  import StatusPageDialog from './status-page-dialog.svelte';

  /** @typedef {import('./status-pages.js').StatusPage} StatusPage */

  /** @type {StatusPage[]} */
  let pages = $state([]);
  let loading = $state(true);

  /** @type {ReturnType<typeof StatusPageDialog> | undefined} */
  let dialog = $state();
  /** @type {StatusPage | null} */
  let deleting = $state(null);

  let canEdit = $derived($user?.role === 'admin' || $user?.role === 'editor');
  let serviceMap = $derived(new Map($services.map((s) => [s.id, s])));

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
      pages = (await request('/status-pages')).status_pages;
    } catch (e) {
      toast.error(`Could not load status pages: ${errorText(e)}`);
    } finally {
      loading = false;
    }
  }

  /**
   * Refresh the shared services, which the layout only loads once, so services
   * added or deleted since then show correctly in the cards and the picker.
   */
  async function loadServices() {
    try {
      services.set((await request('/services')).services);
      servicesLoaded.set(true);
    } catch (e) {
      toast.error(`Could not load services: ${errorText(e)}`);
    }
  }

  onMount(() => {
    load();
    loadServices();
  });

  /**
   * @param {Omit<StatusPage, 'id'>} body
   * @param {StatusPage | null} editing
   */
  async function save(body, editing) {
    try {
      await request(editing ? `/status-pages/${editing.id}` : '/status-pages', {
        method: editing ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
    } catch (e) {
      toast.error(`Error: ${errorText(e)}`);
      throw e;
    }
    toast.success(editing ? 'Status page updated' : 'Status page created');
    await load();
  }

  async function confirmDelete() {
    if (!deleting) return;
    const page = deleting;
    deleting = null;
    try {
      await request(`/status-pages/${page.id}`, { method: 'DELETE' });
      toast.success(`"${page.title}" deleted`);
    } catch (e) {
      toast.error(`Error: ${errorText(e)}`);
    }
    await load();
  }
</script>

<div class="flex flex-col gap-6">
  <PageHeader
    label="Infrastructure"
    title="Status Pages"
    count={loading ? undefined : pages.length}
    description="Public pages showing the status of chosen services."
  >
    {#snippet actions()}
      {#if canEdit}
        <Button onclick={() => dialog?.show(null)}>
          <Plus />
          New status page
        </Button>
      {/if}
    {/snippet}
  </PageHeader>

  {#if !loading && pages.length === 0}
    <EmptyState
      icon={Globe}
      message="You have no status pages. Create one to share the status of chosen services."
    >
      {#if canEdit}
        <Button onclick={() => dialog?.show(null)}>
          <Plus />
          New status page
        </Button>
      {/if}
    </EmptyState>
  {:else}
    <div class="grid items-start gap-4 lg:grid-cols-2">
      {#each pages as page (page.id)}
        <StatusPageCard
          {page}
          services={serviceMap}
          servicesLoaded={$servicesLoaded}
          {canEdit}
          onedit={() => dialog?.show(page)}
          ondelete={() => (deleting = page)}
        />
      {/each}
    </div>
  {/if}
</div>

<StatusPageDialog bind:this={dialog} services={$services} onsave={save} />

<AlertDialog.Root
  open={deleting !== null}
  onOpenChange={(/** @type {boolean} */ open) => !open && (deleting = null)}
>
  <AlertDialog.Content>
    <AlertDialog.Header>
      <AlertDialog.Title>Delete status page</AlertDialog.Title>
      <AlertDialog.Description>
        Delete "{deleting?.title}"? Its public address stops working.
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
