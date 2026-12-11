<script>
  import Eye from '@lucide/svelte/icons/eye';
  import EyeOff from '@lucide/svelte/icons/eye-off';

  import { Button } from '$lib/components/ui/button/index.js';
  import { Input } from '$lib/components/ui/input/index.js';

  /**
   * A password input with a show/hide button.
   * @typedef {Object} Props
   * @property {string} [value]
   * @property {string} id
   * @property {import('svelte/elements').FullAutoFill} [autocomplete]
   * @property {string} [placeholder]
   * @property {boolean} [invalid]
   * @property {string} [describedby]
   * @property {boolean} [required]
   */

  /** @type {Props} */
  let {
    value = $bindable(''),
    id,
    autocomplete = 'current-password',
    placeholder,
    invalid = false,
    describedby,
    required = false
  } = $props();

  let shown = $state(false);
</script>

<div class="relative">
  <Input
    {id}
    type={shown ? 'text' : 'password'}
    class="pr-10"
    bind:value
    {autocomplete}
    {placeholder}
    aria-invalid={invalid}
    aria-describedby={describedby}
    {required}
  />
  <Button
    variant="ghost"
    size="icon-sm"
    class="absolute top-1/2 right-1 -translate-y-1/2 text-muted-foreground"
    aria-label={shown ? 'Hide password' : 'Show password'}
    aria-pressed={shown}
    onclick={() => (shown = !shown)}
  >
    {#if shown}<EyeOff />{:else}<Eye />{/if}
  </Button>
</div>
