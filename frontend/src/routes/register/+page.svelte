<script>
  import { preventDefault } from 'svelte/legacy';

  import { goto } from '$app/navigation';
  import { onMount } from 'svelte';
  import Check from '@lucide/svelte/icons/check';
  import Circle from '@lucide/svelte/icons/circle';
  import LoaderCircle from '@lucide/svelte/icons/loader-circle';

  import AuthShell from '$lib/components/auth/auth-shell.svelte';
  import PasswordInput from '$lib/components/auth/password-input.svelte';
  import { Callout } from '$lib/components/dashboard/index.js';
  import FormField from '$lib/components/service-form/form-field.svelte';
  import { Button } from '$lib/components/ui/button/index.js';
  import { Input } from '$lib/components/ui/input/index.js';
  import { cfetch, cn } from '$lib/utils.js';
  import { MIN_USERNAME_LEN, fieldErrors, requirements } from './register.js';

  /** @type {string | null} */
  let error = $state(null);
  /** @type {string | null} */
  let version = $state(null);
  let loading = $state(false);
  // Field errors show once they've tried to submit, then update as they type.
  let submitted = $state(false);

  let form = $state({ username: '', password: '', confirm: '' });

  let rules = $derived(requirements(form.password));
  let errors = $derived(fieldErrors(form));

  async function register() {
    submitted = true;
    error = null;
    if (errors.username || errors.password || errors.confirm) return;
    loading = true;
    try {
      const res = await cfetch('/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
        credentials: 'same-origin'
      });
      if (res.ok) {
        goto('/login');
        return;
      }
      error = (await res.json().catch(() => null))?.error ?? res.statusText;
    } catch {
      error = "Can't reach the server. Check your connection and try again.";
    } finally {
      form.password = form.confirm = '';
      submitted = false;
      loading = false;
    }
  }

  onMount(async () => {
    try {
      const res = await cfetch('/check');
      version = (await res.json().catch(() => null))?.version ?? null;
    } catch {
      // The version is optional.
    }
  });
</script>

<svelte:head>
  <title>Create the admin account · Stamon</title>
  <meta name="description" content="Set up Stamon" />
</svelte:head>

<AuthShell
  eyebrow="First-time setup"
  title="Create the admin account"
  description="This is the first account on this Stamon server. It's an admin, so it can add other users later."
  {version}
>
  <form class="flex flex-col gap-4" onsubmit={preventDefault(register)} novalidate>
    {#if error}
      <Callout tone="down" title="Couldn't create the account">{error}</Callout>
    {/if}

    <FormField label="Username" id="username">
      <Input
        id="username"
        bind:value={form.username}
        autocomplete="username"
        aria-invalid={submitted && !!errors.username}
        aria-describedby="username-hint"
        required
      />
      {#if submitted && errors.username}
        <p id="username-hint" class="text-xs text-destructive">{errors.username}</p>
      {:else}
        <p id="username-hint" class="text-xs text-muted-foreground">
          At least {MIN_USERNAME_LEN} characters. You'll use it to sign in.
        </p>
      {/if}
    </FormField>

    <FormField label="Password" id="password">
      <PasswordInput
        id="password"
        bind:value={form.password}
        autocomplete="new-password"
        invalid={submitted && !!errors.password}
        describedby="password-rules"
        required
      />
      <ul id="password-rules" class="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
        {#each rules as rule (rule.label)}
          <li
            class={cn(
              'flex items-center gap-1.5',
              rule.met
                ? 'text-foreground'
                : submitted
                  ? 'text-destructive'
                  : 'text-muted-foreground'
            )}
          >
            {#if rule.met}
              <Check class="size-3.5 shrink-0 text-status-up" aria-hidden="true" />
            {:else}
              <Circle class="size-3.5 shrink-0" aria-hidden="true" />
            {/if}
            <span>
              {rule.label}<span class="sr-only">{rule.met ? ', met' : ', not met'}</span>
            </span>
          </li>
        {/each}
      </ul>
    </FormField>

    <FormField label="Confirm password" id="confirm-password">
      <Input
        id="confirm-password"
        type="password"
        bind:value={form.confirm}
        autocomplete="new-password"
        aria-invalid={submitted && !!errors.confirm}
        aria-describedby={submitted && errors.confirm ? 'confirm-error' : undefined}
        required
      />
      {#if submitted && errors.confirm}
        <p id="confirm-error" class="text-xs text-destructive">{errors.confirm}</p>
      {/if}
    </FormField>

    <Button
      type="submit"
      class="mt-1 w-full"
      disabled={!form.username || !form.password || !form.confirm || loading}
    >
      {#if loading}
        <LoaderCircle class="animate-spin" />
        Creating account…
      {:else}
        Create account
      {/if}
    </Button>
  </form>
</AuthShell>
