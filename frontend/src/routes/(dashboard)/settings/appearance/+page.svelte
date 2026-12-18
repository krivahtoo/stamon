<script>
  import { resetMode, setMode, userPrefersMode } from 'mode-watcher';
  import Monitor from '@lucide/svelte/icons/monitor';
  import Moon from '@lucide/svelte/icons/moon';
  import Sun from '@lucide/svelte/icons/sun';

  import * as RadioGroup from '$lib/components/ui/radio-group/index.js';
  import FormSection from '$lib/components/service-form/form-section.svelte';
  import { cn } from '$lib/utils.js';

  const options = [
    { value: 'light', label: 'Light', icon: Sun },
    { value: 'dark', label: 'Dark', icon: Moon },
    { value: 'system', label: 'System', icon: Monitor }
  ];

  /** @param {string | undefined} value */
  function choose(value) {
    if (value === 'light' || value === 'dark') setMode(value);
    else resetMode();
  }
</script>

<svelte:head>
  <title>Appearance settings · Stamon</title>
</svelte:head>

<!-- A tiny dashboard in fixed colours, so each preview looks the same in either mode. -->
{#snippet preview(/** @type {'light' | 'dark'} */ mode)}
  <div
    class={cn(
      'flex h-full flex-1 flex-col gap-2 p-2.5',
      mode === 'light' ? 'bg-[#ffffff]' : 'bg-[#0b1120]'
    )}
  >
    <div class="flex items-center gap-1.5">
      <span class={cn('size-2 rounded-xs', mode === 'light' ? 'bg-[#2563eb]' : 'bg-[#60a5fa]')}
      ></span>
      <span class={cn('h-1 w-8 rounded-full', mode === 'light' ? 'bg-[#e5e7eb]' : 'bg-[#1f2937]')}
      ></span>
    </div>
    <span class={cn('h-4 rounded', mode === 'light' ? 'bg-[#f3f4f6]' : 'bg-[#1f2937]')}></span>
    <span class={cn('h-1 w-3/4 rounded-full', mode === 'light' ? 'bg-[#e5e7eb]' : 'bg-[#1f2937]')}
    ></span>
  </div>
{/snippet}

<div class="mx-auto flex w-full max-w-3xl flex-col gap-6">
  <FormSection number={1} title="Theme" description="How the dashboard looks on this device.">
    <div class="flex flex-col gap-3">
      <RadioGroup.Root
        value={userPrefersMode.current}
        onValueChange={choose}
        class="grid gap-3 sm:grid-cols-3"
        aria-label="Theme"
      >
        {#each options as option (option.value)}
          {@const selected = userPrefersMode.current === option.value}
          <label
            class={cn(
              'flex cursor-pointer flex-col gap-2.5 rounded-lg border p-2.5 transition-colors duration-160 ease-in-out hover:border-ring',
              selected && 'border-primary bg-primary/5'
            )}
          >
            <span class="flex h-20 overflow-hidden rounded-md border" aria-hidden="true">
              {#if option.value === 'system'}
                {@render preview('light')}
                {@render preview('dark')}
              {:else}
                {@render preview(option.value === 'light' ? 'light' : 'dark')}
              {/if}
            </span>
            <span class="flex items-center gap-2 text-sm font-semibold">
              <RadioGroup.Item value={option.value} />
              <option.icon class="size-4 text-muted-foreground" aria-hidden="true" />
              {option.label}
            </span>
          </label>
        {/each}
      </RadioGroup.Root>
      <p class="text-xs text-muted-foreground">Saved in this browser only.</p>
    </div>
  </FormSection>
</div>
