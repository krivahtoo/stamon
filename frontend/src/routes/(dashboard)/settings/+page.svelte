<script>
  import { preventDefault } from 'svelte/legacy';
  import { toast } from 'svelte-sonner';

  import { Button } from '$lib/components/ui/button/index.js';
  import { Input } from '$lib/components/ui/input/index.js';
  import FormField from '$lib/components/service-form/form-field.svelte';
  import FormSection from '$lib/components/service-form/form-section.svelte';
  import demo from '$lib/store/demo.js';
  import user from '$lib/store/user.js';
  import DemoCallout from './demo-callout.svelte';
  import { errorMessage, request, send } from './request.js';
  import { timezoneLabel } from './settings.js';

  const MIN_PASSWORD_LEN = 8;
  const browserTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  /** @type {string[]} */
  const timezones = Intl.supportedValuesOf?.('timeZone') ?? [];

  // '' follows the browser.
  let timezone = $state($user?.timezone ?? '');
  let savingProfile = $state(false);

  let current = $state('');
  let next = $state('');
  let confirm = $state('');
  let savingPassword = $state(false);

  let nextError = $derived(
    next && next.length < MIN_PASSWORD_LEN ? `Use at least ${MIN_PASSWORD_LEN} characters.` : ''
  );
  let confirmError = $derived(confirm && confirm !== next ? "Passwords don't match." : '');

  async function saveProfile() {
    savingProfile = true;
    try {
      await send('/user', 'PUT', { timezone: timezone || null });
      user.set((await request('/user')).user);
      toast.success('Timezone saved');
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      savingProfile = false;
    }
  }

  async function changePassword() {
    if (nextError || confirmError || !current || !next) return;
    savingPassword = true;
    try {
      await send('/user/password', 'PUT', { current, new: next });
      current = next = confirm = '';
      toast.success('Password changed');
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      savingPassword = false;
    }
  }
</script>

<svelte:head>
  <title>Account settings · Stamon</title>
</svelte:head>

<div class="mx-auto flex w-full max-w-3xl flex-col gap-6">
  <DemoCallout />

  <FormSection number={1} title="Profile" description="Who you are signed in as.">
    <form class="flex flex-col gap-4" onsubmit={preventDefault(saveProfile)}>
      <div class="grid gap-4 sm:grid-cols-2">
        <FormField label="Username" id="username">
          <div class="relative">
            <Input id="username" value={$user?.username ?? ''} readonly class="bg-surface pr-20" />
            <span
              class="absolute top-1/2 right-2 -translate-y-1/2 rounded bg-raised px-1.5 py-0.5 text-xs font-semibold text-muted-foreground capitalize"
            >
              {$user?.role}
            </span>
          </div>
        </FormField>
        <FormField
          label="Timezone"
          id="timezone"
          hint="Times on the dashboard are shown in this timezone."
        >
          <select
            id="timezone"
            bind:value={timezone}
            disabled={$demo}
            class="h-10 w-full min-w-0 rounded-md border border-input bg-background px-3 py-2 text-sm transition-colors duration-160 ease-in-out disabled:cursor-not-allowed disabled:opacity-50"
          >
            <option value="">Browser default ({timezoneLabel(browserTimezone)})</option>
            {#each timezones as tz (tz)}
              <option value={tz}>{timezoneLabel(tz)}</option>
            {/each}
          </select>
        </FormField>
      </div>
      <div class="flex justify-end">
        <Button type="submit" class="w-full sm:w-auto" disabled={$demo || savingProfile}>
          Save timezone
        </Button>
      </div>
    </form>
  </FormSection>

  <FormSection number={2} title="Password" description="Change the password you sign in with.">
    <form class="flex flex-col gap-4" onsubmit={preventDefault(changePassword)}>
      <FormField label="Current password" id="current-password">
        <Input
          id="current-password"
          type="password"
          autocomplete="current-password"
          bind:value={current}
          disabled={$demo}
          required
        />
      </FormField>
      <div class="grid gap-4 sm:grid-cols-2">
        <FormField label="New password" id="new-password">
          <Input
            id="new-password"
            type="password"
            autocomplete="new-password"
            bind:value={next}
            disabled={$demo}
            aria-invalid={!!nextError}
            aria-describedby={nextError ? 'new-password-error' : undefined}
            required
          />
          {#if nextError}
            <p id="new-password-error" class="text-xs text-destructive">{nextError}</p>
          {/if}
        </FormField>
        <FormField label="Confirm new password" id="confirm-password">
          <Input
            id="confirm-password"
            type="password"
            autocomplete="new-password"
            bind:value={confirm}
            disabled={$demo}
            aria-invalid={!!confirmError}
            aria-describedby={confirmError ? 'confirm-password-error' : undefined}
            required
          />
          {#if confirmError}
            <p id="confirm-password-error" class="text-xs text-destructive">{confirmError}</p>
          {/if}
        </FormField>
      </div>
      <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p class="text-xs text-muted-foreground">You'll stay signed in on this device.</p>
        <Button
          type="submit"
          class="w-full sm:w-auto"
          disabled={$demo ||
            savingPassword ||
            !!nextError ||
            !!confirmError ||
            !current ||
            !next ||
            !confirm}
        >
          Change password
        </Button>
      </div>
    </form>
  </FormSection>
</div>
