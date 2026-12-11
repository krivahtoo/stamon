<script>
  import { preventDefault } from 'svelte/legacy';
  import Eye from '@lucide/svelte/icons/eye';
  import EyeOff from '@lucide/svelte/icons/eye-off';

  import { Button } from '$lib/components/ui/button/index.js';
  import * as Dialog from '$lib/components/ui/dialog/index.js';
  import { Input } from '$lib/components/ui/input/index.js';
  import * as RadioGroup from '$lib/components/ui/radio-group/index.js';
  import FormField from '$lib/components/service-form/form-field.svelte';
  import { cn } from '$lib/utils.js';
  import { roles } from './users.js';

  /**
   * @typedef {{ username: string, password: string, role: import('./users.js').Role }} Body
   * @typedef {Object} Props
   * @property {(body: Body) => Promise<void>} onsave - Throws to keep the dialog open.
   */

  /** @type {Props} */
  let { onsave } = $props();

  let open = $state(false);
  let saving = $state(false);
  // Bumped on each open, so a save that outlives its dialog leaves the next one alone.
  let session = 0;
  let showPassword = $state(false);
  /** @type {Body} */
  let form = $state({ username: '', password: '', role: 'viewer' });

  export function show() {
    session += 1;
    saving = false;
    form = { username: '', password: '', role: 'viewer' };
    showPassword = false;
    open = true;
  }

  async function save() {
    const current = session;
    saving = true;
    try {
      await onsave({ ...form, username: form.username.trim() });
      if (current === session) open = false;
    } catch {
      // The page shows the error, and the dialog stays open to fix it.
    } finally {
      if (current === session) saving = false;
    }
  }
</script>

<Dialog.Root bind:open>
  <Dialog.Content class="max-h-[90vh] overflow-y-auto sm:max-w-[520px]">
    <Dialog.Header>
      <Dialog.Title class="text-lg font-bold">Add user</Dialog.Title>
      <Dialog.Description>They can sign in straight away.</Dialog.Description>
    </Dialog.Header>

    <form id="add-user-form" class="flex flex-col gap-5 py-2" onsubmit={preventDefault(save)}>
      <FormField label="Username" id="username">
        <Input
          id="username"
          class="font-mono"
          bind:value={form.username}
          autocomplete="off"
          required
        />
      </FormField>

      <FormField
        label="Password"
        id="password"
        hint="Use a unique password. Share it with them privately."
      >
        <div class="relative">
          <Input
            id="password"
            type={showPassword ? 'text' : 'password'}
            class="pr-10 font-mono"
            bind:value={form.password}
            autocomplete="new-password"
            required
          />
          <Button
            variant="ghost"
            size="icon-sm"
            class="absolute top-1/2 right-1 -translate-y-1/2 text-muted-foreground"
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            onclick={() => (showPassword = !showPassword)}
          >
            {#if showPassword}<EyeOff />{:else}<Eye />{/if}
          </Button>
        </div>
      </FormField>

      <fieldset class="flex flex-col gap-1.5">
        <legend class="mb-1.5 text-sm font-semibold">Role</legend>
        <RadioGroup.Root bind:value={form.role} class="gap-0 divide-y rounded-lg border">
          {#each roles as role (role.value)}
            <label
              class={cn(
                'flex cursor-pointer items-start gap-3 px-4 py-3 transition-colors duration-160 ease-in-out first:rounded-t-lg last:rounded-b-lg',
                form.role === role.value && 'bg-surface'
              )}
            >
              <RadioGroup.Item value={role.value} class="mt-0.5" />
              <span class="flex flex-col gap-0.5">
                <span class="text-sm font-semibold">{role.label}</span>
                <span class="text-xs text-muted-foreground">{role.description}</span>
              </span>
            </label>
          {/each}
        </RadioGroup.Root>
      </fieldset>
    </form>

    <Dialog.Footer>
      <Button variant="outline" onclick={() => (open = false)}>Cancel</Button>
      <Button type="submit" form="add-user-form" disabled={saving}>Add user</Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
