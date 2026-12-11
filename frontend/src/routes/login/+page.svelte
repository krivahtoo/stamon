<script>
  import { preventDefault } from 'svelte/legacy';

  import { goto } from '$app/navigation';
  import { onMount } from 'svelte';
  import { z } from 'zod';
  import FlaskConical from '@lucide/svelte/icons/flask-conical';
  import LoaderCircle from '@lucide/svelte/icons/loader-circle';

  import AuthShell from '$lib/components/auth/auth-shell.svelte';
  import PasswordInput from '$lib/components/auth/password-input.svelte';
  import { Callout } from '$lib/components/dashboard/index.js';
  import FormField from '$lib/components/service-form/form-field.svelte';
  import { Button } from '$lib/components/ui/button/index.js';
  import { Input } from '$lib/components/ui/input/index.js';
  import demo from '$lib/store/demo.js';
  import user from '$lib/store/user.js';
  import { cfetch } from '$lib/utils.js';

  const WRONG = 'The username or password is wrong. Check them and try again.';

  /** @type {string | null} */
  let error = $state(null);
  /** @type {{ username: string, password: string } | null} */
  let demoLogin = $state(null);
  /** @type {string | null} */
  let version = $state(null);
  let loading = $state(false);

  let form = $state({ username: '', password: '' });

  const schema = z.object({
    username: z.string().min(4, { message: 'Username must be at least 4 characters.' }),
    password: z.string().min(6, { message: 'Password must be at least 6 characters.' })
  });

  // Field errors show once they've tried to submit, then update as they type.
  let submitted = $state(false);
  /** @type {{ username?: string[], password?: string[] }} */
  let fieldErrors = $derived(
    submitted ? (schema.safeParse(form).error?.flatten().fieldErrors ?? {}) : {}
  );

  /** @type {import('./$types').Snapshot<string>} */
  export const snapshot = {
    capture: () => form.username,
    restore: (value) => (form.username = value)
  };

  async function login() {
    error = null;
    submitted = true;
    if (!schema.safeParse(form).success) return;
    loading = true;
    try {
      const res = await cfetch('/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
        credentials: 'same-origin'
      });
      // An unknown username redirects to the register page.
      if (res.redirected || res.status === 400) {
        error = WRONG;
        return;
      }
      if (!res.ok) {
        error = (await res.json().catch(() => null))?.error ?? res.statusText;
        return;
      }
      const ures = await cfetch('/user', { credentials: 'same-origin' });
      const data = await ures.json().catch(() => null);
      if (!ures.ok) {
        error = data?.error ?? ures.statusText;
        return;
      }
      user.set(data.user);
      goto('/');
    } catch {
      error = "Can't reach the server. Check your connection and try again.";
    } finally {
      form.password = demoLogin?.password ?? '';
      loading = false;
    }
  }

  onMount(async () => {
    try {
      const res = await cfetch('/user', { credentials: 'same-origin' });
      if (res.ok) {
        user.set((await res.json()).user);
        goto('/');
        return;
      }
      user.set(null);
      const check = await cfetch('/check');
      const data = await check.json().catch(() => null);
      version = data?.version ?? null;
      if (check.status === 404) {
        goto('/register');
      } else if (check.ok) {
        demo.set(!!data.demo);
        if (data.demo_login) {
          demoLogin = data.demo_login;
          form = { ...data.demo_login };
        }
      }
    } catch {
      user.set(null);
    }
  });
</script>

<svelte:head>
  <title>Sign in · Stamon</title>
  <meta name="description" content="Sign in to Stamon" />
</svelte:head>

<AuthShell
  title="Sign in"
  description="Enter your username and password to open the dashboard."
  {version}
>
  <form class="flex flex-col gap-4" onsubmit={preventDefault(login)} novalidate>
    {#if error}
      <Callout tone="down" title="Couldn't sign in">{error}</Callout>
    {:else if demoLogin}
      <Callout tone="maintenance" title="Public demo" icon={FlaskConical}>
        We've filled in the shared demo account. Anyone can change the data, which resets every
        hour. Alerts aren't sent.
      </Callout>
    {/if}

    <FormField label="Username" id="username">
      <Input
        id="username"
        bind:value={form.username}
        autocomplete="username"
        placeholder="Enter your username"
        aria-invalid={!!fieldErrors.username}
        aria-describedby={fieldErrors.username ? 'username-error' : undefined}
        required
      />
      {#if fieldErrors.username}
        <p id="username-error" class="text-xs text-destructive">{fieldErrors.username[0]}</p>
      {/if}
    </FormField>

    <FormField label="Password" id="password">
      <PasswordInput
        id="password"
        bind:value={form.password}
        placeholder="Enter your password"
        invalid={!!fieldErrors.password}
        describedby={fieldErrors.password ? 'password-error' : undefined}
        required
      />
      {#if fieldErrors.password}
        <p id="password-error" class="text-xs text-destructive">{fieldErrors.password[0]}</p>
      {/if}
    </FormField>

    <Button
      type="submit"
      class="mt-1 w-full"
      disabled={!form.username || !form.password || loading}
    >
      {#if loading}
        <LoaderCircle class="animate-spin" />
        Signing in…
      {:else}
        Sign in
      {/if}
    </Button>
  </form>
</AuthShell>
