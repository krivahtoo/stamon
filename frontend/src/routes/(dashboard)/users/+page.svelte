<script>
  import { onMount } from 'svelte';
  import { toast } from 'svelte-sonner';
  import Lock from '@lucide/svelte/icons/lock';
  import Plus from '@lucide/svelte/icons/plus';

  import { Button } from '$lib/components/ui/button/index.js';
  import * as Card from '$lib/components/ui/card/index.js';
  import * as Select from '$lib/components/ui/select/index.js';
  import * as Table from '$lib/components/ui/table/index.js';
  import { PageHeader, StatusPill } from '$lib/components/dashboard/index.js';
  import me from '$lib/store/user.js';
  import { cfetch, cn } from '$lib/utils.js';
  import AddUserDialog from './add-user-dialog.svelte';
  import { initials, ordered, roleLabel, roles } from './users.js';

  /** @typedef {import('./users.js').User} User */

  /** @type {User[]} */
  let users = $state([]);
  let loading = $state(true);
  /** IDs of users being saved, so their controls wait. */
  let busy = $state(new Set());

  /** @type {ReturnType<typeof AddUserDialog> | undefined} */
  let dialog = $state();

  let isAdmin = $derived($me?.role === 'admin');
  let sorted = $derived(ordered(users, $me?.id));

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

  // Bumped on each load, so a slower, older response can't overwrite a newer one.
  let loadGeneration = 0;

  async function load() {
    const generation = ++loadGeneration;
    try {
      const data = await request('/users');
      if (generation === loadGeneration) users = data.users;
    } catch (e) {
      toast.error(`Could not load users: ${errorText(e)}`);
    } finally {
      loading = false;
    }
  }

  onMount(load);

  /**
   * Save a role or status change. The list reloads either way, so a failed
   * change goes back to what's saved.
   * @param {User} user
   * @param {{ role?: string, active?: boolean }} changes
   * @param {string} done
   */
  async function update(user, changes, done) {
    busy = new Set(busy).add(user.id);
    try {
      await request(`/users/${user.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(changes)
      });
      toast.success(done);
    } catch (e) {
      toast.error(`Error: ${errorText(e)}`);
    }
    await load();
    busy.delete(user.id);
    busy = new Set(busy);
  }

  /**
   * @param {User} user
   * @param {string} role
   */
  function setRole(user, role) {
    if (role === user.role) return;
    update(user, { role }, `${user.username} is now ${roleLabel(role).toLowerCase()}`);
  }

  /** @param {User} user */
  function toggleActive(user) {
    update(
      user,
      { active: !user.active },
      `${user.username} ${user.active ? 'deactivated' : 'reactivated'}`
    );
  }

  /** @param {{ username: string, password: string, role: string }} body */
  async function add(body) {
    try {
      await request('/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
    } catch (e) {
      toast.error(`Error: ${errorText(e)}`);
      throw e;
    }
    toast.success(`${body.username} added`);
    await load();
  }
</script>

{#snippet avatar(/** @type {User} */ user)}
  <span
    class={cn(
      'flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-bold',
      user.id === $me?.id
        ? 'bg-primary text-primary-foreground'
        : user.active
          ? 'bg-muted-foreground text-background'
          : 'bg-raised text-muted-foreground'
    )}
    aria-hidden="true"
  >
    {initials(user.username)}
  </span>
{/snippet}

{#snippet name(/** @type {User} */ user)}
  <span class="flex min-w-0 items-center gap-2">
    <span
      class={cn(
        'truncate font-mono font-bold',
        !user.active && 'font-normal text-muted-foreground'
      )}
    >
      {user.username}
    </span>
    {#if user.id === $me?.id}
      <span class="rounded-md bg-raised px-1.5 py-0.5 text-xs text-muted-foreground">You</span>
    {/if}
  </span>
{/snippet}

{#snippet status(/** @type {User} */ user)}
  <StatusPill tone={user.active ? 'up' : 'neutral'}>
    {user.active ? 'Active' : 'Deactivated'}
  </StatusPill>
{/snippet}

{#snippet roleControl(/** @type {User} */ user)}
  {#if user.id === $me?.id || !isAdmin}
    <span class="inline-flex items-center gap-1.5 text-sm">
      {#if user.id === $me?.id}<Lock
          class="size-3.5 text-muted-foreground"
          aria-hidden="true"
        />{/if}
      {roleLabel(user.role)}
    </span>
  {:else}
    <Select.Root
      type="single"
      value={user.role}
      onValueChange={(/** @type {string} */ role) => setRole(user, role)}
      disabled={busy.has(user.id)}
    >
      <Select.Trigger class="h-9 w-32" aria-label="Role for {user.username}">
        {roleLabel(user.role)}
      </Select.Trigger>
      <Select.Content>
        {#each roles as role (role.value)}
          <Select.Item value={role.value} label={role.label} />
        {/each}
      </Select.Content>
    </Select.Root>
  {/if}
{/snippet}

{#snippet action(/** @type {User} */ user)}
  {#if user.id === $me?.id}
    <span class="text-xs text-muted-foreground">Can't change yourself</span>
  {:else if isAdmin}
    <Button
      variant="outline"
      size="sm"
      disabled={busy.has(user.id)}
      onclick={() => toggleActive(user)}
    >
      {user.active ? 'Deactivate' : 'Reactivate'}
    </Button>
  {/if}
{/snippet}

<div class="flex flex-col gap-6">
  <PageHeader
    label="Management"
    title="Users"
    count={loading ? undefined : users.length}
    description="People who can sign in, and what their role lets them do."
  >
    {#snippet actions()}
      {#if isAdmin}
        <Button onclick={() => dialog?.show()}>
          <Plus />
          Add user
        </Button>
      {/if}
    {/snippet}
  </PageHeader>

  <Card.Root class="gap-0 py-0">
    {#if loading}
      <p class="px-5 py-8 text-center text-sm text-muted-foreground">Loading users…</p>
    {:else}
      <!-- Table from md up -->
      <div class="hidden md:block">
        <Table.Root>
          <Table.Header>
            <Table.Row class="bg-surface hover:bg-surface">
              <Table.Head class="w-full">User</Table.Head>
              <Table.Head>Role</Table.Head>
              <Table.Head>Status</Table.Head>
              <Table.Head><span class="sr-only">Actions</span></Table.Head>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {#each sorted as user (user.id)}
              <Table.Row class="last:border-b-0">
                <Table.Cell class="h-14">
                  <div class="flex items-center gap-3">
                    {@render avatar(user)}
                    {@render name(user)}
                  </div>
                </Table.Cell>
                <Table.Cell class="pr-12">{@render roleControl(user)}</Table.Cell>
                <Table.Cell class="pr-12">{@render status(user)}</Table.Cell>
                <Table.Cell class="text-right">{@render action(user)}</Table.Cell>
              </Table.Row>
            {/each}
          </Table.Body>
        </Table.Root>
      </div>

      <!-- Cards below md -->
      <ul class="divide-y md:hidden">
        {#each sorted as user (user.id)}
          <li class="flex flex-col gap-3 px-4 py-3">
            <div class="flex items-center justify-between gap-2">
              <div class="flex min-w-0 items-center gap-3">
                {@render avatar(user)}
                {@render name(user)}
              </div>
              {@render status(user)}
            </div>
            <div class="flex items-center justify-between gap-2">
              {@render roleControl(user)}
              {@render action(user)}
            </div>
          </li>
        {/each}
      </ul>
    {/if}
  </Card.Root>

  <Card.Root class="gap-0 py-0">
    <div class="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 border-b px-5 py-4">
      <h2 class="font-bold">Roles</h2>
      <p class="text-sm text-muted-foreground">Changes apply on the user's next request.</p>
    </div>
    <dl class="grid divide-y md:grid-cols-3 md:gap-6 md:divide-y-0 md:p-5">
      {#each roles as role (role.value)}
        <div class="flex flex-col gap-1 px-4 py-3 md:p-0">
          <dt class="text-sm font-semibold">{role.label}</dt>
          <dd class="text-sm text-muted-foreground">{role.description}</dd>
        </div>
      {/each}
    </dl>
  </Card.Root>
</div>

<AddUserDialog bind:this={dialog} onsave={add} />
